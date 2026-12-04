export async function memberRoute(request,env,user,body,json){
 const p=new URL(request.url).pathname,m=request.method;
 const match=p.match(/^\/api\/admin\/members(?:\/([a-zA-Z0-9-]+))?$/);
 if(!match)return null;
 if(user?.role!=='admin')return json({error:'Accès interdit'},403);
 const db=env.DB,id=match[1];
 if(m==='GET'&&!id){const r=await db.prepare("SELECT id,email,first_name,last_name,active FROM users WHERE role='member' AND id<>'poullic-shared-visitor' ORDER BY last_name,first_name,email").all();return json({members:r.results});}
 if((m==='POST'&&!id)||(m==='PUT'&&id)){
 const v=await body(request);
 const first=typeof v.first_name==='string'?v.first_name.trim():'',last=typeof v.last_name==='string'?v.last_name.trim():'',email=typeof v.email==='string'?v.email.trim().toLowerCase():'';
 if(!first||!last||first.length>100||last.length>100||email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return json({error:'Informations invalides'},400);
 const duplicate=await db.prepare('SELECT id FROM users WHERE email=?').bind(email).first();
 if(duplicate&&duplicate.id!==id)return json({error:'Adresse déjà utilisée'},409);
 if(!id){const newId=crypto.randomUUID();await db.prepare("INSERT INTO users(id,email,first_name,last_name,role,active) VALUES (?,?,?,?,'member',?)").bind(newId,email,first,last,v.active===false?0:1).run();return json({id:newId},201);}
 const existing=await db.prepare("SELECT id FROM users WHERE id=? AND role='member' AND id<>'poullic-shared-visitor'").bind(id).first();
 if(!existing)return json({error:'Membre introuvable'},404);
 if(typeof v.active!=='boolean')return json({error:'Statut invalide'},400);
 await db.batch([db.prepare("UPDATE users SET email=?,first_name=?,last_name=?,active=? WHERE id=? AND role='member'").bind(email,first,last,v.active?1:0,id),db.prepare('DELETE FROM sessions WHERE user_id=?').bind(id),db.prepare('DELETE FROM invitations WHERE user_id=?').bind(id)]);
 return json({ok:true});
 }
 return json({error:'Méthode non autorisée'},405);
}
