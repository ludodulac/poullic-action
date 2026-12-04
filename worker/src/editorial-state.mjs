export function mediaReferences(state,id,publishedOnly=false){
 const pattern='/media/'+id;
 function has(b){return b&&(!publishedOnly||b.hideOnSite!==true)&&((b.mediaId===id)||['url','src','href'].some(k=>typeof b[k]==='string'&&b[k].split('?')[0].endsWith(pattern))||(Array.isArray(b.columns)&&b.columns.some(c=>Array.isArray(c)&&c.some(has))));}
 return state.pages.filter(p=>(!publishedOnly||p.status==='published')&&p.blocks.some(has)).map(({id,title,slug,status})=>({id,title,slug,status}));
}
function projectBlock(b){
 if(!b||typeof b!=='object'||b.hideOnSite===true)return null;
 const out={...b};
 if(Array.isArray(b.columns))out.columns=b.columns.map(c=>Array.isArray(c)?c.map(projectBlock).filter(Boolean):[]);
 return out;
}
export function publicState(state,user=null){
 const memberAccess=user?.active===1&&['member','admin'].includes(user.role);
 const pages=state.pages.filter(p=>p.status==='published'||p.status==='private').map(p=>p.status==='private'&&!memberAccess?{id:p.id,slug:p.slug,title:p.title,placement:p.placement,status:'private',locked:true,blocks:[]}:{...p,blocks:p.blocks.map(projectBlock).filter(Boolean)});
 return {title:state.title,tagline:state.tagline,homeId:pages.some(p=>p.id===state.homeId)?state.homeId:pages[0]?.id||'',pages};
}
export function validateState(s){
 if(!s||typeof s!=='object'||!Array.isArray(s.pages)||s.pages.length>150||typeof s.title!=='string'||s.title.length>150||typeof s.tagline!=='string'||s.tagline.length>500)throw Error('Invalid state');
 const ids=new Set(),slugs=new Set();
 for(const p of s.pages){
 if(typeof p.id!=='string'||!p.id||p.id.length>100||ids.has(p.id)||typeof p.slug!=='string'||!/^[a-z0-9-]{1,80}$/.test(p.slug)||slugs.has(p.slug)||typeof p.title!=='string'||!p.title.trim()||p.title.length>250||!['draft','hidden','published','private'].includes(p.status)||!['menu','footer','none'].includes(p.placement)||!Array.isArray(p.blocks))throw Error('Invalid page');
 ids.add(p.id);slugs.add(p.slug);
 }
 let count=0;
 function check(b,depth=0){
 if(!b||typeof b!=='object'||Array.isArray(b)||depth>8||++count>10000||typeof b.type!=='string')throw Error('Invalid block');
 for(const k of ['url','src','href'])if(b[k]&&(!/^(https?:\/\/|\/[^/]|#|mailto:|tel:)/i.test(b[k])))throw Error('Invalid URL');
 if(b.columns!==undefined){if(!Array.isArray(b.columns)||b.columns.length>6)throw Error('Invalid columns');for(const c of b.columns){if(!Array.isArray(c))throw Error('Invalid column');for(const child of c)check(child,depth+1)}}
 }
 for(const p of s.pages)for(const b of p.blocks)check(b);
 if(s.homeId&&!ids.has(s.homeId))throw Error('Invalid home');
 return {title:s.title,tagline:s.tagline,homeId:s.homeId||'',pages:s.pages};
}
export async function editorialRoute(request,env,user,body,json){
 const p=new URL(request.url).pathname,m=request.method;
 if(!['/api/site/state','/api/admin/state'].includes(p))return null;
 const admin=p==='/api/admin/state';
 if(admin&&user?.role!=='admin')return json({error:'Forbidden'},403);
 const row=await env.DB.prepare('SELECT version,state_json FROM editorial_state WHERE id=1').first();
 if(!row)return json({error:'State unavailable'},503);
 if(m==='GET')return json(admin?{version:row.version,state:JSON.parse(row.state_json)}:{state:publicState(JSON.parse(row.state_json),user)});
 if(!admin||m!=='PUT')return json({error:'Method not allowed'},405);
 const input=await body(request,1000000);
 if(!Number.isInteger(input.version))return json({error:'Invalid version'},400);
 const state=validateState(input.state);
 const r=await env.DB.prepare('UPDATE editorial_state SET state_json=?,version=version+1 WHERE id=1 AND version=?').bind(JSON.stringify(state),input.version).run();
 return r.meta.changes===1?json({version:input.version+1}):json({error:'Conflict'},409);
}
