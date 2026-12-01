import {expectedPartSize,PART_SIZE} from './library.mjs';
async function owned(db,user,id){if(user?.role!=='admin')throw Error('Forbidden');const u=await db.prepare('SELECT * FROM uploads WHERE id=? AND owner_id=? AND expires_at>?').bind(id,user.id,Date.now()).first();if(!u)throw Error('Not found');return u}
export async function startMultipart(db,bucket,user,id){
 const u=await owned(db,user,id);
 const lock=await db.prepare("UPDATE uploads SET state='uploading' WHERE id=? AND state='reserved'").bind(id).run();
 if(lock.meta.changes!==1)throw Error('Already started');
 let m;
 try{m=await bucket.createMultipartUpload(u.object_key);await db.prepare("UPDATE uploads SET multipart_id=? WHERE id=? AND state='uploading'").bind(m.uploadId,id).run();return {id}}
 catch(e){if(m)await m.abort();await db.prepare("UPDATE uploads SET state='reserved' WHERE id=? AND multipart_id IS NULL").bind(id).run();throw e}
}
export async function uploadPart(db,bucket,user,id,part,request){
 const u=await owned(db,user,id);if(u.state!=='uploading'||!u.multipart_id)throw Error('Not ready');
 const expected=expectedPartSize(u.size_bytes,part);
 if(Number(request.headers.get('Content-Length'))!==expected)throw Error('Invalid length');
 const reader=request.body?.getReader();if(!reader)throw Error('Missing body');
 const bytes=new Uint8Array(expected);let offset=0;
 while(true){const {done,value}=await reader.read();if(done)break;if(offset+value.length>expected){await reader.cancel();throw Error('Too large')}bytes.set(value,offset);offset+=value.length}
 if(offset!==expected)throw Error('Incomplete part');
 const result=await bucket.resumeMultipartUpload(u.object_key,u.multipart_id).uploadPart(part,bytes);
 return {partNumber:result.partNumber,etag:result.etag};
}
export async function abortUpload(db,bucket,user,id){
 const u=await owned(db,user,id);
 const lock=await db.prepare("UPDATE uploads SET state='aborting' WHERE id=? AND state IN ('reserved','uploading')").bind(id).run();
 if(lock.meta.changes!==1)throw Error('Busy');
 if(u.multipart_id)await bucket.resumeMultipartUpload(u.object_key,u.multipart_id).abort();
 await db.prepare("DELETE FROM uploads WHERE id=? AND state='aborting'").bind(id).run();
}
