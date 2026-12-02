import {hash,randomToken,cookie} from './auth.mjs';
export async function permanentLogin(request,env,body,json){
 const ip=request.headers.get('CF-Connecting-IP')||'unknown';
 const key=await hash(ip),now=Date.now();
 const input=await body(request);
 const code=typeof input.token==='string'?input.token:'';
 const admin=await env.ADMIN_CODE?.get?.()||env.ADMIN_CODE;
 const visitor=await env.VISITOR_CODE?.get?.()||env.VISITOR_CODE;
 if(!admin||!visitor)return json({error:'Connexion non configurée'},503);
 const limit=await env.DB.prepare("INSERT INTO permanent_login_limits(ip_hash,attempts,expires_at) VALUES (?,1,?) ON CONFLICT(ip_hash) DO UPDATE SET attempts=CASE WHEN expires_at<=? THEN 1 ELSE attempts+1 END,expires_at=CASE WHEN expires_at<=? OR attempts=19 THEN ? ELSE expires_at END WHERE expires_at<=? OR attempts<20 RETURNING attempts").bind(key,now+300000,now,now,now+300000,now).first();
 if(!limit)return json({error:'Réessayez dans cinq minutes'},429);
 const digest=await hash(code);const equal=(a,b)=>{let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);return diff===0;};
 const role=equal(digest,await hash(admin))?'admin':equal(digest,await hash(visitor))?'member':null;
 if(!role)return json({error:'Code incorrect'},401);
 const user=await env.DB.prepare("SELECT id FROM users WHERE role=? AND active=1 AND email=?").bind(role,role==='admin'?'ludodulac@gmail.com':'visitor@poullic.invalid').first();
 if(!user)return json({error:'Compte non configuré'},503);
 const token=randomToken();
 await env.DB.batch([env.DB.prepare('INSERT INTO sessions(token_hash,user_id,expires_at) VALUES (?,?,?)').bind(await hash(token),user.id,now+86400000),env.DB.prepare('DELETE FROM permanent_login_limits WHERE ip_hash=?').bind(key)]);
 return json({ok:true,role},200,{'Set-Cookie':cookie(token,86400)});
}
