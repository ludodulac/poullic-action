export const MAX_FILE=209715200;
export const MAX_STORAGE=2000000000;
export const PART_SIZE=8388608;
export const categories=['pollution','management','science','administrative','legal','orders','maps','letters','minutes','press','other-cities','other'];
export function validateReservation(input){
 if(!input||!Number.isSafeInteger(input.size)||input.size<1||input.size>MAX_FILE)throw Error('Invalid size');
 if(typeof input.title!=='string'||!input.title.trim()||input.title.length>250)throw Error('Invalid title');
 if(!categories.includes(input.category))throw Error('Invalid category');
 return {title:input.title.trim(),size:input.size,category:input.category};
}
export function expectedPartSize(size,part){
 if(!Number.isSafeInteger(size)||size<1||size>MAX_FILE||!Number.isInteger(part)||part<1||part>Math.ceil(size/PART_SIZE))throw Error('Invalid part');
 return Math.min(PART_SIZE,size-(part-1)*PART_SIZE);
}
export async function reserveUpload(db,user,input){
 if(user?.role!=='admin')throw Error('Forbidden');
 const data=validateReservation(input),id=crypto.randomUUID(),key='documents/'+id;
 await db.prepare('INSERT INTO uploads(id,owner_id,object_key,size_bytes,expires_at) VALUES (?,?,?,?,?)').bind(id,user.id,key,data.size,Date.now()+3600000).run();
 return {id,key,partSize:PART_SIZE,parts:Math.ceil(data.size/PART_SIZE)};
}
export async function storageUsage(db){
 const row=await db.prepare('SELECT (SELECT COALESCE(SUM(size_bytes),0) FROM documents) AS stored,(SELECT COALESCE(SUM(size_bytes),0) FROM uploads) AS reserved').first();
 const used=row.stored+row.reserved,ratio=used/MAX_STORAGE;
 return {...row,limit:MAX_STORAGE,remaining:Math.max(0,MAX_STORAGE-used),alert:ratio>=.95?95:ratio>=.85?85:ratio>=.7?70:0};
}
