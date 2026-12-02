import {mediaReferences} from './editorial-state.mjs';
import {reserveUpload,storageUsage,categories} from './library.mjs';
import {startMultipart,uploadPart,abortUpload,finalizeUpload} from './multipart.mjs';
export async function libraryRoute(request,env,user,body,json){
 const p=new URL(request.url).pathname,m=request.method;
 if(!p.startsWith('/api/library/'))return null;
 if(user?.role!=='admin')return json({error:'Forbidden'},403);
 if(p==='/api/library/documents'&&m==='GET'){
 const url=new URL(request.url),q=(url.searchParams.get('q')||'').slice(0,200),category=(url.searchParams.get('category')||'').slice(0,40);
 const {results}=await env.DB.prepare("SELECT id,title,category,visibility,status,size_bytes,description,source,document_date,mime_type FROM documents WHERE (?='' OR category=?) AND (?='' OR instr(lower(title||' '||description||' '||keywords),lower(?))>0) ORDER BY title,id LIMIT 100").bind(category,category,q,q).all();
 const row=await env.DB.prepare('SELECT state_json FROM editorial_state WHERE id=1').first();
 const state=row?JSON.parse(row.state_json):{pages:[]};
 return json({documents:results.map(d=>({...d,uses:mediaReferences(state,d.id)}))});
 }
 const publication=p.match(/^\/api\/library\/documents\/([a-f0-9-]{36})\/publication$/);
 if(publication&&m==='POST'){
 const d=await body(request);
 if(!['private','members','public'].includes(d.visibility)||!['draft','published'].includes(d.status))return json({error:'Invalid publication'},400);
 const r=await env.DB.prepare('UPDATE documents SET visibility=?,status=? WHERE id=?').bind(d.visibility,d.status,publication[1]).run();
 return r.meta.changes===1?json({ok:true}):json({error:'Not found'},404);
 }
 const edit=p.match(/^\/api\/library\/documents\/([a-f0-9-]{36})$/);
 if(edit&&m==='DELETE'){
 const id=edit[1];
 const row=await env.DB.prepare('SELECT state_json FROM editorial_state WHERE id=1').first();
 if(row&&mediaReferences(JSON.parse(row.state_json),id).length)return json({error:'Ce fichier est utilisé dans une page'},409);
 const d=await env.DB.prepare('SELECT object_key FROM documents WHERE id=?').bind(id).first();
 if(!d)return json({error:'Not found'},404);
 await env.DB.prepare("UPDATE documents SET status='draft',visibility='private' WHERE id=?").bind(id).run();
 await env.MEDIA.delete(d.object_key);
 await env.DB.batch([env.DB.prepare('DELETE FROM document_grants WHERE document_id=?').bind(id),env.DB.prepare('DELETE FROM documents WHERE id=?').bind(id)]);
 return json({ok:true});
 }
 if(edit&&m==='POST'){
 const d=await body(request);
 if(typeof d.title!=='string'||!d.title.trim()||d.title.length>250||!categories.includes(d.category)||typeof d.description!=='string'||d.description.length>1500||typeof d.source!=='string'||d.source.length>500)return json({error:'Invalid metadata'},400);
 const r=await env.DB.prepare('UPDATE documents SET title=?,category=?,description=?,source=? WHERE id=?').bind(d.title.trim(),d.category,d.description,d.source,edit[1]).run();
 return r.meta.changes===1?json({ok:true}):json({error:'Not found'},404);
 }
 if(p==='/api/library/storage'&&m==='GET')return json(await storageUsage(env.DB));
 if(p==='/api/library/uploads'&&m==='POST')return json(await reserveUpload(env.DB,user,await body(request)),201);
 const match=p.match(/^\/api\/library\/uploads\/([a-f0-9-]{36})\/(start|part|finish|abort)(?:\/(\d+))?$/);
 if(!match||m!=='POST')return json({error:'Not found'},404);
 const [,id,action,part]=match;
 if(action==='start'&&!part)return json(await startMultipart(env.DB,env.MEDIA,user,id));
 if(action==='part'&&part)return json(await uploadPart(env.DB,env.MEDIA,user,id,Number(part),request));
 if(action==='finish'&&!part)return json(await finalizeUpload(env.DB,env.MEDIA,user,id,await body(request)));
 if(action==='abort'&&!part){await abortUpload(env.DB,env.MEDIA,user,id);return json({ok:true})}
 return json({error:'Not found'},404);
}
