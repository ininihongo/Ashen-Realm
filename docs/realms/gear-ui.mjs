import {renderRpgDossier,rpgButton} from './rpg-menu.mjs';
import {GEAR,display} from './rules.mjs';
import {realmCost} from './world.mjs';
import {GEAR_BLUEPRINTS,GEAR_PARTS,GEAR_RUNES,GEAR_RARITIES,gearStats,gearCraftRank,gearRepairCost,gearCommissionCost,gearRefinedPartCost} from './gear.mjs';

const forgeEscape=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const forgeButton=(label,act,props={},klass='')=>'<button type="button"'+(klass?' class="'+klass+'"':'')+' data-act="'+act+'"'+Object.entries(props).map(([k,v])=>' data-'+k+'="'+forgeEscape(v)+'"').join('')+'>'+forgeEscape(label)+'</button>';
const forgeQty=pack=>Object.entries(pack??{}).filter(([,qty])=>qty>0).map(([k,v])=>v+' '+display(k)).join(' · ')||'No materials';
const forgeCost=(s,raw)=>forgeQty(realmCost(s,raw??{},'gearCost'));
const rarityName=i=>GEAR_RARITIES[i]??'Common';
const forgeGrade=i=>'<span class="loot-grade" data-rarity="'+(Number.isInteger(i)?i:0)+'">'+forgeEscape(rarityName(i))+'</span>';
const forgeParts=p=>Object.values(p.gearParts??{}).sort((a,b)=>b.rarity-a.rarity||a.kind.localeCompare(b.kind));
const forgeItems=p=>Object.values(p.gearItems??{}).sort((a,b)=>b.rarity-a.rarity||a.kind.localeCompare(b.kind));
const forgeLabel=g=>GEAR[g.kind]?.name??display(g.kind);
const fmt=n=>Number.isFinite(n)?Math.round(n*10)/10:0;
const emptyForge=msg=>'<p class="empty-inventory">'+forgeEscape(msg)+'</p>';
const forgeTabs=(options,active,act)=>'<nav class="loot-tabs" aria-label="Sections">'+Object.entries(options).map(([key,label])=>
 '<button type="button" data-act="'+act+'" data-kind="'+key+'" aria-pressed="'+(key===active?'true':'false')+'">'+label+'</button>').join('')+'</nav>';

function partCaption(g){
 return (GEAR_PARTS[g.kind]?.name??display(g.kind))+' · '+rarityName(g.rarity)+' · Power '+fmt(g.potency)+' · Durability '+fmt(g.durability);
}
function gearCaption(g){
 const stats=gearStats(g)??{},slot=GEAR[g.kind]?.slot??'weapon',health=Math.max(0,fmt(g.durability)),max=Math.max(1,fmt(stats.maxDurability??g.maxDurability));
 const values=slot==='armor'?fmt(stats.defense)+' defense':slot==='tool'&&g.kind!=='ballista'?fmt(stats.yield)+' tool bonus':fmt(stats.damage)+' damage';
 const sockets=(g.sockets??[]).map(v=>v?forgeEscape(GEAR_RUNES[v]?.name??display(v)):'Empty').join(' · ');
 return '<span class="item-stat">'+forgeEscape(values)+'</span><span class="item-stat">'+health+'/'+max+' durability</span>'+
  '<small>'+('Rune slots: '+(sockets||'None'))+'</small>';
}
function compatibleRune(r,g){
 const rule=GEAR_RUNES[r]?.slot,slot=GEAR[g.kind]?.slot;
 return !rule||rule==='any'||rule===slot||Array.isArray(rule)&&rule.includes(slot);
}
export function renderModularPack(p,tab){
 if(tab==='parts'){
  const cards=forgeParts(p);
  return '<p class="dim">Craft and assemble these at a forge. A part is used up only when the complete item is assembled.</p>'+
   (cards.length?'<div class="loot-grid">'+cards.map(g=>'<article class="loot-card" data-tip-kind="inventory" data-tip-id="part:'+forgeEscape(g.id)+'"><strong>'+forgeEscape(GEAR_PARTS[g.kind]?.name??g.kind)+'</strong>'+forgeGrade(g.rarity)+'<small>Power '+fmt(g.potency)+' · Durability '+fmt(g.durability)+'</small></article>').join('')+'</div>':emptyForge('No crafted parts yet.'));
 }
 if(tab==='runes'){
  const runes=Object.entries(p.gearRunes??{}).filter(([k,n])=>n>0&&GEAR_RUNES[k]);
  return '<p class="dim">Runes are made and installed at a forge.</p>'+
   (runes.length?'<div class="loot-grid">'+runes.map(([k,n])=>'<article class="loot-card" data-tip-kind="inventory" data-tip-id="rune:'+forgeEscape(k)+'"><strong>'+forgeEscape(GEAR_RUNES[k].name)+'</strong><b>×'+n+'</b><small>'+forgeEscape(GEAR_RUNES[k].description)+'</small></article>').join('')+'</div>':emptyForge('No runes in your pack.'));
 }
 const items=forgeItems(p),ids=new Set(Object.values(p.gearEquipped??{}));
 return '<p class="dim">Assembled gear has its own durability, parts and sockets. Visit a forge for repairs and runes.</p>'+
  (items.length?'<div class="loot-grid">'+items.map(g=>{
   const slot=GEAR[g.kind]?.slot??'weapon';
   return '<article class="loot-card" data-tip-kind="inventory" data-tip-id="gear:'+forgeEscape(g.id)+'"><strong>'+forgeEscape(forgeLabel(g))+'</strong>'+forgeGrade(g.rarity)+gearCaption(g)+
    '<details><summary>Components</summary>'+Object.values(g.parts??{}).map(v=>typeof v==='object'?'<small>'+forgeEscape(partCaption(v))+'</small>':'').join('')+'</details>'+
    (g.kind==='ballista'?forgeButton('Deploy','deploy',{gear:g.id}):ids.has(g.id)?forgeButton('Unequip','gearUnequip',{slot:slot==='tool'?g.kind:slot}):forgeButton('Equip','gearEquip',{gear:g.id}))+ '</article>';
  }).join('')+'</div>':emptyForge('No assembled gear. Craft components at a forge first.'));
}

export function renderRealmForge(s,p,b,state){
 const tab=state.gearTab??'parts';
 const tabs=forgeTabs({parts:'Craft parts',assembly:'Assemble gear',runes:'Runes & repairs',orders:'Smith orders'},tab,'gearForgeTab');
 const hint='<p class="dim">Craft each component separately. Practice improves that part’s rarity rolls. Different parts make different equipment.</p>';
 if(tab==='parts'){
  const filter=state.gearPartFilter??'';
  const rows=Object.entries(GEAR_PARTS).filter(([key,part])=>!filter||GEAR_BLUEPRINTS[filter]?.slots.includes(key));
  const recipes=rows.map(([key,part])=>({id:key,icon:'part',name:part.name,label:'Component recipe',
   tag:'Rank '+gearCraftRank(p,key),info:[['Materials',forgeCost(s,part.cost)],['Craft rank',gearCraftRank(p,key)+' / 10'],
      ['Practice',fmt(p.gearSkills?.[key]??0)],...(part.stat?[['Skill',display(part.stat)]]:[])],
   desc:gearRefinedPartCost(key)?'Refined materials: '+forgeCost(s,gearRefinedPartCost(key)):null,
   actions:[rpgButton('Craft component','gearPart',{id:b.id,part:key},true),
    gearRefinedPartCost(key)?rpgButton('Use refined goods','gearPart',{id:b.id,part:key,material:'refined'}):'']}));
  return tabs+'<label class="forge-select">Blueprint filter <select data-gear-change="gearPartFilter"><option value="">All recipes</option>'+
   Object.keys(GEAR_BLUEPRINTS).map(k=>'<option value="'+k+'"'+(filter===k?' selected':'')+'>'+forgeEscape(GEAR[k]?.name??display(k))+'</option>').join('')+'</select></label>'+
   renderRpgDossier(recipes,state.rpgFocus?.forgeParts,{section:'forgeParts',name:'Forge recipes',empty:'No component recipes match this blueprint.'});
 }
 const first=Object.keys(GEAR_BLUEPRINTS)[0];
 const kind=GEAR_BLUEPRINTS[state.gearKind]?state.gearKind:first;
 const selectKind='<label class="forge-select">Blueprint <select data-gear-change="gearKind">'+Object.entries(GEAR_BLUEPRINTS).map(([k])=>
  '<option value="'+k+'"'+(k===kind?' selected':'')+'>'+forgeEscape(GEAR[k]?.name??display(k))+'</option>').join('')+'</select></label>';
 if(tab==='assembly'){
  const slots=GEAR_BLUEPRINTS[kind]?.slots??[],pool=forgeParts(p),choice=state.gearParts??{};
  const complete=slots.every(part=>pool.some(g=>g.kind===part));
  return tabs+hint+selectKind+'<form id="gearAssembleForm" class="forge-form" data-id="'+forgeEscape(b.id)+'" data-kind="'+forgeEscape(kind)+'">'+
   slots.map((part,i)=>'<label class="forge-select">'+forgeEscape(GEAR_PARTS[part]?.name??display(part))+' <select required name="part" data-gear-part="'+i+'"><option value="">Choose a crafted part</option>'+
    pool.filter(g=>g.kind===part).map(g=>'<option value="'+forgeEscape(g.id)+'"'+(choice[i]===g.id?' selected':'')+'>'+forgeEscape(partCaption(g))+'</option>').join('')+'</select></label>').join('')+
   '<button class="prim" type="submit"'+(complete?'':' disabled')+'>Assemble '+forgeEscape(GEAR[kind]?.name??display(kind))+'</button></form>'+
   (complete?'':emptyForge('Craft at least one of each required component first.'));
 }
 if(tab==='runes'){
  const items=forgeItems(p),g=items.find(v=>v.id===state.gearFocus)??items[0];
  const selector=g?'<label class="forge-select">Equipment <select data-gear-change="gearFocus">'+items.map(item=>'<option value="'+forgeEscape(item.id)+'"'+(item===g?' selected':'')+'>'+forgeEscape(forgeLabel(item)+' · '+rarityName(item.rarity)+' · '+item.id)+'</option>').join('')+'</select></label>':'';
  return tabs+'<h3>Runes</h3><div class="loot-grid">'+Object.entries(GEAR_RUNES).map(([k,r])=>'<article class="loot-card" data-tip-kind="inventory" data-tip-id="rune:'+forgeEscape(k)+'"><strong>'+forgeEscape(r.name)+'</strong><small>'+forgeEscape(r.description??'')+'</small><small>'+forgeEscape(forgeCost(s,r.cost))+' · In pack '+(p.gearRunes?.[k]??0)+'</small>'+
   forgeButton('Craft '+r.name,'gearRune',{id:b.id,rune:k})+'</article>').join('')+'</div><h3>Socket or repair</h3>'+selector+
   (g?'<article class="loot-card forge-focus" data-tip-kind="inventory" data-tip-id="gear:'+forgeEscape(g.id)+'"><strong>'+forgeEscape(forgeLabel(g))+'</strong>'+forgeGrade(g.rarity)+gearCaption(g)+
     (g.sockets??[]).map((socket,i)=>'<div class="socket-row"><b>Slot '+(i+1)+'</b>'+ (socket?forgeEscape(GEAR_RUNES[socket]?.name??socket):
      Object.entries(p.gearRunes??{}).filter(([r,n])=>n>0&&compatibleRune(r,g)).map(([r])=>forgeButton('Set '+GEAR_RUNES[r].name,'gearSocket',{id:b.id,gear:g.id,rune:r,socket:i})).join('')||'<small>No compatible crafted rune.</small>')+'</div>').join('')+
      (g.durability<g.maxDurability?forgeButton('Repair · '+forgeQty(gearRepairCost(s,g)),'gearRepair',{id:b.id,gear:g.id}):'')+
     (!Object.values(p.gearEquipped??{}).includes(g.id)?forgeButton('Salvage gear','gearSalvage',{id:b.id,gear:g.id}):'')+'</article>':emptyForge('Assemble gear before adding runes or repairing it.'));
 }
 const smith=Object.values(s.people).find(n=>n.job===b.id&&n.settled&&n.hp>0);
 const orders=Object.values(b.gearOrders??{}).filter(o=>o.role===p.role);
 const pending=(b.queue??[]).filter(q=>q.modular&&q.role===p.role);
 return tabs+selectKind+
  (smith?'<p>Commission '+forgeEscape(smith.name)+' to make the parts and assemble the item. Orders take in-game time.</p><p>'+forgeEscape(forgeQty(gearCommissionCost(s,kind)))+'</p>'+forgeButton('Commission '+(GEAR[kind]?.name??display(kind)),'gearCommission',{id:b.id,kind}):emptyForge('This forge has no assigned smith. You can still craft at the workbench.'))+
  (pending.length?'<p class="dim">'+pending.length+' in progress at this forge.</p>':'')+
  (orders.length?'<div class="loot-grid">'+orders.map(o=>'<article class="loot-card"><strong>'+forgeEscape(typeof o.item==='object'?forgeLabel(o.item):GEAR[o.item]?.name??display(o.item))+'</strong>'+forgeButton('Claim finished gear','gearClaim',{id:b.id,order:o.id})+'</article>').join('')+'</div>':'');
}
