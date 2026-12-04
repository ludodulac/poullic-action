(()=>{
'use strict';
const trigger=document.getElementById('poullic-account-button');
const dialog=document.getElementById('poullic-account-dialog');
const login=document.getElementById('poullic-login-form');
const activation=document.getElementById('poullic-activation-form');
const title=document.getElementById('poullic-account-title');
const status=document.getElementById('poullic-account-status');
const url=new URL(location.href);
const openLogin=url.hash==='#poullic-login';
const fragment=new URLSearchParams(url.hash.slice(1));
let token=fragment.get('activate'),invalidLink=false;
if(openLogin||fragment.has('activate')){
 url.hash='';history.replaceState(null,'',url.pathname+url.search);
 if(!openLogin&&!/^[a-f0-9]{64}$/.test(token||'')){token=null;invalidLink=true}
}

let connected=false,busy=false;
async function api(path,data){
 const response=await fetch(path,{method:'POST',credentials:'same-origin',cache:'no-store',
  ...(data?{headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{})});
 if(!response.ok){const result=await response.json().catch(()=>({}));throw Error(result.error||'Opération impossible.')}
}
function openForm(message=''){
 title.textContent=token?'Activer mon compte':'Connexion membre';
 activation.hidden=!token;login.hidden=!!token;
 status.textContent=message;
 if(!dialog.open)dialog.showModal();
 (token?activation.elements.password:login.elements.email).focus();
}
function updateTrigger(){
 trigger.textContent=connected?'Se déconnecter':'Connexion membre';
 trigger.hidden=false;
}
void fetch('/api/session',{credentials:'same-origin',cache:'no-store'})
 .then(response=>{connected=response.ok}).catch(()=>{}).finally(updateTrigger);
dialog.querySelector('[data-close]').onclick=()=>{if(!busy)dialog.close()};
dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault()});
dialog.addEventListener('close',()=>{login.reset();activation.reset();status.textContent=''});
document.addEventListener('click',e=>{
 const link=e.target.closest('a[href]');
 if(!link||link.origin!==location.origin||link.hash!=='#poullic-login')return;
 e.preventDefault();openForm();
});
trigger.onclick=async()=>{
 if(!connected){openForm();return}
 if(busy)return;
 busy=true;trigger.disabled=true;
 try{await api('/api/logout');location.reload()}
 catch(e){trigger.insertAdjacentElement('afterend',statusOutside(e.message));busy=false;trigger.disabled=false}
};
function statusOutside(message){
 document.getElementById('poullic-logout-error')?.remove();
 const p=document.createElement('span');p.id='poullic-logout-error';p.setAttribute('role','alert');p.textContent=message;return p;
}
async function submit(form,work){
 if(busy)return;
 const button=form.querySelector('button[type=submit]');
 busy=true;button.disabled=true;status.textContent='';
 try{await work()}
 catch(e){status.textContent=e.message}
 finally{busy=false;button.disabled=false}
}
activation.onsubmit=event=>{
 event.preventDefault();
 if(!token||busy)return;
 const password=activation.elements.password.value;
 if(password!==activation.elements.confirmation.value){status.textContent='Les mots de passe ne correspondent pas.';return}
 activation.reset();
 void submit(activation,async()=>{
  await api('/api/member/activate',{token,password});token=null;
  openForm('Compte activé. Connecte-toi avec ton adresse e-mail et ton nouveau mot de passe.');
 });
};
login.onsubmit=event=>{
 event.preventDefault();
 if(busy)return;
 const email=login.elements.email.value,password=login.elements.password.value;
 login.elements.password.value='';
 void submit(login,async()=>{await api('/api/member/login',{email,password});location.reload()});
};
// Recheck authorization when restoring a page from the back/forward cache.
addEventListener('pagehide',e=>{if(e.persisted)document.body.style.visibility='hidden'});
addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
if(token||invalidLink||openLogin)openForm(invalidLink?'Lien invalide. Demande un nouveau lien à l’administration.':'');
})();
