import {expectedPartSize,PART_SIZE,categories} from './library.mjs';
async function owned(db,user,id){if(user?.role!=='admin')throw Error('Forbidden');const u=await db.prepare('SELECT * FROM uploads WHERE id=? AND owner_id=? AND expires_at>?').bind(id,user.id,Date.now()).first();if(!u)throw Error('Not found');return u}
export async function startMultipart(db,bucket,user,id){
 const u=await owned(db,user,id);
 const lock=await db.prepare("UPDATE uploads SET state='uploading' WHERE id=? AND state='reserved'").bind(id).run();
 if(lock.meta.changes!==1)throw Error('Already started');
 let m;
 try{m=await bucket.createMultipartUpload(u.object_key);const saved=await db.prepare("UPDATE uploads SET multipart_id=? WHERE id=? AND state='uploading'").bind(m.uploadId,id).run();if(saved.meta.changes!==1)throw Error('Upload cancelled');return {id}}
 catch(e){if(m)await m.abort();await db.prepare("UPDATE uploads SET state='reserved' WHERE id=? AND multipart_id IS NULL").bind(id).run();throw e}
}
export async function uploadPart(db,bucket,user,id,part,request){
 const u=await owned(db,user,id);if(u.state!=='uploading'||!u.multipart_id)throw Error('Not ready');
 const expected=expectedPartSize(u.size_bytes,part);
 if(request.headers.has('Content-Length')&&Number(request.headers.get('Content-Length'))!==expected)throw Error('Invalid length');
 const reader=request.body?.getReader();if(!reader)throw Error('Missing body');
 const bytes=new Uint8Array(expected);let offset=0;
 while(true){const {done,value}=await reader.read();if(done)break;if(offset+value.length>expected){await reader.cancel();throw Error('Too large')}bytes.set(value,offset);offset+=value.length}
 if(offset!==expected)throw Error('Incomplete part');
 const result=await bucket.resumeMultipartUpload(u.object_key,u.multipart_id).uploadPart(part,bytes);
 return {partNumber:result.partNumber,etag:result.etag};
}
export async function abortUpload(db,bucket,user,id){
 const u=await owned(db,user,id);
 const lock=await db.prepare("UPDATE uploads SET state='aborting' WHERE id=? AND (state='reserved' OR (state='uploading' AND multipart_id IS NOT NULL))").bind(id).run();
 if(lock.meta.changes!==1)throw Error('Busy');
 if(u.multipart_id)await bucket.resumeMultipartUpload(u.object_key,u.multipart_id).abort();
 else if(u.state==='uploading')throw Error('Start in progress; cleanup will retry');
 await db.prepare("DELETE FROM uploads WHERE id=? AND state='aborting'").bind(id).run();
}

export async function finalizeUpload(db,bucket,user,id,input){
 const u=await owned(db,user,id);
 if(u.state!=='uploading'||!u.multipart_id)throw Error('Not ready');
 const {title,category,parts}=input??{};
 if(typeof title!=='string'||!title.trim()||title.length>250||!categories.includes(category))throw Error('Invalid metadata');
 const count=Math.ceil(u.size_bytes/PART_SIZE);
 if(!Array.isArray(parts)||parts.length!==count||parts.some((p,i)=>!p||p.partNumber!==i+1||typeof p.etag!=='string'||!p.etag||p.etag.length>256))throw Error('Invalid parts');
 const lock=await db.prepare("UPDATE uploads SET state='finalizing' WHERE id=? AND state='uploading'").bind(id).run();
 if(lock.meta.changes!==1)throw Error('Busy');
 const object=await bucket.resumeMultipartUpload(u.object_key,u.multipart_id).complete(parts);
 if(object.size!==u.size_bytes){await bucket.delete(u.object_key);await db.prepare("DELETE FROM uploads WHERE id=? AND state='finalizing'").bind(id).run();throw Error('Size mismatch')}
 const prefix=await bucket.get(u.object_key,{range:{offset:0,length:Math.min(5,u.size_bytes)}});
 const signature=prefix?new TextDecoder().decode(await prefix.arrayBuffer()):'';
 const mime=signature==='%PDF-'?'application/pdf':'application/octet-stream';
 await db.batch([
 db.prepare("INSERT INTO documents(id,object_key,title,visibility,status,size_bytes,category,mime_type) SELECT id,object_key,?,'private','draft',size_bytes,?,? FROM uploads WHERE id=? AND state='finalizing'").bind(title.trim(),category,mime,id),
 db.prepare("DELETE FROM uploads WHERE id=? AND state='finalizing'").bind(id)
 ]);
 return {id,status:'draft',visibility:'private'};
}

export async function cleanupExpired(db,bucket,now=Date.now()){
 const {results}=await db.prepare("SELECT * FROM uploads WHERE expires_at<? ORDER BY expires_at LIMIT 20").bind(now-3600000).all();
 let removed=0,failed=0;
 for(const u of results){
 try{
 const lock=await db.prepare("UPDATE uploads SET state='aborting' WHERE id=? AND expires_at<?").bind(u.id,now-3600000).run();
 if(lock.meta.changes!==1)continue;
 if(u.multipart_id){try{await bucket.resumeMultipartUpload(u.object_key,u.multipart_id).abort()}catch(e){if(!/not found|does not exist|NoSuchUpload/i.test(String(e)))throw e}}
 const doc=await db.prepare('SELECT id FROM documents WHERE object_key=?').bind(u.object_key).first();
 if(!doc)await bucket.delete(u.object_key);
 await db.prepare("DELETE FROM uploads WHERE id=? AND state='aborting'").bind(u.id).run();removed++;
 }catch{failed++}
 }
 return {removed,failed};
}
