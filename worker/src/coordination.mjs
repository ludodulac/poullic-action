export async function coordinationRoute(request,env,user,body,json){
 const p=new URL(request.url).pathname,m=request.method;
 if(!p.startsWith('/api/coordination/'))return null;
 if(!user)return json({error:'Unauthorized'},401);
 const db=env.DB,admin=user.role==='admin';
 const allowed=async id=>admin||!!await db.prepare('SELECT 1 FROM pole_members WHERE pole_id=? AND user_id=?').bind(id,user.id).first();
 if(p==='/api/coordination/dashboard'&&m==='GET'){
 const {results:poles}=await db.prepare('SELECT p.id,p.title,p.description FROM poles p WHERE ?=1 OR EXISTS(SELECT 1 FROM pole_members pm WHERE pm.pole_id=p.id AND pm.user_id=?) ORDER BY p.title').bind(+admin,user.id).all();
 const {results:tasks}=await db.prepare('SELECT t.* FROM tasks t WHERE ?=1 OR EXISTS(SELECT 1 FROM pole_members pm WHERE pm.pole_id=t.pole_id AND pm.user_id=?) ORDER BY t.blocked DESC,t.due_date IS NULL,t.due_date LIMIT 200').bind(+admin,user.id).all();
 return json({poles,tasks});
 }
 if(p==='/api/coordination/tasks'&&m==='POST'){
 const d=await body(request);
 if(typeof d.poleId!=='string'||!await allowed(d.poleId))return json({error:'Forbidden'},403);
 if(typeof d.title!=='string'||!d.title.trim()||d.title.length>200||!['low','normal','high'].includes(d.priority))return json({error:'Invalid task'},400);
 if(d.dueDate!=null&&!/^\d{4}-\d{2}-\d{2}$/.test(d.dueDate))return json({error:'Invalid date'},400);
 const id=crypto.randomUUID();
 await db.batch([db.prepare('INSERT INTO tasks(id,pole_id,title,priority,due_date,created_by,created_at) VALUES (?,?,?,?,?,?,?)').bind(id,d.poleId,d.title.trim(),d.priority,d.dueDate||null,user.id,Date.now()),db.prepare('INSERT INTO audit(id,actor_id,action,object_id,created_at) VALUES (?,?,?,?,?)').bind(crypto.randomUUID(),user.id,'task.create',id,Date.now())]);
 return json({id},201);
 }
 const match=p.match(/^\/api\/coordination\/tasks\/([a-f0-9-]{36})$/);
 if(match&&m==='POST'){
 const t=await db.prepare('SELECT * FROM tasks WHERE id=?').bind(match[1]).first();
 if(!t||!await allowed(t.pole_id))return json({error:'Not found'},404);
 const d=await body(request);
 if(!['todo','doing','done'].includes(d.status)||typeof d.blocked!=='boolean'||!Number.isInteger(d.version))return json({error:'Invalid'},400);
 const r=await db.prepare('UPDATE tasks SET status=?,blocked=?,version=version+1 WHERE id=? AND version=?').bind(d.status,+d.blocked,t.id,d.version).run();
 return r.meta.changes===1?json({ok:true}):json({error:'Conflict'},409);
 }
 return json({error:'Not found'},404);
}
