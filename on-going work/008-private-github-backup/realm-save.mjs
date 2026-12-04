export const MAX_SAVE=4*1024*1024;
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
export function validSave(v){
 if(!object(v)||v.format!=='new-age-nights-solo'||v.version!==1)return false;
 const s=v.realm,p=s?.players?.[2];
 return object(s)&&s.v===1&&Number.isInteger(s.seed)&&s.seed>=0&&s.seed<=0xffffffff&&Number.isFinite(s.time)&&s.time>=0&&
  object(p)&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&object(p.pack)&&object(p.stats)&&object(p.vision)&&
  ['buildings','claims','nodes','roads','drops','people','foes','markets','known','formations','earth','waters'].every(k=>object(s[k]))&&
  ['shots','fx','log'].every(k=>Array.isArray(s[k]));
}
export function parseSave(text){
 try{
  if(new TextEncoder().encode(text).length>MAX_SAVE)return null;
  const value=JSON.parse(text,(k,v)=>['__proto__','prototype','constructor'].includes(k)?undefined:v);
  return validSave(value)?value:null;
 }catch{return null;}
}
