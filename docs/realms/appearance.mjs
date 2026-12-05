// Cosmetic identity is kept separate from inventory, equipment, hitboxes,
// and statistics. Only this small fixed schema is accepted from clients.
function appearanceChoices(rows){
 return Object.freeze(rows.map(([id,label,color])=>Object.freeze(color?{id,label,color}:{id,label})));
}
export const HUMAN_APPEARANCE_OPTIONS=Object.freeze({
 hair:appearanceChoices([
  ['bald','Shaved'],['cropped','Close crop'],['sidepart','Side part'],['swept','Swept back'],
  ['braid','Braided'],['bun','Bun'],['ponytail','Ponytail'],['shoulder','Shoulder length'],
  ['curly','Curls'],['locks','Locs'],['undercut','Undercut'],['crest','Raised crest']
 ]),
 head:appearanceChoices([['oval','Oval'],['round','Round'],['square','Square'],['long','Long'],['heart','Heart'],['angular','Angular']]),
 body:appearanceChoices([['slight','Slight'],['slim','Slim'],['balanced','Balanced'],['athletic','Athletic'],['broad','Broad'],['stout','Stout']]),
 height:appearanceChoices(Array.from({length:13},(_,i)=>[145+i*5,(145+i*5)+' cm'])),
 gender:appearanceChoices([['female','Female'],['male','Male']]),
 skin:appearanceChoices([
  ['porcelain','Porcelain','#edc5ae'],['fair','Fair','#e1ad8f'],['peach','Peach','#d39a75'],
  ['olive','Olive','#bc8b62'],['golden','Golden','#b37850'],['warm','Warm brown','#9a6246'],
  ['bronze','Bronze','#85533e'],['umber','Umber','#714433'],['deep','Deep brown','#57352c'],['ebony','Ebony','#422c29']
 ])
});
export const DEFAULT_HUMAN_APPEARANCE=Object.freeze({hair:'sidepart',head:'oval',body:'balanced',height:175,gender:'female',skin:'fair'});
const appearanceFields=Object.keys(HUMAN_APPEARANCE_OPTIONS);
const appearanceIndex=Object.fromEntries(appearanceFields.map(field=>[field,new Map(HUMAN_APPEARANCE_OPTIONS[field].map(o=>[o.id,o]))]));
export function validateHumanAppearance(value){
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==appearanceFields.length)return null;
 const out={};
 for(const key of appearanceFields){
  if(!Object.hasOwn(value,key)||!appearanceIndex[key].has(value[key]))return null;
  out[key]=value[key];
 }
 return out;
}
function appearanceHash(id){
 let h=2166136261;for(const c of String(id))h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0;
}
const appearanceMemo=new WeakMap();
export function humanAppearance(actor,seed=0){
 if(!actor||typeof actor!=='object')return DEFAULT_HUMAN_APPEARANCE;
 const id=actor.familyIdentity??(actor.role?actor.id+'@'+(actor.life??0):actor.id)??actor.name??'Wayfarer';
 const stored=actor.appearance,gender=actor.gender;
 const prior=appearanceMemo.get(actor);
 if(prior&&prior.seed===seed&&prior.id===id&&prior.source===stored&&prior.gender===gender)return prior.value;
 let value=validateHumanAppearance(stored);
 if(!value){
  const sex=appearanceIndex.gender.has(gender)?gender:((appearanceHash(id)^(seed>>>0))&1?'female':'male');
  value={};for(const key of appearanceFields){
   const group=HUMAN_APPEARANCE_OPTIONS[key];
   const h=appearanceHash(id+'/'+seed+'/'+sex+'/'+key),mix=(Math.imul(h^(h>>>16),0x45d9f3b)>>>0);
   value[key]=key==='gender'?sex:group[mix%group.length].id;
  }
 }
 value=Object.freeze(value);
 appearanceMemo.set(actor,{seed,id,source:stored,gender,value});
 return value;
}
const appearanceBodies=Object.freeze({slight:[.86,.84],slim:[.92,.83],balanced:[1,1],athletic:[1.13,.94],broad:[1.23,1.08],stout:[1.10,1.28]});
const appearanceFaces=Object.freeze({oval:1,round:1.09,square:1.05,long:.90,heart:.96,angular:1.01});
const appearanceHairShades=['#211b19','#30201b','#463128','#56392b','#6b4a30','#7d5736','#975f39','#ae7443','#bc8b58'];
export function appearancePalette(value){
 const index=appearanceIndex.skin.get(value?.skin)??appearanceIndex.skin.get(DEFAULT_HUMAN_APPEARANCE.skin);
 const skin=index.color,mode=appearanceIndex.hair.has(value?.hair)?value.hair:DEFAULT_HUMAN_APPEARANCE.hair;
 const hair=appearanceHairShades[appearanceHash(mode+'/'+index.id)%appearanceHairShades.length];
 const [shoulder,waist]=Object.hasOwn(appearanceBodies,value?.body)?appearanceBodies[value.body]:appearanceBodies.balanced;
 const face=Object.hasOwn(appearanceFaces,value?.head)?appearanceFaces[value.head]:1;
 const height=appearanceIndex.height.has(value?.height)?value.height/175:1;
 return {skin,hair,height,shoulder,waist,face};
}
