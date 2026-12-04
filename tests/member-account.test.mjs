import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readdirSync,readFileSync} from 'node:fs';
import worker from '../worker/src/index.mjs';
import {hash} from '../worker/src/auth.mjs';

const origin='https://poullic.example.invalid';
const email='membre@example.invalid',password='Exemple seul au test 42';
const adminCode='Code-exclusivement-fictif';
const migrations=new URL('../worker/migrations/',import.meta.url);

function setup(t){
 const sql=new DatabaseSync(':memory:');
 t.after(()=>sql.close());
 for(const file of readdirSync(migrations).sort())sql.exec(readFileSync(new URL(file,migrations),'utf8'));
 sql.prepare("INSERT INTO users(id,email,role,active) VALUES ('admin',?,'admin',1)").run('ludodulac'+'@gmail.com');
 sql.exec("INSERT INTO pages(id,slug,title,status) VALUES ('old-public','ancienne','Page publique historique','published')");
 sql.exec("INSERT INTO documents(id,object_key,title,status,visibility,size_bytes,mime_type) VALUES ('private-file','obj','Pièce','draft','private',1,'application/pdf')");
 const page=(id,status,blocks)=>({id,slug:id,title:id,placement:'menu',status,blocks});
 const state={title:'Test',tagline:'',homeId:'accueil',pages:[
  page('accueil','published',[{type:'text',text:'accueil public'}]),
  page('reserve','private',[{type:'text',text:'réservé aux membres'},{type:'document',mediaId:'private-file'}]),
  page('draft','draft',[{type:'text',text:'brouillon'}])
 ]};
 sql.prepare('INSERT INTO editorial_state(id,version,state_json) VALUES (1,1,?)').run(JSON.stringify(state));
 const db={
  prepare(source){const stmt=sql.prepare(source);let args=[];return {
   bind(...params){args=params;return this},
   async run(){return {meta:{changes:Number(stmt.run(...args).changes)}}},
   async first(){return stmt.get(...args)??null},
   async all(){return {results:stmt.all(...args)}}
  }},
  async batch(items){
   sql.exec('BEGIN IMMEDIATE');
   try{
    // Every SQLite statement executes synchronously before yielding;
    // a D1 batch is likewise committed or rolled back as a single unit.
    const writes=items.map(x=>x.run());
    const results=await Promise.all(writes);
    sql.exec('COMMIT');return results;
   }catch(error){sql.exec('ROLLBACK');throw error}
  }
 };
 let reads=0;
 const env={ENABLE_SITE:'true',ADMIN_CODE:adminCode,VISITOR_CODE:'ancien-code-test',DB:db,
  MEDIA:{async get(){reads++;return {body:'x',size:1}},async head(){reads++;return {size:1}}}};
 const call=(path,{method='GET',data,cookie,ip='192.0.2.1',from=origin,contentType='application/json'}={})=>{
  const headers={'CF-Connecting-IP':ip};
  if(method!=='GET'&&method!=='HEAD')headers.Origin=from;
  if(cookie)headers.Cookie=cookie;
  if(data!==undefined)headers['Content-Type']=contentType;
  return worker.fetch(new Request(origin+path,{method,headers,body:data===undefined?undefined:JSON.stringify(data)}),env);
 };
 const admin=async()=>cookieOf(await call('/api/login',{method:'POST',data:{token:adminCode}}));
 return {sql,call,admin,reads:()=>reads};
}
const cookieOf=r=>r.headers.get('set-cookie')?.split(';')[0];
const post=(f,path,data,cookie,options={})=>f.call(path,{method:'POST',data,cookie,...options});
async function create(f,admin,mail=email){
 const r=await post(f,'/api/admin/members',{email:mail},admin);
 assert.equal(r.status,201);
 return (await r.json()).id;
}
const invitationPath=id=>'/api/admin/members/'+id+'/activation';
async function invite(f,admin,id){
 const r=await post(f,invitationPath(id),undefined,admin);
 assert.equal(r.status,201);
 const {link,expires_at}=await r.json(),u=new URL(link);
 assert.equal(u.origin,origin);assert.equal(u.pathname,'/');assert.equal(u.search,'');
 assert.match(u.hash,/^#activate=[a-f0-9]{64}$/);
 assert.ok(expires_at>Date.now()+23*3600000);
 return u.hash.slice(10);
}
const finish=(f,token,pass=password)=>post(f,'/api/member/activate',{token,password:pass});
const login=(f,mail=email,pass=password)=>post(f,'/api/member/login',{email:mail,password:pass});
const edit=(f,admin,id,data)=>f.call('/api/admin/members/'+id,{method:'PUT',cookie:admin,data});
const list=async(f,admin)=>(await (await f.call('/api/admin/members',{cookie:admin})).json()).members;

test('admin invite → activate → log in → read private page and PDF → log out',async t=>{
 const f=setup(t),admin=await f.admin();assert.ok(admin);
 const id=await create(f,admin,' MEMBRE@example.invalid ');
 assert.deepEqual((await list(f,admin)).map(m=>[m.email,m.access_status]),[[email,'not_invited']]);
 assert.equal((await post(f,'/api/admin/members',{email},admin)).status,409);
 assert.equal((await login(f)).status,401);
 let state=(await (await f.call('/api/site/state')).json()).state;
 assert.equal(state.pages.length,2);
 assert.equal(state.pages[1].locked,true);assert.deepEqual(state.pages[1].blocks,[]);
 assert.equal((await f.call('/api/pages/ancienne')).status,200);
 for(const method of ['GET','HEAD'])assert.equal((await f.call('/media/private-file',{method})).status,404);
 assert.equal(f.reads(),0);
 const token=await invite(f,admin,id);
 assert.equal(f.sql.prepare('SELECT token_hash FROM member_activation_tokens').get().token_hash,await hash(token));
 assert.equal((await list(f,admin))[0].access_status,'invited');
 assert.equal((await finish(f,token,'too short')).status,400);
 const saved=await finish(f,token);assert.equal(saved.status,200);assert.equal(cookieOf(saved),undefined);
 assert.equal((await finish(f,token)).status,400);
 assert.equal((await list(f,admin))[0].access_status,'active');
 assert.equal((await post(f,invitationPath(id),undefined,admin)).status,409);
 assert.equal((await login(f,email,'mauvais mot de passe')).status,401);
 const signed=await login(f,'MEMBRE@example.invalid');assert.equal(signed.status,200);
 assert.match(signed.headers.get('set-cookie'),/^__Host-poullic=.*; Path=\/; Secure; HttpOnly; SameSite=Strict; Max-Age=86400$/);
 const cookie=cookieOf(signed);
 assert.equal((await f.call('/api/session',{cookie})).status,200);
 assert.equal((await f.call('/api/admin/state',{cookie})).status,403);
 assert.equal((await post(f,invitationPath(id),undefined,cookie)).status,403);
 state=(await (await f.call('/api/site/state',{cookie})).json()).state;
 assert.equal(state.pages[1].blocks[0].text,'réservé aux membres');
 assert.equal(state.pages.some(p=>p.id==='draft'),false);
 for(const method of ['GET','HEAD'])assert.equal((await f.call('/media/private-file',{method,cookie})).status,200);
 assert.equal(f.reads(),2);
 assert.equal((await post(f,'/api/logout',undefined,cookie)).status,200);
 assert.equal((await f.call('/api/session',{cookie})).status,401);
 assert.equal((await f.call('/media/private-file',{cookie})).status,404);
 assert.equal((await f.call('/api/admin/state',{cookie:admin})).status,200);
});

test('renewal and expiry; one concurrent consumer; failed write rolls back',async t=>{
 const f=setup(t),admin=await f.admin(),id=await create(f,admin);
 const oldest=await invite(f,admin,id),expired=await invite(f,admin,id);
 assert.equal((await finish(f,oldest)).status,400);
 f.sql.exec('UPDATE member_activation_tokens SET expires_at=0');
 assert.equal((await finish(f,expired)).status,400);
 assert.equal((await list(f,admin))[0].access_status,'not_invited');
 const token=await invite(f,admin,id);
 f.sql.exec("CREATE TRIGGER test_fail BEFORE DELETE ON member_activation_tokens BEGIN SELECT RAISE(ABORT,'test rollback'); END");
 assert.equal((await finish(f,token)).status,400);
 assert.equal(f.sql.prepare('SELECT count(*) n FROM member_credentials').get().n,0);
 f.sql.exec('DROP TRIGGER test_fail');
 const results=await Promise.all([finish(f,token),finish(f,token)]);
 assert.deepEqual(results.map(r=>r.status).sort(),[200,400]);
 assert.equal(f.sql.prepare('SELECT count(*) n FROM member_activation_tokens').get().n,0);
});

test('email edits and suspension invalidate links and sessions; name edit does not',async t=>{
 const f=setup(t),admin=await f.admin(),id=await create(f,admin);
 const pending=await invite(f,admin,id);
 const amended='new@example.invalid';
 assert.equal((await edit(f,admin,id,{email:amended,active:true})).status,200);
 assert.equal((await finish(f,pending)).status,400);
 assert.equal((await finish(f,await invite(f,admin,id))).status,200);
 const cookie=cookieOf(await login(f,amended));assert.ok(cookie);
 assert.equal((await edit(f,admin,id,{email:amended,first_name:'Test',active:true})).status,200);
 assert.equal((await f.call('/api/session',{cookie})).status,200);
 // A conflicting edit has no side effects on the active account.
 await create(f,admin,email);
 assert.equal((await edit(f,admin,id,{email,active:false})).status,409);
 assert.equal((await f.call('/api/session',{cookie})).status,200);
 assert.equal((await edit(f,admin,id,{email:amended,active:false})).status,200);
 assert.equal((await f.call('/api/session',{cookie})).status,401);
 assert.equal((await login(f,amended)).status,401);
 assert.equal((await post(f,invitationPath(id),undefined,admin)).status,409);
 assert.equal((await list(f,admin)).find(m=>m.id===id).access_status,'revoked');
 assert.equal((await edit(f,admin,id,{email:amended,active:true})).status,200);
 const revived=cookieOf(await login(f,amended));assert.ok(revived);
 assert.equal((await edit(f,admin,id,{email:'final@example.invalid',active:true})).status,200);
 assert.equal((await f.call('/api/session',{cookie:revived})).status,401);
 assert.equal((await login(f,'final@example.invalid')).status,401);
});

test('legacy visitor is not a member, origin checked, no public registration, and attempts bounded',async t=>{
 const f=setup(t),admin=await f.admin();
 assert.equal((await post(f,'/api/login',{token:'ancien-code-test'})).status,401);
 // Verify old cookies remain insufficient even if an old DB record is re-enabled.
 const stale='a'.repeat(64);
 f.sql.exec("UPDATE users SET active=1 WHERE id='poullic-shared-visitor'");
 f.sql.prepare("INSERT INTO sessions VALUES (?,'poullic-shared-visitor',?)").run(await hash(stale),Date.now()+10000);
 assert.equal((await f.call('/api/session',{cookie:'__Host-poullic='+stale})).status,401);
 assert.equal((await f.call('/api/member/login')).status,405);
 assert.equal((await post(f,'/api/member/register',{email,password})).status,401);
 assert.equal((await post(f,'/api/member/activate',{password},undefined,{from:'https://outside.invalid'})).status,403);
 assert.equal((await post(f,'/api/member/login',{email,password},undefined,{contentType:'text/plain'})).status,400);
 assert.equal((await post(f,'/api/admin/members',{email},undefined)).status,401);
 assert.equal((await post(f,invitationPath('poullic-shared-visitor'),undefined,admin)).status,404);
 const a=await login(f,'not-present@example.invalid'),b=await login(f,email,'wrong');
 assert.equal(a.status,b.status);assert.deepEqual(await a.json(),await b.json());
 for(let i=0;i<20;i++)assert.equal((await post(f,'/api/member/login',{email:'?'},undefined,{ip:'192.0.2.20'})).status,401);
 assert.equal((await post(f,'/api/member/login',{email:'?'},undefined,{ip:'192.0.2.20'})).status,429);
});
