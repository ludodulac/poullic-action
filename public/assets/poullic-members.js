(()=>{'use strict';
const el=(tag,text)=>{const n=document.createElement(tag);if(text)n.textContent=text;return n};
async function api(path,method='GET',data){const r=await fetch('/api/admin/members'+path,{method,credentials:'same-origin',headers:{'Content-Type':'application/json'},body:data?JSON.stringify(data):undefined});const j=await r.json();if(!r.ok)throw Error(j.error||'Erreur');return j}
function setup(){const nav=document.querySelector('#ej-original-shell nav');if(!nav)return;
const button=el('button','♙ Membres');button.className='navbtn';button.type='button';nav.append(button);
const dialog=el('dialog');dialog.style.cssText='width:min(720px,92vw);max-height:85vh;overflow:auto;padding:20px;border:1px solid #aaa;border-radius:12px';document.body.append(dialog);
const close=el('button','Fermer');close.onclick=()=>dialog.close();const title=el('h2','Membres');const status=el('p');status.setAttribute('role','status');
const search=el('input');search.placeholder='Rechercher un membre';search.setAttribute('aria-label','Rechercher un membre');
const form=el('form');let selected=null;const fields={};for(const [key,label,type] of [['first_name','Prénom','text'],['last_name','Nom','text'],['email','Adresse mail','email']]){const l=el('label',label+' '),i=el('input');i.type=type;i.required=true;fields[key]=i;l.append(i);form.append(l,el('div'))}
const active=el('input');active.type='checkbox';active.checked=true;const al=el('label','Accès actif ');al.append(active);const save=el('button','Ajouter');save.type='submit';const reset=el('button','Nouveau membre');reset.type='button';form.append(al,save,reset);const list=el('div');dialog.append(close,title,status,search,list,form);
let members=[];function clear(){selected=null;form.reset();active.checked=true;save.textContent='Ajouter'}
function render(){list.replaceChildren();const q=search.value.toLowerCase();for(const m of members.filter(m=>[m.first_name,m.last_name,m.email].join(' ').toLowerCase().includes(q))){const row=el('p');const b=el('button',m.first_name+' '+m.last_name+' — '+m.email+' ('+(m.active?'Actif':'Inactif')+')');b.type='button';b.onclick=()=>{selected=m.id;for(const k in fields)fields[k].value=m[k];active.checked=!!m.active;save.textContent='Enregistrer'};row.append(b);list.append(row)}}
async function load(){members=(await api('')).members;render()}search.oninput=render;reset.onclick=clear;button.onclick=async()=>{dialog.showModal();try{await load()}catch(e){status.textContent=e.message}};
form.onsubmit=async e=>{e.preventDefault();save.disabled=true;try{const data=Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,v.value]));data.active=active.checked;await api(selected?'/'+encodeURIComponent(selected):'',selected?'PUT':'POST',data);status.textContent='Membre enregistré';clear();await load()}catch(e){status.textContent=e.message}finally{save.disabled=false}};
}if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',setup);else setup();
})();