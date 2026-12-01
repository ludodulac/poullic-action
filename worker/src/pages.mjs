export function validatePage(input){
 if(!input||typeof input.title!=='string'||!input.title.trim()||input.title.length>200||!Array.isArray(input.sections)||input.sections.length>30)throw Error('Invalid page');
 return {title:input.title.trim(),sections:input.sections.map(s=>{
 if(!Array.isArray(s.columns)||s.columns.length<1||s.columns.length>3)throw Error('Invalid columns');
 return {visible:s.visible!==false,columns:s.columns.map(c=>{
 if(!Array.isArray(c.blocks)||c.blocks.length>30)throw Error('Invalid blocks');
 return {blocks:c.blocks.map(b=>{
 if(!['heading','text','document'].includes(b.type)||typeof b.text!=='string'||b.text.length>10000)throw Error('Invalid block');
 if(b.type==='document'&&!/^[a-zA-Z0-9_-]{1,100}$/.test(b.documentId||''))throw Error('Invalid document');
 return {type:b.type,text:b.text,visible:b.visible!==false,...(b.type==='document'?{documentId:b.documentId}:{})};
 })};
 })};
 })};
}
export function publicPage(page){return {title:page.title,sections:page.sections.filter(s=>s.visible).map(s=>({columns:s.columns.map(c=>({blocks:c.blocks.filter(b=>b.visible)}))}))}}
