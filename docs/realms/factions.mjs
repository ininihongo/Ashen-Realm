// Identity is presentation only: stable faction keys still own diplomacy,
// property and military allegiance. CSS colours come only from hex or HSL.
const keyFor=i=>'hero:'+i;
const iconHex=/^#[\da-f]{6}$/i;
const noControls=/[\p{Cc}\p{Cf}]/gu;
export function cleanFactionName(input){
 if(typeof input!=='string')return '';
 const out=input.normalize('NFKC').replace(noControls,'').replace(/\s+/gu,' ').trim();
 return Array.from(out).length<=36?out:'';
}
export function cleanFactionColor(input){
 return typeof input==='string'&&iconHex.test(input)?input.toLowerCase():null;
}
function signature(token){
 let x=2166136261;for(const c of token){x^=c.codePointAt(0);x=Math.imul(x,16777619);}
 x=Math.imul(x^(x>>>16),2246822507);return (x^(x>>>13))>>>0;
}
function toHex(h,s,l){
 const k=n=>(n+h/30)%12,a=s*Math.min(l,1-l);
 const f=n=>Math.round(255*(l-a*Math.max(-1,Math.min(k(n)-3,9-k(n),1))));
 return '#'+[f(0),f(8),f(4)].map(x=>x.toString(16).padStart(2,'0')).join('');
}
function automaticColor(id,step=0){
 const n=signature(id);
 return toHex((n%360+137.508*step)%360,.53+((n>>>15)%9)*.025,.48+((n>>>24)%8)*.027);
}
export const playerFactionKey=keyFor;
export function playerFactionStyle(s,role){
 const id=keyFor(role),f=s.factionStyles&&Object.hasOwn(s.factionStyles,id)?s.factionStyles[id]:null;
 return f&&cleanFactionColor(f.color)&&cleanFactionName(f.name)?f:null;
}
export function validateFactionChoice(s,role,name,color){
 const fixed=playerFactionStyle(s,role);
 if(fixed)return {ok:true,faction:null};
 if(name==null&&color==null)return {ok:true,faction:null};
 const choice={name:cleanFactionName(name),color:cleanFactionColor(color)};
 if(!choice.name||!choice.color)return {ok:false,error:'Choose a faction name (up to 36 characters) and a valid banner color.'};
 for(const site of Object.values(s.construction??{})){
  if(site.role===role||site.type!=='flag'||!site.heraldry)continue;
  if(cleanFactionColor(site.heraldry.color)===choice.color)return {ok:false,error:'Another planned flag is already using that color.'};
  if(cleanFactionName(site.heraldry.name).toLowerCase()===choice.name.toLowerCase())return {ok:false,error:'Another planned flag is already using that faction name.'};
 }
 for(const id of Object.keys(s.factionStyles??{})){
  const style=s.factionStyles[id];if(id===keyFor(role))continue;
  if(cleanFactionColor(style?.color)===choice.color)return {ok:false,error:'Another player faction already uses that exact color.'};
  if(cleanFactionName(style?.name).toLocaleLowerCase('en')===choice.name.toLocaleLowerCase('en'))return {ok:false,error:'Choose a different faction name.'};
 }
 return {ok:true,faction:choice};
}
// Rebuilt once per draw so captures, alliances and player creation take
// effect for all observers without writing extra data to every unit.
export function factionVisuals(s){
 const defs=new Map(),ids=new Map(),byFlag=new Map(),used=new Set();
 const nameOf=key=>{
  if(defs.get(key)?.label)return defs.get(key).label;
  if(key.startsWith('hero:')){
   const hero=key.slice(5);
   return s.players?.[hero]?.name?(s.players[hero].name+'’s faction'):'Player faction';
  }
  return defs.get(key)?.label??key;
 };
 for(const [k,t] of Object.entries(s.director?.towns??{})){
  if(typeof t?.faction!=='string'||!t.faction)continue;
  ids.set(k,t.faction);
  if(t.flag)byFlag.set(t.flag,t.faction);
  const label=t.faction.startsWith('orc:')?t.name??'Orc hold':null;
  if(!defs.has(t.faction)||label&&!t.parent)defs.set(t.faction,{label});
 }
 for(const [role] of Object.entries(s.players??{})){
  const k=keyFor(role);if(!defs.has(k))defs.set(k,{});
 }
 for(const [k,v] of Object.entries(s.factionStyles??{})){
  const name=cleanFactionName(v?.name),color=cleanFactionColor(v?.color);
  if(!name||!color||!/^hero:\d+$/.test(k))continue;
  defs.set(k,{label:name,color});used.add(color);
 }
 for(const id of [...defs.keys()].sort()){
  const def=defs.get(id);if(def.color)continue;
  let n=0,color=automaticColor(id);
  while(used.has(color)&&n<720)color=automaticColor(id,++n);
  def.color=color;used.add(color);
 }
 const get=key=>defs.has(key)?{name:nameOf(key),color:defs.get(key).color,id:key}:null;
 const banner=id=>{
  const b=s.buildings?.[id];
  return get(byFlag.get(id)??(b&&!b.generated?keyFor(b.owner??2):null));
 };
 const actor=n=>{
  if(n.role)return playerFactionStyle(s,n.role)?get(keyFor(n.role)):null;
  const town=ids.get(n.camp??n.town),owner=n.flag?byFlag.get(n.flag):null;
  if(!(n.unit||n.watch||n.warKind&&n.camp))return null;
  return get(owner??town)??(n.flag?banner(n.flag):null);
 };
 const label=(id,fallback)=>get(id)?.name??fallback;
 const stamp=[...defs.entries()].map(([id,def])=>id+'='+def.color).concat([...byFlag].map(r=>r.join('='))).join('|');
 return {banner,actor,label,stamp,color:id=>get(id)?.color??automaticColor(String(id)),get};
}
