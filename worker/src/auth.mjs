export const randomToken=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');
export async function hash(token){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))),x=>x.toString(16).padStart(2,'0')).join('')}
export const cookie=(token,age)=>'__Host-poullic='+token+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age='+age;
export async function redeem(db,token){
 if(typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token))return null;
 const h=await hash(token), session=randomToken(), sh=await hash(session), now=Date.now();
 const result=await db.batch([
 db.prepare('INSERT INTO sessions(token_hash,user_id,expires_at) SELECT ?,i.user_id,? FROM invitations i JOIN users u ON u.id=i.user_id WHERE i.token_hash=? AND i.expires_at>? AND u.active=1').bind(sh,now+86400000,h,now),
 db.prepare('DELETE FROM invitations WHERE token_hash=?').bind(h)]);
 return result[0].meta.changes===1?session:null;
}
export async function invite(db,id){
 const token=randomToken();
 const r=await db.prepare('INSERT INTO invitations SELECT ?,id,? FROM users WHERE id=? AND active=1').bind(await hash(token),Date.now()+900000,id).run();
 return r.meta.changes===1?token:null;
}
