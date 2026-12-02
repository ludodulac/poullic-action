/* Liaison limitée aux ressources Poullic Action : aucune référence à Célébrations.
 * L'éditeur visuel chargé ensuite est le vrai client source, pas un clone UI.
 */
(function(){
"use strict";
const API=location.origin;
const remote=true;
let version=0,selected="",queued=null,sending=false,halted=false,alertMode=false;
const meta={title:"Poullic Action",tagline:""};
const make=(tag,text,css)=>{const el=document.createElement(tag);if(css)el.className=css;if(text!==undefined)el.textContent=text;return el};
const notice=(message,error=false)=>{
 const area=document.getElementById("ej-storage-notice");if(!area)return;
 area.textContent=message;area.className=error?"notice error":"notice";area.hidden=!message;
};
const idFromURL=value=>{
 try{const u=new URL(String(value||""),location.href);if(u.origin!==API)return "";
 const m=/^\/media\/([0-9a-f-]{36})$/.exec(u.pathname);return m?.[1]||"";
 }catch{return ""}
};
const mediaSrc=b=>b.mediaId&&API?API+"/media/"+b.mediaId:String(b.url||"");
function toOriginalBlock(b){
 if(b.type==="section")return {
  ...b,kind:"section",columns:(b.columns||[[],[]]).map(items=>(items||[]).map(toOriginalBlock))
 };
 const kind=b.type==="document"?"button":b.type==="columns"?"text":b.type;
 const url=mediaSrc(b);
 return {...b,kind,
  src:["image","audio"].includes(b.type)?url:String(b.src||""),
  href:["button","document","video"].includes(b.type)?url:String(b.href||""),
  ...(b.type==="document"?{displayAsButton:true}:{}),
  ...(b.type==="columns"?{text:[b.left,b.right].filter(Boolean).join("\n")}: {})
 };
}
const normalizeSlug=(raw,fallback)=>{
 const s=String(raw||fallback||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase()
  .replace(/[^a-z0-9-]+/g,"-").replace(/^-+|-+$/g,"").slice(0,80);
 return s||"page";
};
function toOriginal(state){
 const pages=(state.pages||[]).map(p=>({
  id:p.id,name:p.title,group:"page",
  placement:p.placement||"menu",visibility:p.status||"draft",
  slug:p.slug,blocks:(p.blocks||[]).map(toOriginalBlock)
 }));
 return {pages,siteHomeId:state.homeId||pages[0]?.id||"accueil"};
}
function toSiteBlock(b){
 if(b.kind==="section"||b.type==="section")return {
  ...b,type:"section",id:String(b.id),layout:b.layout==="columns"?"columns":"single",
  presentation:b.presentation||"",style:b.style||{},
  columnAlignments:b.columnAlignments||["top","top"],
  columnButtonLayouts:b.columnButtonLayouts||["stack","stack"],
  hideOnSite:b.hideOnSite===true,
  columns:(b.columns||[[],[]]).map(col=>(col||[]).map(toSiteBlock))
 };
 const type=b.kind==="button"?"button":b.kind||b.type||"text";
 const url=String(["image","audio"].includes(type)?b.src||b.url||"":b.href||b.url||b.src||"");
 const mediaId=idFromURL(url)||String(b.mediaId||"");
 return {...b,id:String(b.id||crypto.randomUUID()),type,text:String(b.text||""),
  url,mediaId,align:b.align||"left",level:b.level||"h2",
  alt:b.alt||"",caption:b.caption||"",left:b.left||"",right:b.right||"",
  hideOnSite:b.hideOnSite===true,rich:b.rich||"",bold:b.bold===true,
  italic:b.italic===true,color:b.color||"",fontSize:b.fontSize||0,
  size:b.size||0,rich:String(b.rich||"").slice(0,18000),
  widthPct:b.widthPct||100,thickness:b.thickness||1,
  displayAsButton:b.displayAsButton===true,atTime:b.atTime||""};
}
function toSite(db){
 const pages=(db.pages||[]).filter(p=>p.group==="page").map(p=>({
  id:String(p.id),slug:normalizeSlug(p.slug,p.id),
  title:String(p.name||"Sans titre"),
  placement:["menu","footer","none"].includes(p.placement)?p.placement:"menu",
  status:["published","draft","hidden","private"].includes(p.visibility)?p.visibility:"draft",
  blocks:(p.blocks||[]).map(toSiteBlock)
 }));
 const used=new Set();
 for(const p of pages){let slug=p.slug,i=2;while(used.has(slug)){slug=(p.slug.slice(0,70)+"-"+i++).slice(0,80)}p.slug=slug;used.add(slug)}
 return {title:meta.title,tagline:meta.tagline,
  homeId:pages.some(p=>p.id===db.siteHomeId)?db.siteHomeId:pages[0]?.id||"",pages};
}
async function request(path,init={}){
 const binary=init.body&&(init.body instanceof Blob||init.body instanceof ArrayBuffer);
 const response=await fetch(path,{...init,credentials:'same-origin',cache:'no-store',headers:{Accept:'application/json',...(init.body&&!binary?{'Content-Type':'application/json'}:{}),...init.headers}});
 const payload=await response.json();
 if(!response.ok)throw Error(payload.error||'Erreur serveur '+response.status);
 return payload;
}
async function prepare(key,seed){
 if(!remote)return;
 const data=await request("/api/admin/state");
 version=Number(data.version||0);
 const st=data.state||seed;
 meta.title=String(st.title||meta.title);meta.tagline=String(st.tagline||meta.tagline);
 const converted=toOriginal(st);
 sessionStorage.setItem(key,JSON.stringify(converted));
}
async function flush(){
 if(sending||halted||!remote)return;
 sending=true;
 try{
  while(queued){
   const snapshot=queued;queued=null;
   const state=toSite(snapshot);
   const data=await request("/api/admin/state",{method:"PUT",body:JSON.stringify({state,version})});
   version=Number(data.version);
   notice("✓ Pages enregistrées dans Cloudflare Poullic Action.");
  }
 }catch(error){
  halted=true;notice("❌ Enregistrement en ligne interrompu : "+error.message+
   ". Votre travail local est conservé. Rechargez pour résoudre le conflit.",true);
 }finally{sending=false}
}
let timer=null;
function queueSave(snapshot){
 if(!remote||halted||!snapshot)return;
 queued=snapshot;
 clearTimeout(timer);timer=setTimeout(flush,250);
}
async function detailedMedia(){
 const {documents}=await request('/api/library/documents');
 return documents.map(d=>({id:d.id,name:d.title,type:d.mime_type,size:d.size_bytes,visibility:d.visibility,status:d.status,uses:d.uses||[],url:API+'/media/'+d.id}));
}
async function listMedia(){
 return (await detailedMedia()).map(m=>({...m,type:m.type.startsWith('image/')?'image':m.type.startsWith('audio/')?'audio':m.type.startsWith('video/')?'video':m.type==='application/pdf'?'pdf':'file',src:API+'/media/'+m.id+'?open=1'}));
}
async function importFiles(files){
 for(const file of files){
 const title=file.name,category='other';
 const {id}=await request('/api/library/uploads',{method:'POST',body:JSON.stringify({title,category,size:file.size})});
 const base='/api/library/uploads/'+id;
 try{
 await request(base+'/start',{method:'POST'});
 const parts=[];
 for(let offset=0;offset<file.size;offset+=8388608){
 const part=await request(base+'/part/'+(parts.length+1),{method:'POST',body:file.slice(offset,offset+8388608),headers:{'Content-Type':'application/octet-stream'}});
 parts.push(part);
 notice('Import : '+Math.round(Math.min(offset+8388608,file.size)/file.size*100)+' %');
 }
 await request(base+'/finish',{method:'POST',body:JSON.stringify({title,category,parts})});
 }catch(e){await request(base+'/abort',{method:'POST'}).catch(()=>{});throw e}
 }
}
function mount(){
 document.getElementById("ej-original-shell").hidden=false;
 const head=document.getElementById("ej-auth-screen");head.hidden=true;head.replaceChildren();
 // La déconnexion enlève également le droit de consulter les pages privées.
 if(remote){
  const nav=document.querySelector("#ej-original-shell .rail nav");
  if(nav&&!nav.querySelector("[data-ej-logout]")){
   const logout=make("button","↪ Se déconnecter","navbtn");logout.type="button";logout.dataset.ejLogout="1";
   logout.onclick=async()=>{await request('/api/logout',{method:'POST'});sessionStorage.clear();location.reload()};
   nav.append(logout);
  }
 }
 if(!remote)notice("⚠ Mode d'essai local : ce navigateur ne publie pas sur le site. Activez le NOUVEAU Cloudflare Poullic Action.");
 const src=document.createElement("script");src.src="assets/celebrations-editor-verbatim.js?v=ej-privees-20261114";
 src.onerror=()=>notice("Impossible de charger la copie de l'éditeur Célébrations.",true);
 document.body.append(src);
}
async function boot(){
 window.__PREPARATION_SEED__=null;window.__EJ_PAGES_ONLY__=true;
 if(!remote){mount();return}
 const login=document.getElementById("ej-auth-screen");
 const launch=async()=>{
  try{await request("/api/admin/state");login.hidden=true;mount();return true}
  catch(error){notice(error.message,true);login.hidden=false;return false}
 };
 if(await launch())return;
 login.hidden=false;login.className="ej-login";
 const form=document.createElement("form");form.className="panel";form.style.maxWidth="440px";
 form.append(make("h1","Administration — Poullic Action"));
 form.append(make("p","Gestion des pages et des documents."));
 const input=document.createElement("input");input.type="password";input.required=true;
 input.autocomplete="current-password";input.setAttribute("aria-label","Code de connexion administrateur");
 input.placeholder="Code de connexion administrateur";input.id="ej-admin-password";
 const inputWrap=make("div",undefined,"ej-password-wrap");
 const eye=make("button","👁","ej-password-eye");
 eye.type="button";eye.setAttribute("aria-label","Afficher le mot de passe");
 eye.setAttribute("aria-pressed","false");eye.title="Afficher le mot de passe";
 eye.setAttribute("aria-controls",input.id);
 eye.addEventListener("click",()=>{
  const show=input.type==="password";
  input.type=show?"text":"password";
  eye.textContent=show?"🙈":"👁";
  eye.setAttribute("aria-label",show?"Masquer le mot de passe":"Afficher le mot de passe");
  eye.setAttribute("aria-pressed",String(show));
  eye.title=show?"Masquer le mot de passe":"Afficher le mot de passe";
 });
 inputWrap.append(input,eye);
 const button=make("button","Se connecter","btn primary");button.type="submit";
 const status=make("p","","status");status.setAttribute("role","status");
 form.append(inputWrap,button,status);login.append(form);
 form.addEventListener("submit",async e=>{
  e.preventDefault();button.disabled=true;
  try{await request('/api/login',{method:'POST',body:JSON.stringify({token:input.value})});halted=false;await launch();
  }catch(error){status.textContent="❌ "+error.message}
  finally{button.disabled=false;input.value=""}
 });
}
async function deleteMedia(id){return request('/api/library/documents/'+encodeURIComponent(id),{method:'DELETE'})}
async function setLudodio(){throw Error('Fonction non disponible')}
window.EJBridge={remote,meta,prepare,queueSave,listMedia,importFiles,detailedMedia,deleteMedia,setLudodio};
boot().catch(error=>notice("Impossible de démarrer l'administration : "+error.message,true));
})();
