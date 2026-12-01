import {reserveUpload,storageUsage} from './library.mjs';
import {startMultipart,uploadPart,abortUpload,finalizeUpload} from './multipart.mjs';
export async function libraryRoute(request,env,user,body,json){
 const p=new URL(request.url).pathname,m=request.method;
 if(!p.startsWith('/api/library/'))return null;
 if(user?.role!=='admin')return json({error:'Forbidden'},403);
 if(p==='/api/library/documents'&&m==='GET'){
 const url=new URL(request.url),q=(url.searchParams.get('q')||'').slice(0,200),category=(url.searchParams.get('category')||'').slice(0,40);
 const {results}=await env.DB.prepare("SELECT id,title,category,visibility,status,size_bytes,description,source,document_date FROM documents WHERE (?='' OR category=?) AND (?='' OR instr(lower(title||' '||description||' '||keywords),lower(?))>0) ORDER BY title,id LIMIT 100").bind(category,category,q,q).all();
 return json({documents:results});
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
