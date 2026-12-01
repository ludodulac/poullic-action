import {validatePage,publicPage} from './pages.mjs';
export async function pageRoute(request,env,user,body,json){
 const p=new URL(request.url).pathname,m=request.method;
 const match=p.match(/^\/api\/(admin\/)?pages\/([a-z0-9-]{1,80})$/);
 if(!match)return null;
 const [,admin,slug]=match;
 if(admin&&user?.role!=='admin')return json({error:'Forbidden'},403);
 const row=await env.DB.prepare('SELECT * FROM pages WHERE slug=?').bind(slug).first();
 if(m==='GET'){
 if(!row||(!admin&&row.status!=='published'))return json({error:'Not found'},404);
 const page={title:row.title,sections:JSON.parse(row.body_json)};
 return json(admin?{...page,version:row.version,status:row.status}:publicPage(page));
 }
 if(!admin||m!=='POST')return json({error:'Not found'},404);
 const input=await body(request,524288),page=validatePage(input);
 if(!['draft','hidden','published'].includes(input.status)||!Number.isInteger(input.version))return json({error:'Invalid'},400);
 if(!row&&input.version===0){await env.DB.prepare('INSERT INTO pages(id,slug,title,body_json,status) VALUES (?,?,?,?,?)').bind(crypto.randomUUID(),slug,page.title,JSON.stringify(page.sections),input.status).run();return json({version:1})}
 if(!row)return json({error:'Not found'},404);
 const r=await env.DB.prepare('UPDATE pages SET title=?,body_json=?,status=?,version=version+1 WHERE slug=? AND version=?').bind(page.title,JSON.stringify(page.sections),input.status,slug,input.version).run();
 return r.meta.changes===1?json({version:input.version+1}):json({error:'Conflict'},409);
}
