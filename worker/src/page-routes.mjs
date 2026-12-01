import {validatePage,publicPage} from './pages.mjs';
export async function pageRoute(request,env,user,body,json){
 const p=new URL(request.url).pathname,m=request.method;
 if(m==='GET'&&(p==='/api/pages'||p==='/api/admin/pages')){const admin=p.includes('/admin/');if(admin&&user?.role!=='admin')return json({error:'Forbidden'},403);const {results}=await env.DB.prepare(admin?'SELECT slug,title,status,version FROM pages ORDER BY title':"SELECT slug,title FROM pages WHERE status='published' ORDER BY title").all();return json({pages:results})}
 const match=p.match(/^\/api\/(admin\/)?pages\/([a-z0-9-]{1,80})$/);
 if(!match)return null;
 const [,admin,slug]=match;
 if(admin&&user?.role!=='admin')return json({error:'Forbidden'},403);
 const row=await env.DB.prepare('SELECT * FROM pages WHERE slug=?').bind(slug).first();
 if(m==='GET'){
 if(!row||(!admin&&row.status!=='published'))return json({error:'Not found'},404);
 const page={title:row.title,sections:JSON.parse(row.body_json)};
 if(admin)return json({...page,version:row.version,status:row.status});
 const visible=publicPage(page);
 const ids=[...new Set(visible.sections.flatMap(s=>s.columns.flatMap(c=>c.blocks.filter(b=>b.type==='document').map(b=>b.documentId))))];
 const allowed=new Set();
 for(let i=0;i<ids.length;i+=50){const batch=ids.slice(i,i+50);const {results}=await env.DB.prepare("SELECT id FROM documents WHERE status='published' AND visibility='public' AND id IN ("+batch.map(()=>'?').join(',')+")").bind(...batch).all();for(const d of results)allowed.add(d.id)}
 for(const s of visible.sections)for(const c of s.columns)c.blocks=c.blocks.filter(b=>b.type!=='document'||allowed.has(b.documentId));
 return json(visible);
 }
 if(!admin||m!=='POST')return json({error:'Not found'},404);
 const input=await body(request,524288),page=validatePage(input);
 if(!['draft','hidden','published'].includes(input.status)||!Number.isInteger(input.version))return json({error:'Invalid'},400);
 if(!row&&input.version===0){await env.DB.prepare('INSERT INTO pages(id,slug,title,body_json,status) VALUES (?,?,?,?,?)').bind(crypto.randomUUID(),slug,page.title,JSON.stringify(page.sections),input.status).run();return json({version:1})}
 if(!row)return json({error:'Not found'},404);
 const r=await env.DB.prepare('UPDATE pages SET title=?,body_json=?,status=?,version=version+1 WHERE slug=? AND version=?').bind(page.title,JSON.stringify(page.sections),input.status,slug,input.version).run();
 return r.meta.changes===1?json({version:input.version+1}):json({error:'Conflict'},409);
}
