import {Miniflare} from 'miniflare';
import chromiumBin from '@sparticuz/chromium';
import {chromium} from 'playwright';
import {readFile,readdir,stat} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';

// Local Chromium with same-origin checks, native workerd/D1/R2 and synthetic data.
const root=fileURLToPath(new URL('../',import.meta.url)),assets=resolve(root,'public');
const mf=new Miniflare({modules:true,scriptPath:resolve(root,'worker/src/index.mjs'),modulesRoot:resolve(root,'worker/src'),
 compatibilityDate:'2026-08-06',bindings:{ENABLE_SITE:'true',ADMIN_CODE:'only-in-test-code'},d1Databases:{DB:'poullic-test'},r2Buckets:{MEDIA:'poullic-test-media'},
 serviceBindings:{ASSETS:async request=>{
  const url=new URL(request.url),path=resolve(assets,'.'+url.pathname);
  if(!path.startsWith(assets+sep)&&path!==assets)return new Response('Not found',{status:404});
  const file=path===assets?resolve(assets,'index.html'):path;
  if(!await stat(file).then(s=>s.isFile()).catch(()=>false))return new Response('Not found',{status:404});
  const headers={'Content-Type':({'.js':'text/javascript','.css':'text/css','.html':'text/html'})[extname(file)]||'application/octet-stream'};
  return new Response(await readFile(file),{headers});
 }}});
let browser;
try{
 const db=await mf.getD1Database('DB'), base=(await mf.ready).origin;
 for(const f of (await readdir(resolve(root,'worker/migrations'))).sort()){
  const sql=(await readFile(resolve(root,'worker/migrations',f),'utf8')).replace(/^--.*$/gm,'').trim();
  const statements=sql.split(/;\s*(?=(?:CREATE|INSERT|ALTER|DROP|UPDATE|DELETE)\b|$)/i).map(s=>s.trim()).filter(Boolean);
  await db.batch(statements.map(s=>db.prepare(s)));
 }
 await db.prepare("INSERT INTO users(id,email,role,active) VALUES ('admin-test',?,'admin',1)").bind('ludodulac'+'@gmail.com').run();
 const testPage=(id,title,status,blocks)=>({id,slug:id,title,status,placement:'menu',blocks});
 const state={title:'Poullic Action',tagline:'',homeId:'accueil',pages:[
  testPage('accueil','Accueil','published',[{id:'p',type:'text',text:'CONTENU PUBLIC TEST'}]),
  testPage('reserve','Réservé','private',[{id:'r',type:'text',text:'CONTENU MEMBRE TEST'},{id:'media-block',type:'document',text:'Pièce test',mediaId:'private-media'}]),
  testPage('brouillon','Brouillon','draft',[{id:'d',type:'text',text:'CONTENU BROUILLON TEST'}])
 ]};
 const fixture='document réservé de test';
 await db.prepare("INSERT INTO documents(id,object_key,title,status,visibility,size_bytes,mime_type) VALUES ('private-media','private-object','Pièce test','draft','private',?,'application/pdf')")
  .bind(new TextEncoder().encode(fixture).length).run();
 await (await mf.getR2Bucket('MEDIA')).put('private-object',fixture);
 await db.prepare('INSERT INTO editorial_state VALUES (1,1,?)').bind(JSON.stringify(state)).run();
 browser=await chromium.launch({executablePath:await chromiumBin.executablePath(),args:chromiumBin.args.filter(a=>a!=='--disable-web-security'),headless:true});
 const ad=await browser.newContext({permissions:['clipboard-read','clipboard-write']});const page=await ad.newPage();
 page.setDefaultTimeout(7500);
 await page.goto(base+'/admin.html');
 await page.getByLabel('Code de connexion administrateur').fill('only-in-test-code');
 await page.getByRole('button',{name:'Se connecter',exact:true}).click();
 await page.locator('#workspace').waitFor({state:'visible'});
 await page.getByRole('button',{name:/Membres$/}).click();
 for(const [label,dims] of [['ordinateur',{width:1280,height:800}],['mobile',{width:390,height:844}]]){
  const email=label+'@example.invalid',pw='Mot de passe de recette 2026';
  if(label==='mobile')await page.getByRole('button',{name:'Nouveau membre'}).click();
  await page.getByLabel('Adresse e-mail',{exact:true}).fill(email);
  await page.getByRole('button',{name:'Ajouter',exact:true}).click();
  await page.getByRole('button',{name:'Générer le lien d’activation',exact:true}).click();
  await page.getByRole('button',{name:'Copier le lien',exact:true}).click();
  await page.getByText('Lien copié.',{exact:true}).waitFor();
  const link=await page.evaluate(()=>navigator.clipboard.readText());assert.match(link,/^http:\/\/127\.0\.0\.1:[0-9]+\/#activate=[a-f0-9]{64}$/);
  if(label==='ordinateur'){
   const concurrent=await Promise.all([0,1].map(()=>fetch(base+'/api/member/activate',{method:'POST',headers:{Origin:base,'Content-Type':'application/json'},body:JSON.stringify({token:new URL(link).hash.slice(10),password:pw})})));
   assert.deepEqual(concurrent.map(r=>r.status).sort(),[200,400]);
   const id=(await db.prepare("SELECT id FROM users WHERE email=?").bind(email).first()).id;
   // This is a local synthetic account; reset it to test the full UI from a fresh invitation below.
   await db.prepare('DELETE FROM member_credentials WHERE user_id=?').bind(id).run();
   await page.getByRole('button',{name:/Renouveler le lien d’activation|Générer le lien d’activation/}).click();
   await page.getByRole('button',{name:'Copier le lien',exact:true}).click();
   await page.getByText('Lien copié.',{exact:true}).waitFor();
  }
  const realLink=await page.evaluate(()=>navigator.clipboard.readText());
  const visitor=await browser.newContext({viewport:dims});const v=await visitor.newPage();v.setDefaultTimeout(7500);
  await v.goto(base+'/?page=reserve');
  assert.equal((await v.request.get(base+'/media/private-media')).status(),404);
  await v.getByRole('link',{name:'Se connecter pour consulter cette page'}).click();
  await v.getByRole('heading',{name:'Connexion membre',exact:true}).waitFor();
  await v.goto(realLink);
  await v.getByRole('heading',{name:'Activer mon compte',exact:true}).waitFor();
  assert.equal(new URL(v.url()).hash,'');
  await v.getByLabel('Nouveau mot de passe',{exact:true}).fill(pw);
  await v.getByLabel('Confirmer le mot de passe',{exact:true}).fill(pw);
  await v.getByRole('button',{name:'Activer mon compte',exact:true}).click();
  await v.getByText(/Compte activé\. Connecte-toi/).waitFor();
  await v.getByLabel('Adresse e-mail',{exact:true}).fill(email);
  await v.getByLabel('Mot de passe',{exact:true}).fill(pw);
  await v.getByRole('button',{name:'Se connecter',exact:true}).click();
  await v.getByRole('button',{name:'Se déconnecter',exact:true}).waitFor();
  await v.goto(base+'/?page=reserve');
  await v.getByText('CONTENU MEMBRE TEST',{exact:true}).waitFor();
  const document=await v.request.get(base+'/media/private-media');
  assert.equal(document.status(),200);assert.equal(await document.text(),fixture);
  await v.getByRole('button',{name:'Se déconnecter',exact:true}).click();
  await v.getByRole('link',{name:'Se connecter pour consulter cette page'}).waitFor();
  assert.equal(await v.getByText('CONTENU MEMBRE TEST',{exact:true}).count(),0);
  assert.equal((await v.request.get(base+'/media/private-media')).status(),404);
  await v.goto(base+'/');
  await v.getByText('CONTENU PUBLIC TEST',{exact:true}).waitFor();
  console.log('Parcours Chromium + Worker/D1 local : '+label+' OK');
  await visitor.close();
 }
}finally{await browser?.close();await mf.dispose()}
