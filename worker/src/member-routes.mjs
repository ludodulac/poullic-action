import {issueActivation,normalizeEmail,validEmail,SHARED_VISITOR_ID} from './member-auth.mjs';

export async function memberRoute(request,env,user,body,json){
 const {pathname,origin}=new URL(request.url),method=request.method;
 const match=pathname.match(/^\/api\/admin\/members(?:\/([a-zA-Z0-9-]{1,100})(\/activation)?)?$/);
 if(!match)return null;
 if(user?.role!=='admin')return json({error:'Accès interdit'},403);
 const db=env.DB,[,id,activation]=match;
 const q=(sql,...args)=>db.prepare(sql).bind(...args);
 const find=()=>q("SELECT id,active FROM users WHERE id=? AND role='member' AND id<>?",id,SHARED_VISITOR_ID).first();
 if(activation){
  if(method!=='POST')return json({error:'Méthode non autorisée'},405);
  const member=await find();
  if(!member)return json({error:'Membre introuvable'},404);
  const invitation=await issueActivation(db,id,origin);
  return invitation?json(invitation,201):json({error:'Ce membre est désactivé ou son compte est déjà activé.'},409);
 }
 if(method==='GET'&&!id){
  const r=await q(`SELECT u.id,u.email,u.first_name,u.last_name,u.active,CASE
   WHEN u.active=0 THEN 'revoked' WHEN c.user_id IS NOT NULL THEN 'active'
   WHEN EXISTS(SELECT 1 FROM member_activation_tokens t WHERE t.user_id=u.id AND t.purpose='activate' AND t.expires_at>?) THEN 'invited'
   ELSE 'not_invited' END AS access_status FROM users u LEFT JOIN member_credentials c ON c.user_id=u.id
   WHERE u.role='member' AND u.id<>? ORDER BY u.last_name,u.first_name,u.email`,Date.now(),SHARED_VISITOR_ID).all();
  return json({members:r.results});
 }
 if((method==='POST'&&!id)||(method==='PUT'&&id)){
  const v=await body(request);
  if(!v||typeof v!=='object'||Array.isArray(v))return json({error:'Informations invalides'},400);
  const first=typeof v.first_name==='string'?v.first_name.trim():'',last=typeof v.last_name==='string'?v.last_name.trim():'',email=normalizeEmail(v.email);
  if(first.length>100||last.length>100||!validEmail(email))return json({error:'Informations invalides'},400);
  if((id||v.active!==undefined)&&typeof v.active!=='boolean')return json({error:'Statut invalide'},400);
  if(id&&!await find())return json({error:'Membre introuvable'},404);
  const duplicate=()=>json({error:'Adresse déjà utilisée'},409);
  try{
   if(!id){
    const newId=crypto.randomUUID();
    const r=await q("INSERT INTO users(id,email,first_name,last_name,role,active) VALUES (?,?,?,?,'member',?) ON CONFLICT(email) DO NOTHING",
     newId,email,first,last,v.active===false?0:1).run();
    return r.meta.changes===1?json({id:newId},201):duplicate();
   }
   const active=v.active?1:0;
   // Do not revoke access for a name-only edit. An email change starts over;
   // a suspension discards all access links/sessions, but keeps credentials.
   const owner="SELECT id FROM users WHERE id=? AND role='member' AND id<>?";
   const invalidate=owner+' AND (email<>? COLLATE NOCASE OR ?=0)';
   const updated=await db.batch([
    q('DELETE FROM sessions WHERE user_id IN ('+invalidate+')',id,SHARED_VISITOR_ID,email,active),
    q('DELETE FROM member_activation_tokens WHERE user_id IN ('+invalidate+')',id,SHARED_VISITOR_ID,email,active),
    q('DELETE FROM member_credentials WHERE user_id IN ('+owner+' AND email<>? COLLATE NOCASE)',id,SHARED_VISITOR_ID,email),
    q("UPDATE users SET email=?,first_name=?,last_name=?,active=? WHERE id=? AND role='member' AND id<>?",email,first,last,active,id,SHARED_VISITOR_ID)
   ]);
   return updated[3].meta.changes===1?json({ok:true}):json({error:'Membre introuvable'},404);
  }catch(error){
   if(/UNIQUE constraint failed: users\.email/i.test(String(error?.message)))return duplicate();
   throw error;
  }
 }
 return json({error:'Méthode non autorisée'},405);
}
