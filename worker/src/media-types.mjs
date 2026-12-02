export function detectMedia(bytes){
 const a=new Uint8Array(bytes),s=(i,n)=>String.fromCharCode(...a.slice(i,i+n));
 if(s(0,5)==='%PDF-')return 'application/pdf';
 if(a[0]===255&&a[1]===216&&a[2]===255)return 'image/jpeg';
 if(a[0]===137&&s(1,3)==='PNG'&&a[4]===13&&a[5]===10&&a[6]===26&&a[7]===10)return 'image/png';
 if(['GIF87a','GIF89a'].includes(s(0,6)))return 'image/gif';
 if(s(0,4)==='RIFF'&&s(8,4)==='WEBP')return 'image/webp';
 if(s(0,4)==='RIFF'&&s(8,4)==='WAVE')return 'audio/wav';
 if(s(0,3)==='ID3'||(a[0]===255&&(a[1]&224)===224))return 'audio/mpeg';
 if(s(4,4)==='ftyp')return 'video/mp4';
 if(a[0]===26&&a[1]===69&&a[2]===223&&a[3]===163)return 'video/webm';
 return 'application/octet-stream';
}
export const inlineTypes=new Set(['application/pdf','image/jpeg','image/png','image/gif','image/webp','audio/wav','audio/mpeg','video/mp4','video/webm']);
