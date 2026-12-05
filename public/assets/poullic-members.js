(()=>{
'use strict';
const el=(tag,text)=>{const n=document.createElement(tag);if(text)n.textContent=text;return n};
const button=text=>{const b=el('button',text);b.type='button';return b};
const stateLabels={not_invited:'Lien à générer',invited:'En attente d’activation',active:'Compte activé',revoked:'Accès suspendu'};
async function api(path,method='GET',data){
 const response=await fetch('/api/admin/members'+path,{method,credentials:'same-origin',cache:'no-store',
  ...(data?{headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{})});
 const result=await response.json();
 if(!response.ok)throw Error(result.error||'Opération impossible.');
 return result;
}
const nav=document.querySelector('#ej-original-shell nav');
if(!nav)return;
const open=button('♙ Membres');open.className='navbtn';nav.append(open);
const dialog=el('dialog');dialog.className='poullic-account-dialog poullic-members-dialog';dialog.setAttribute('aria-labelledby','poullic-members-title');
const close=button('Fermer');close.onclick=()=>dialog.close();
const title=el('h2','Membres');title.id='poullic-members-title';
const status=el('p');status.setAttribute('role','status');
const search=el('input');search.type='search';search.placeholder='Rechercher un membre';search.setAttribute('aria-label','Rechercher un membre');
const form=el('form'),fields={};
for(const [key,label,type,auto] of [['first_name','Prénom (facultatif)','text','given-name'],['last_name','Nom (facultatif)','text','family-name'],['email','Adresse e-mail','email','email']]){
 const wrap=el('label',label),input=el('input');
 input.type=type;input.required=type==='email';input.autocomplete=auto;input.maxLength=type==='email'?254:100;
 fields[key]=input;wrap.append(input);form.append(wrap);
}
const active=el('input');active.type='checkbox';active.defaultChecked=true;
const activeLabel=el('label','Autoriser l’accès après activation ');activeLabel.append(active);
const save=el('button','Ajouter le membre');save.type='submit';
const reset=button('Nouveau membre'),invite=button('Générer le lien d’activation');
const list=el('ul'),sharing=el('section');sharing.hidden=true;
const actions=el('div');actions.className='poullic-account-actions';actions.append(save,reset,invite);
const heading=el('h3','Ajouter un membre'),count=el('h3','Membres (0)'),empty=el('p');
const left=el('div'),right=el('div'),layout=el('div'),header=el('div');
left.className='poullic-members-list';right.className='poullic-members-detail';layout.className='poullic-members-layout';header.className='poullic-members-header';
save.className='poullic-primary';invite.className='poullic-primary';
header.append(title,close);left.append(count,reset,search,empty,list);
form.append(activeLabel,actions);right.append(heading,form,sharing);layout.append(left,right);
dialog.append(header,status,layout);document.body.append(dialog);

let members=[],selected=null,dirty=false,busy=false,viewId=0;
function clearLink(){sharing.replaceChildren();sharing.hidden=true}
function controls(){
 const row=members.find(m=>m.id===selected);
 save.disabled=busy;reset.disabled=busy;invite.disabled=busy||dirty;
 invite.hidden=!(row?.active&&['not_invited','invited'].includes(row.access_status));
 invite.textContent=row?.access_status==='invited'?'Renouveler le lien d’activation':'Générer le lien d’activation';
}
function select(row){
 selected=row?.id||null;dirty=false;clearLink();form.reset();
 if(row){for(const key in fields)fields[key].value=row[key]||'';active.checked=!!row.active}
 heading.textContent=row?'Fiche du membre':'Ajouter un membre';save.textContent=row?'Enregistrer les modifications':'Ajouter le membre';controls();
}
function render(){
 list.replaceChildren();
 const q=search.value.trim().toLowerCase();
 const visible=members.filter(m=>[m.first_name,m.last_name,m.email].join(' ').toLowerCase().includes(q));
 count.textContent='Membres ('+members.length+')';empty.textContent=members.length===0?'Aucun membre enregistré.':'Aucun résultat pour cette recherche.';empty.hidden=visible.length>0;
 for(const row of visible){
  const item=el('li'),name=[row.first_name,row.last_name].filter(Boolean).join(' ');
  const pick=button('');pick.append(el('strong',name||row.email));if(name)pick.append(el('span',row.email));pick.append(el('small',stateLabels[row.access_status]||'Statut inconnu'));
  pick.setAttribute('aria-pressed',String(row.id===selected));
  pick.onclick=()=>{if(!busy){status.textContent='';select(row);render()}};
  item.append(pick);list.append(item);
 }
 controls();
}
async function load(view){const data=await api('');if(view!==viewId)return false;members=data.members;render();return true}
search.oninput=render;reset.onclick=()=>{status.textContent='';select(null);render();fields.email.focus()};
form.oninput=()=>{dirty=true;clearLink();controls()};
open.onclick=async()=>{
 const view=++viewId;members=[];busy=true;select(null);render();search.value='';status.textContent='Chargement des membres…';dialog.showModal();
 try{if(await load(view))status.textContent=''}catch(e){if(view===viewId)status.textContent=e.message}
 finally{if(view===viewId){busy=false;controls()}}
};
dialog.addEventListener('close',()=>{if(!dialog.open){viewId++;clearLink();busy=false}});
form.onsubmit=async e=>{
 e.preventDefault();if(busy)return;
 const view=viewId, id=selected;busy=true;controls();
 try{
  const data=Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,v.value]));data.active=active.checked;
  const result=await api(id?'/'+encodeURIComponent(id):'',id?'PUT':'POST',data);
  if(view!==viewId||!dialog.open)return;
  search.value='';status.textContent=id?'Modifications enregistrées.':'Membre ajouté avec succès.';
  try{if(!await load(view)||!dialog.open)return;}catch{status.textContent='Enregistrement réussi, mais la liste n’a pas pu être actualisée. Fermez puis rouvrez Membres.';return;}
  const saved=members.find(m=>m.id===(id||result.id));
  if(!saved){status.textContent='Enregistrement réussi. Actualisez la liste en rouvrant Membres.';return;}
  select(saved);render();status.textContent=id?'Modifications enregistrées.':'Membre ajouté avec succès. Vous pouvez générer son lien d’activation.';
 }catch(error){if(view===viewId)status.textContent=error.message}
 finally{if(view===viewId){busy=false;controls()}}
};
invite.onclick=async()=>{
 if(!selected||busy||dirty)return;
 const view=viewId,id=selected;busy=true;clearLink();controls();
 try{
  const {link}=await api('/'+encodeURIComponent(id)+'/activation','POST');
  if(view!==viewId||!dialog.open)return;
  const url=new URL(link);
  if(url.origin!==location.origin||url.pathname!=='/'||!/^#activate=[a-f0-9]{64}$/.test(url.hash))throw Error('Lien indisponible.');
  const label=el('label','Lien personnel valable 24 h. Transmets-le uniquement à ce membre.');
  const field=el('input');field.type='text';field.readOnly=true;field.value=url.href;label.append(field);
  const copy=button('Copier le lien');
  copy.onclick=async()=>{
   try{await navigator.clipboard.writeText(field.value);if(view===viewId)status.textContent='Lien copié.'}
   catch{field.focus();field.select();status.textContent='Copie le lien sélectionné.'}
  };
  sharing.replaceChildren(label,copy);sharing.hidden=false;
  status.textContent='Lien généré. Un nouveau lien annule le précédent.';
  await load(view);
 }catch(e){if(view===viewId)status.textContent=e.message}
 finally{if(view===viewId){busy=false;controls()}}
};
})();
