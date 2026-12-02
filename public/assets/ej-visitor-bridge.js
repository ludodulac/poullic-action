(function(){
"use strict";
const API=location.origin,remote=true;
function toOriginalBlock(b){
 if(b.type==="section")return {...b,kind:"section",columns:(b.columns||[[],[]]).map(items=>items.map(toOriginalBlock))};
 const type=b.type==="document"?"button":b.type==="columns"?"text":b.type;
 let url=String(b.url||"");
 if(b.mediaId&&remote)url=API+"/media/"+encodeURIComponent(b.mediaId);
 return {...b,kind:type,
  src:["image","audio"].includes(b.type)?url:undefined,
  href:["document","video","button"].includes(b.type)?url:undefined,
  ...(b.type==="document"?{displayAsButton:true}:{}),
  ...(b.type==="columns"?{text:[b.left,b.right].filter(Boolean).join("\n")}:{}),
  size:b.size||b.fontSize||0
 };
}
document.addEventListener('click',e=>{const a=e.target.closest('a[href="#poullic-login"]');if(a){e.preventDefault();login();}});
function login(){
 const host=document.getElementById('stage-main');host.replaceChildren();
 const form=document.createElement('form'),title=document.createElement('h2'),input=document.createElement('input'),button=document.createElement('button'),status=document.createElement('p');
 title.textContent='Accès à Poullic Action';input.type='password';input.required=true;input.placeholder='Code visiteur';input.setAttribute('aria-label','Code visiteur');button.textContent='Entrer';status.setAttribute('role','status');
 form.append(title,input,button,status);host.append(form);
 form.onsubmit=async e=>{e.preventDefault();button.disabled=true;try{const r=await fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:input.value})});if(r.ok){location.reload();return}const data=await r.json();status.textContent=data.error||'Code incorrect';}catch{status.textContent='Connexion indisponible';}finally{button.disabled=false;input.value='';}};
}
async function init(){try{
 const r=await fetch('/api/site/state',{cache:'no-store'});if(r.status===401){login();return}if(!r.ok)throw Error('Pages indisponibles');const {state:data}=await r.json();const pages=data.pages;
  const list=pages.map(p=>({
   id:p.slug||p.id,name:(p.status==='private'?'🔒 ':'')+p.title,group:"page",placement:p.placement||"menu",
   visibility:"published",blocks:p.locked?[{id:'locked-'+p.id,kind:'button',type:'button',text:'Se connecter pour consulter cette page',href:'#poullic-login',displayAsButton:true}]:(p.blocks||[]).map(toOriginalBlock)
  }));
  const homePage=pages.find(p=>p.id===data.homeId),homeId=homePage?.slug||list[0]?.id||"accueil";
  window.__TRIAL_SITE_SEED__={celebrationId:"poullic-action",pages:list,
   celebrations:[],files:[],media:[],library:[],palettes:[]};
  window.__PUBLIC_SITE_SNAPSHOT__={shared:{pages:list,homeId},plans:[]};
  window.__PUBLIC_PAGE_IDS__=list.map(p=>p.id);
  window.__PUBLIC_LANGUAGE__={selectedLanguageId:"fr",options:[]};
  window.__PUBLIC_CELEBRATION_VISIBILITY__={};
  window.__EJ_WORKER_MEDIA_BASE__=API;
  const title=document.getElementById("site-title");
  if(title)title.textContent=data.title||"Poullic Action";
  const script=document.createElement("script");script.src="assets/celebrations-public-verbatim.js";
  script.onerror=()=>{document.getElementById("stage-main").textContent="Impossible de charger le site."};
  document.body.append(script);
 }catch(error){
  document.getElementById("stage-main").textContent="Impossible de charger les pages : "+error.message;
 }
}
init();
})();
