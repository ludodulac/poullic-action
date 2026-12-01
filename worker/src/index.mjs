import {sessionUser} from './access.mjs';
const headers={'Cache-Control':'no-store','Content-Type':'application/json; charset=utf-8','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer'};
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers});
export default {async fetch(request,env){
 const url=new URL(request.url);
 // Closed until deployment and authentication are explicitly validated.
 if(env.ENABLE_SITE!=='true') return json({error:'Unavailable'},503);
 if(url.pathname==='/api/session' && request.method==='GET'){
  const user=await sessionUser(request,env.DB);
  return user?json({user}):json({error:'Unauthorized'},401);
 }
 if(url.pathname.startsWith('/api/') || url.pathname.startsWith('/media/')) return json({error:'Not found'},404);
 if(request.method!=='GET' && request.method!=='HEAD') return json({error:'Method not allowed'},405);
 return env.ASSETS.fetch(request);
}};
