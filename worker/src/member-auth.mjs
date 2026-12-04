import {cookie,hash,randomToken} from './auth.mjs';

export const SHARED_VISITOR_ID='poullic-shared-visitor';
export const normalizeEmail=value=>typeof value==='string'?value.trim().toLowerCase():'';
export const validEmail=email=>email.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
const enc=new TextEncoder();
const hex=bytes=>Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
const ttl=86400;
const tokenPattern=/^[a-f0-9]{64}$/;
const statement=(db,sql,...values)=>db.prepare(sql).bind(...values);

// Workers WebCrypto caps PBKDF2 at 100,000 iterations. Keep the password
// server-side under HTTPS, and never persist or log it.
async function derivePassword(password,salt){
 const key=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveBits']);
 return hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:enc.encode(salt),iterations:100000},key,256));
}
function equalHash(a,b){
 if(a.length!==b.length)return false;
 let diff=0;
 for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);
 return diff===0;
}
async function allowAttempt(request,db,action){
 const now=Date.now();
 // On the Worker this header is supplied by Cloudflare. Do not trust
 // X-Forwarded-For or any identity supplied in the login body.
 const key=await hash(action+':'+(request.headers.get('CF-Connecting-IP')||'unknown'));
 return !!await statement(db,`INSERT INTO member_auth_limits(key_hash,attempts,expires_at) VALUES (?,1,?)
  ON CONFLICT(key_hash) DO UPDATE SET
   attempts=CASE WHEN expires_at<=? THEN 1 ELSE attempts+1 END,
   expires_at=CASE WHEN expires_at<=? THEN excluded.expires_at ELSE expires_at END
  WHERE expires_at<=? OR attempts<20 RETURNING attempts`,key,now+300000,now,now,now).first();
}

export async function issueActivation(db,id,origin){
 const raw=randomToken(),expiresAt=Date.now()+ttl*1000;
 // The unique key replaces any previous invitation. A concurrent activation
 // and renewal cannot both succeed for the same unactivated account.
 const r=await statement(db,`INSERT INTO member_activation_tokens(token_hash,user_id,purpose,expires_at)
  SELECT ?,u.id,'activate',? FROM users u WHERE u.id=? AND u.role='member' AND u.active=1 AND u.id<>?
  AND NOT EXISTS(SELECT 1 FROM member_credentials c WHERE c.user_id=u.id)
  ON CONFLICT(user_id,purpose) DO UPDATE SET token_hash=excluded.token_hash,expires_at=excluded.expires_at`,
  await hash(raw),expiresAt,id,SHARED_VISITOR_ID).run();
 if(r.meta.changes!==1)return null;
 const link=new URL('/',origin);
 link.hash='activate='+raw;
 return {link:link.href,expires_at:expiresAt};
}

async function activate(db,input,json){
 const {token,password}=input;
 if(typeof token!=='string'||!tokenPattern.test(token))return json({error:'Lien invalide ou expiré. Demandez un nouveau lien à l’administration.'},400);
 if(typeof password!=='string'||password.length<12||password.length>128||!password.trim())
  return json({error:'Choisissez un mot de passe de 12 à 128 caractères.'},400);
 const tokenHash=await hash(token);
 const row=await statement(db,`SELECT u.id FROM member_activation_tokens t JOIN users u ON u.id=t.user_id
  WHERE t.token_hash=? AND t.purpose='activate' AND t.expires_at>? AND u.active=1 AND u.role='member' AND u.id<>?`,
  tokenHash,Date.now(),SHARED_VISITOR_ID).first();
 const invalid=()=>json({error:'Lien invalide ou expiré. Demandez un nouveau lien à l’administration.'},400);
 if(!row)return invalid();
 const salt=randomToken(),passwordHash=await derivePassword(password,salt),now=Date.now();
 const [stored]=await db.batch([
  statement(db,`INSERT INTO member_credentials(user_id,password_salt,password_hash,updated_at)
   SELECT u.id,?,?,? FROM member_activation_tokens t JOIN users u ON u.id=t.user_id
   WHERE t.token_hash=? AND t.user_id=? AND t.purpose='activate' AND t.expires_at>? AND u.active=1 AND u.role='member'
   ON CONFLICT(user_id) DO NOTHING`,salt,passwordHash,now,tokenHash,row.id,now),
  statement(db,`DELETE FROM member_activation_tokens WHERE token_hash=? AND user_id=?
   AND EXISTS(SELECT 1 FROM member_credentials WHERE user_id=?)`,tokenHash,row.id,row.id)
 ]);
 return stored.meta.changes===1?json({ok:true}):invalid();
}

async function login(db,input,json){
 const email=normalizeEmail(input.email),password=input.password;
 const denied=()=>json({error:'Adresse e-mail ou mot de passe incorrect.'},401);
 if(!validEmail(email)||typeof password!=='string'||!password||password.length>128)return denied();
 const row=await statement(db,`SELECT u.id,c.password_salt,c.password_hash FROM users u
  JOIN member_credentials c ON c.user_id=u.id WHERE u.email=? AND u.role='member' AND u.active=1 AND u.id<>?`,
  email,SHARED_VISITOR_ID).first();
 // Do the same derivation for unknown/inactive users to avoid a fast path.
 const derived=await derivePassword(password,row?.password_salt||'0'.repeat(64));
 if(!equalHash(derived,row?.password_hash||'0'.repeat(64))||!row)return denied();
 const raw=randomToken(),digest=await hash(raw);
 const r=await statement(db,`INSERT INTO sessions(token_hash,user_id,expires_at)
  SELECT ?,u.id,? FROM users u JOIN member_credentials c ON c.user_id=u.id
  WHERE u.id=? AND u.role='member' AND u.active=1 AND u.email=? AND c.password_salt=? AND c.password_hash=?`,
  digest,Date.now()+ttl*1000,row.id,email,row.password_salt,row.password_hash).run();
 return r.meta.changes===1?json({ok:true,role:'member'},200,{'Set-Cookie':cookie(raw,ttl)}):denied();
}

export async function memberAuth(request,env,body,json){
 const url=new URL(request.url),action=url.pathname;
 if(url.protocol!=='https:'&&!(url.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(url.hostname)))
  return json({error:'Connexion sécurisée requise'},403);
 if(request.method!=='POST')return json({error:'Méthode non autorisée'},405);
 if(!/^application\/json(?:;|$)/i.test(request.headers.get('content-type')||''))
  return json({error:'Requête invalide'},400);
 if(!await allowAttempt(request,env.DB,action))return json({error:'Trop de tentatives. Réessayez dans cinq minutes.'},429);
 const input=await body(request);
 if(!input||typeof input!=='object'||Array.isArray(input))return json({error:'Requête invalide'},400);
 return action.endsWith('/activate')?activate(env.DB,input,json):login(env.DB,input,json);
}
