import {memberAuth} from './member-auth.mjs';
import {memberRoute} from './member-routes.mjs';
import {permanentLogin} from './permanent-login.mjs';
import {inlineTypes} from './media-types.mjs';
import {editorialRoute,mediaReferences} from './editorial-state.mjs';
import {cleanupExpired} from './multipart.mjs';
import {pageRoute} from './page-routes.mjs';
import {libraryRoute} from './library-routes.mjs';
import {sessionUser,canReadDocument,sameOrigin} from './access.mjs';
import {hash,cookie} from './auth.mjs';
const headers={'Cache-Control':'no-store','Content-Type':'application/json; charset=utf-8','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'"};
const json=(data,status=200,extra={})=>new Response(JSON.stringify(data),{status,headers:{...headers,...extra}});
async function body(req,max=4096){const reader=req.body?.getReader();if(!reader)throw Error('body');let n=0,s='';const dec=new TextDecoder();while(true){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>max){await reader.cancel();throw Error('size')}s+=dec.decode(value,{stream:true})}return JSON.parse(s+dec.decode())}
export default {async scheduled(event,env,ctx){
 ctx.waitUntil(cleanupExpired(env.DB,env.MEDIA));
 const now=Date.now();
 ctx.waitUntil(env.DB.batch([
  env.DB.prepare('DELETE FROM member_auth_limits WHERE expires_at<=?').bind(now),
  env.DB.prepare('DELETE FROM member_activation_tokens WHERE expires_at<=?').bind(now),
  env.DB.prepare('DELETE FROM sessions WHERE expires_at<=?').bind(now)
 ]));
},async fetch(request,env){
 try{
 const url=new URL(request.url),p=url.pathname,m=request.method;
 if(env.ENABLE_SITE!=='true')return json({error:'Unavailable'},503);
 if(!['GET','HEAD'].includes(m)&&!sameOrigin(request))return json({error:'Forbidden'},403);
 if(p==='/api/login'&&m==='POST')return await permanentLogin(request,env,body,json);
 if(p==='/api/member/activate'||p==='/api/member/login')return await memberAuth(request,env,body,json);
 if(p.startsWith('/api/')||p.startsWith('/media/')){
 const user=await sessionUser(request,env.DB);
 const publicRead=['GET','HEAD'].includes(m)&&(p==='/api/site/state'||p==='/api/pages'||p.startsWith('/api/pages/')||p.startsWith('/media/'));
 if(!user&&!publicRead&&!(p==='/api/logout'&&m==='POST'))return json({error:'Connexion requise'},401);
 const members=await memberRoute(request,env,user,body,json);if(members)return members;
 const editorial=await editorialRoute(request,env,user,body,json);if(editorial)return editorial;
 const page=await pageRoute(request,env,user,body,json);if(page)return page;
 const library=await libraryRoute(request,env,user,body,json);if(library)return library;
 if(p==='/api/session'&&m==='GET')return user?json({user}):json({error:'Unauthorized'},401);
 if(p==='/api/logout'&&m==='POST'){const token=request.headers.get('Cookie')?.match(/(?:^|;\s*)__Host-poullic=([a-f0-9]{64})(?:;|$)/)?.[1];if(token)await env.DB.prepare('DELETE FROM sessions WHERE token_hash=?').bind(await hash(token)).run();return json({ok:true},200,{'Set-Cookie':cookie('',0)})}
 const match=p.match(/^\/media\/([a-zA-Z0-9_-]{1,100})$/);
 if(match&&(m==='GET'||m==='HEAD')){
 const d=await env.DB.prepare('SELECT * FROM documents WHERE id=?').bind(match[1]).first();
 const grant=d&&user?await env.DB.prepare('SELECT 1 FROM document_grants WHERE document_id=? AND user_id=?').bind(d.id,user.id).first():null;
 let allowed=canReadDocument(d,user,!!grant);
 if(d&&!allowed){const row=await env.DB.prepare('SELECT state_json FROM editorial_state WHERE id=1').first();allowed=!!row&&mediaReferences(JSON.parse(row.state_json),d.id,true).length>0; if(row&&user&&!allowed){const state=JSON.parse(row.state_json);allowed=mediaReferences({...state,pages:state.pages.filter(p=>p.status==='private').map(p=>({...p,status:'published'}))},d.id,true).length>0;}}
 if(!allowed)return json({error:'Not found'},404);
 const obj=m==='HEAD'?await env.MEDIA.head(d.object_key):await env.MEDIA.get(d.object_key);
 if(!obj)return json({error:'Not found'},404);
 const inline=url.searchParams.get('download')!=='1'&&inlineTypes.has(d.mime_type);
 const filename=encodeURIComponent((d.title.replace(/[\r\n]/g,'').slice(0,200)+(d.mime_type==='application/pdf'&&!/\.pdf$/i.test(d.title)?'.pdf':'')).replace(/['()*]/g,'_'));
 return new Response(m==='HEAD'?null:obj.body,{headers:{...headers,'Content-Type':inline?d.mime_type:'application/octet-stream','Content-Disposition':(inline?'inline':'attachment')+"; filename*=UTF-8''"+filename,'Content-Length':String(obj.size),'Accept-Ranges':'none'}});
 }
 return json({error:'Not found'},404);
 }
 if(/^\/coordination(?:\.html|\.js|\.css)?\/?$/.test(p))return json({error:'Not found'},404);
 if(m!=='GET'&&m!=='HEAD')return json({error:'Method not allowed'},405);
 const response=await env.ASSETS.fetch(request);
 if(!response.ok)return response;
 const h=new Headers(response.headers);
 const type=p==='/'||p.endsWith('.html')?'text/html; charset=utf-8':p.endsWith('.js')?'application/javascript; charset=utf-8':p.endsWith('.css')?'text/css; charset=utf-8':null;
 if(type){h.set('Content-Type',type);h.delete('Content-Disposition');}
 h.set('X-Content-Type-Options','nosniff');
 h.set('Referrer-Policy','no-referrer');
 h.set('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' https: data: blob:; media-src 'self' https: blob:; frame-src https:; object-src 'none'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'");
 return new Response(response.body,{status:response.status,headers:h});
 }catch{return json({error:'Request failed'},400)}
}};
