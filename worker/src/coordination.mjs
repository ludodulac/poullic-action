import {canReadDocument} from './access.mjs';
export async function coordinationRoute(request,env,user,body,json){
 const p=new URL(request.url).pathname,m=request.method;
 if(!p.startsWith('/api/coordination/'))return null;
 if(!user)return json({error:'Unauthorized'},401);
 const db=env.DB,admin=user.role==='admin';
 const audit=(action,id)=>db.prepare('INSERT INTO audit(id,actor_id,action,object_id,created_at) VALUES (?,?,?,?,?)').bind(crypto.randomUUID(),user.id,action,id,Date.now()).run();
 const allowed=async id=>admin||!!await db.prepare('SELECT 1 FROM pole_members WHERE pole_id=? AND user_id=?').bind(id,user.id).first();
 if(p==='/api/coordination/members'&&admin){
 if(m==='GET'){const {results}=await db.prepare('SELECT id,email,role,active FROM users ORDER BY email LIMIT 200').all();const {results:memberships}=await db.prepare('SELECT pole_id,user_id FROM pole_members').all();return json({members:results,memberships})}
 if(m==='POST'){const d=await body(request);if(typeof d.email!=='string'||d.email.length>254||!/^\S+@\S+\.\S+$/.test(d.email))return json({error:'Invalid email'},400);const id=crypto.randomUUID();await db.prepare("INSERT INTO users(id,email,role,active) VALUES (?,?,'member',1)").bind(id,d.email.trim()).run();return json({id},201)}
 }
 if(p==='/api/coordination/membership'&&m==='POST'&&admin){const d=await body(request);if(typeof d.userId!=='string'||typeof d.poleId!=='string'||typeof d.enabled!=='boolean')return json({error:'Invalid'},400);await db.prepare(d.enabled?'INSERT OR IGNORE INTO pole_members(pole_id,user_id) VALUES (?,?)':'DELETE FROM pole_members WHERE pole_id=? AND user_id=?').bind(d.poleId,d.userId).run();return json({ok:true})}
 const detail=p.match(/^\/api\/coordination\/tasks\/([a-f0-9-]{36})\/(details|comment|subtask|assign|document|edit)$/);
 if(detail){
 const t=await db.prepare('SELECT * FROM tasks WHERE id=?').bind(detail[1]).first();if(!t||!await allowed(t.pole_id))return json({error:'Not found'},404);
 if(detail[2]==='details'&&m==='GET'){const {results:subtasks}=await db.prepare('SELECT * FROM subtasks WHERE task_id=? ORDER BY id').bind(t.id).all();const {results:comments}=await db.prepare('SELECT id,author_id,body,created_at FROM task_comments WHERE task_id=? ORDER BY created_at LIMIT 100').bind(t.id).all();const {results:linked}=await db.prepare('SELECT d.*,EXISTS(SELECT 1 FROM document_grants g WHERE g.document_id=d.id AND g.user_id=?) AS granted FROM task_documents td JOIN documents d ON d.id=td.document_id WHERE td.task_id=?').bind(user.id,t.id).all();const documents=linked.filter(d=>canReadDocument(d,user,!!d.granted)).map(d=>({id:d.id,title:d.title}));const {results:history}=await db.prepare("SELECT action,created_at FROM audit WHERE object_id=? ORDER BY created_at DESC LIMIT 50").bind(t.id).all();return json({task:t,subtasks,comments,documents,history})}
 if(m!=='POST')return json({error:'Invalid method'},405);
 const d=await body(request);
 if(detail[2]==='edit'){
 if(typeof d.title!=='string'||!d.title.trim()||d.title.length>200||typeof d.description!=='string'||d.description.length>2000||!['low','normal','high'].includes(d.priority)||!Number.isInteger(d.version)|| (d.dueDate!==null&&!/^\d{4}-\d{2}-\d{2}$/.test(d.dueDate)))return json({error:'Invalid'},400);
 const r=await db.prepare('UPDATE tasks SET title=?,description=?,priority=?,due_date=?,version=version+1 WHERE id=? AND version=?').bind(d.title.trim(),d.description,d.priority,d.dueDate,t.id,d.version).run();if(r.meta.changes!==1)return json({error:'Conflict'},409);await audit('task.edit',t.id);return json({ok:true});
 }
 if(detail[2]==='document'&&admin&&typeof d.documentId==='string'){const doc=await db.prepare('SELECT id FROM documents WHERE id=?').bind(d.documentId).first();if(!doc)return json({error:'Not found'},404);await db.prepare(d.remove===true?'DELETE FROM task_documents WHERE task_id=? AND document_id=?':'INSERT OR IGNORE INTO task_documents(task_id,document_id) VALUES (?,?)').bind(t.id,d.documentId).run();await audit(d.remove===true?'task.document.remove':'task.document.add',t.id);return json({ok:true})}
 if(detail[2]==='comment'&&typeof d.text==='string'&&d.text.trim()&&d.text.length<=2000){await db.prepare('INSERT INTO task_comments VALUES (?,?,?,?,?)').bind(crypto.randomUUID(),t.id,user.id,d.text.trim(),Date.now()).run();await audit('task.comment',t.id);return json({ok:true})}
 if(detail[2]==='subtask'){if(typeof d.id==='string'&&typeof d.done==='boolean'){await db.prepare('UPDATE subtasks SET done=? WHERE id=? AND task_id=?').bind(+d.done,d.id,t.id).run();await audit('task.subtask.status',t.id);return json({ok:true})}if(typeof d.title==='string'&&d.title.trim()&&d.title.length<=200){await db.prepare('INSERT INTO subtasks(id,task_id,title) VALUES (?,?,?)').bind(crypto.randomUUID(),t.id,d.title.trim()).run();await audit('task.subtask.create',t.id);return json({ok:true})}}
 if(detail[2]==='assign'&&admin){if(d.userId!==null&&!await db.prepare('SELECT 1 FROM pole_members pm JOIN users u ON u.id=pm.user_id WHERE pm.pole_id=? AND pm.user_id=? AND u.active=1').bind(t.pole_id,d.userId).first())return json({error:'Invalid assignee'},400);await db.prepare('UPDATE tasks SET assignee_id=?,version=version+1 WHERE id=?').bind(d.userId,t.id).run();await audit('task.assign',t.id);return json({ok:true})}
 return json({error:'Invalid'},400);
 }
 const pole=p.match(/^\/api\/coordination\/poles\/([a-z-]+)$/);
 if(pole&&m==='POST'&&admin){const d=await body(request);if(typeof d.description!=='string'||d.description.length>2000)return json({error:'Invalid'},400);const r=await db.prepare('UPDATE poles SET description=? WHERE id=?').bind(d.description,pole[1]).run();return r.meta.changes===1?json({ok:true}):json({error:'Not found'},404)}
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
 if(r.meta.changes!==1)return json({error:'Conflict'},409);await db.prepare('INSERT INTO audit(id,actor_id,action,object_id,created_at) VALUES (?,?,?,?,?)').bind(crypto.randomUUID(),user.id,'task.status',t.id,Date.now()).run();return json({ok:true});
 }
 return json({error:'Not found'},404);
}
