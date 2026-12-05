import {GEAR,REALM_SPELLS,display} from './rules.mjs';
import {INDUSTRY_FOOD,REALM_FORAGE} from './industry.mjs';
import {GEAR_PARTS,GEAR_RUNES,GEAR_RARITIES,gearStats} from './gear.mjs';
export const rpgEsc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const own=(o,k)=>Object.hasOwn(o,k);
export const rpgButton=(label,act,props={},primary=false)=>'<button type="button"'+(primary?' class="prim"':'')+' data-act="'+act+'"'+Object.entries(props).map(([k,v])=>' data-'+k+'="'+rpgEsc(v)+'"').join('')+'>'+rpgEsc(label)+'</button>';
const glyphs={
 pack:'M5 8h14v13H5z M8 8V6a4 4 0 0 1 8 0v2 M5 12l7 4 7-4 M12 14v4',
 food:'M4 13h16a8 8 0 0 1-16 0Z M7 10c0-2 2-2 2-4m3 4c0-2 2-2 2-4m3 4c0-2 2-2 2-4',
 kit:'M4 20l5-5m-3-2 5 5M9 16l10-9 1-3-3 1-9 10',
 armor:'M12 3c2 2 4 3 8 3v6c0 5-4 8-8 10-4-2-8-5-8-10V6c4 0 6-1 8-3z M12 8v9m-4-5h8',
 part:'M12 3l8 5v8l-8 5-8-5V8l8-5zm-8 5 8 5 8-5m-8 5v8',
 rune:'M12 3 5 12l7 9 7-9-7-9zm0 4v10m-4-5h8',
 scroll:'M6 20V6c0-2 2-3 4-3h9v4h-3v13H6zm0 0c-2 0-3-1-3-3h13m-7-7h4m-4 3h4',
 coin:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 4 4 5-4 5-4-5 4-5z',
 journal:'M12 7C8 4 5 4 3 5v14c3-1 6-1 9 2 3-3 6-3 9-2V5c-2-1-5-1-9 2zm0 0v14',
 build:'M3 21V10l9-7 9 7v11H3zm5 0v-7h8v7',
};
export const rpgGlyph=(name,cls='rpg-glyph')=>'<svg class="'+cls+'" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="'+(glyphs[name]??glyphs.pack)+'"/></svg>';
export const rpgTabs=(options,active,act,label)=>'<nav class="loot-tabs rpg-tabs" aria-label="'+rpgEsc(label)+'">'+Object.entries(options).map(([id,name])=>
 '<button type="button" data-act="'+act+'" data-kind="'+id+'" aria-pressed="'+String(id===active)+'">'+rpgEsc(name)+'</button>').join('')+'</nav>';
const rpgQty=n=>Number.isFinite(n)?Math.round(n*10)/10:0;
const grades=['','Plain','Fine','Superior','Masterwork','Legendary'];
const scrolls=Object.fromEntries(Object.entries(REALM_SPELLS).map(([k,v])=>[v.scroll,k]));
const foods=k=>k==='food'||k==='water'||own(INDUSTRY_FOOD,k);
const materialGroup=k=>foods(k)||own(REALM_FORAGE,k)?'provisions':own(scrolls,k)?'scrolls':['arrows','bolts','seed','gold','lockpick'].includes(k)?'field':'materials';
const materialNames={provisions:'Provisions',field:'Field supplies',materials:'Materials',scrolls:'Scrolls'};
const rarityName=rank=>GEAR_RARITIES[rank]??'Common';
const stat=(k,v)=>[k,String(v)];
const itemIcon=k=>GEAR[k]?.slot==='armor'?'armor':'kit';
export function packEntries(p,tab,filter='all'){
 const result=[];
 const equipped=new Set(Object.values(p.gearEquipped??{}));
 const put=(entry)=>result.push(entry);
 if(tab==='supplies'||tab==='equipment')for(const [k,n] of Object.entries(p.pack??{})){
  const g=own(GEAR,k)?GEAR[k]:null;
  if(!(n>0)||(tab==='equipment')!==!!g)continue;
  const learned=own(scrolls,k)&&p.learnedSpells?.includes(scrolls[k]);
  const group=g?(g.slot==='armor'?'Armor':g.slot==='tool'?'Tool':'Weapon'):materialGroup(k);
  if(!g&&filter!=='all'&&filter!==group)continue;
  const actions=[];
  if(foods(k))actions.push(rpgButton(k==='water'?'Drink':'Eat','eat',{item:k},true));
  if(g)actions.push(k==='ballista'?rpgButton('Deploy','deploy',{},true):g.slot!=='tool'?
   (p[g.slot]===k&&!p.gearEquipped?.[g.slot]?rpgButton('Unequip','gearUnequip',{slot:g.slot}):rpgButton('Equip','equip',{item:k},true)):'');
  if(own(REALM_FORAGE,k))actions.push(rpgButton('Pack as provisions','packForage',{item:k},true));
  if(own(scrolls,k)&&!learned)actions.push(rpgButton('Learn spell','learnSpell',{spell:scrolls[k]},true));
  actions.push(rpgButton('Drop one','drop',{item:k}));
  if(n>1)actions.push(rpgButton('Drop stack','drop',{item:k,qty:Math.min(500,n)}));
  const info=[stat('In pack',n)];
  if(g){
   info.push(stat('Quality',grades[p.quality?.[k]??1]??'Plain'));
   if(g.damage)info.push(stat('Base damage',g.damage));
   if(g.defense)info.push(stat('Base defense',g.defense));
   if(g.ammo)info.push(stat('Ammunition',display(g.ammo)));
  }
  put({id:'stack:'+k,name:display(k),icon:g?itemIcon(k):group==='provisions'?'food':group==='scrolls'?'scroll':'pack',
   label:g?group:materialNames[group],tag:'×'+n,marked:!!g&&((g.slot==='weapon'&&p.weapon===k&&!p.gearEquipped?.weapon)||(g.slot==='armor'&&p.armor===k&&!p.gearEquipped?.armor)),
   info,desc:own(scrolls,k)?learned?'You already know this spell.':REALM_SPELLS[scrolls[k]].description:
    own(REALM_FORAGE,k)?'Pack this forage into provisions you can eat.':g?.slot==='tool'?'Used automatically for suitable work while carried.':'',actions});
 }
 if(tab==='equipment')for(const g of Object.values(p.gearItems??{})){
  const def=GEAR[g.kind],v=gearStats(g)??{},slot=def?.slot??'weapon',marked=equipped.has(g.id);
  const parts=Object.values(g.parts??{}).filter(x=>x&&typeof x==='object');
  const actions=[g.kind==='ballista'?rpgButton('Deploy','deploy',{gear:g.id},true):marked?
   rpgButton('Unequip','gearUnequip',{slot:slot==='tool'?g.kind:slot}):rpgButton('Equip','gearEquip',{gear:g.id},true)];
  const info=[stat(slot==='armor'?'Defense':slot==='tool'&&g.kind!=='ballista'?'Tool bonus':'Damage',rpgQty(slot==='armor'?v.defense:slot==='tool'&&g.kind!=='ballista'?v.yield:v.damage)),
   stat('Durability',rpgQty(g.durability)+' / '+rpgQty(v.maxDurability??g.maxDurability)),
   stat('Rune slots',(g.sockets??[]).map(k=>k?GEAR_RUNES[k]?.name??display(k):'Empty').join(' · ')||'None')];
  put({id:'gear:'+g.id,name:def?.name??display(g.kind),icon:itemIcon(g.kind),label:'Assembled '+slot,tag:rarityName(g.rarity),rarity:g.rarity,marked,
   info,actions,extra:parts.length?'<details class="rpg-components"><summary>Components · '+parts.length+'</summary><ul>'+parts.map(v=>'<li>'+rpgEsc((GEAR_PARTS[v.kind]?.name??display(v.kind))+' · '+rarityName(v.rarity))+'</li>').join('')+'</ul></details>':''});
 }
 if(tab==='parts')for(const part of Object.values(p.gearParts??{}))put({id:'part:'+part.id,name:GEAR_PARTS[part.kind]?.name??display(part.kind),
  icon:'part',label:'Crafted component',tag:rarityName(part.rarity),rarity:part.rarity,info:[stat('Power',rpgQty(part.potency)),stat('Durability',rpgQty(part.durability))],
  desc:'Use this component when assembling gear at a forge.'});
 if(tab==='runes')for(const [k,n] of Object.entries(p.gearRunes??{}))if(n>0&&own(GEAR_RUNES,k))put({id:'rune:'+k,name:GEAR_RUNES[k].name,icon:'rune',label:'Socket rune',tag:'×'+n,
  info:[stat('In pack',n)],desc:GEAR_RUNES[k].description||'Fit this rune to compatible equipment at a forge.'});
 return result.sort((a,b)=>Number(!!b.marked)-Number(!!a.marked)||a.name.localeCompare(b.name)||(b.rarity??0)-(a.rarity??0));
}
export function renderRpgDossier(entries,selected,{section,empty='Nothing recorded yet.',name='Entries',art=true}){
 if(!entries.length)return '<p class="empty-inventory">'+rpgEsc(empty)+'</p>';
 const item=entries.find(v=>v.id===selected)??entries[0];
 return '<div class="rpg-dossier"><div class="rpg-list" role="group" aria-label="'+rpgEsc(name)+'">'+entries.map(v=>
  '<button type="button" class="rpg-entry" data-act="rpgFocus" data-section="'+section+'" data-id="'+rpgEsc(v.id)+'" aria-current="'+String(v===item)+'">'+rpgGlyph(v.icon??'journal')+
  '<span><b>'+rpgEsc(v.name)+'</b><small>'+rpgEsc(v.label??'')+'</small></span>'+
  (v.marked?'<span class="rpg-equipped" aria-hidden="true">◆</span>':'')+
  (v.tag?'<span class="rpg-entry-tag"'+(v.rarity!=null?' data-rarity="'+Number(v.rarity)+'"':'')+'>'+rpgEsc(v.tag)+'</span>':'')+'</button>').join('')+
  '</div><section class="rpg-detail" data-tip-kind="'+rpgEsc(section)+'" data-tip-id="'+rpgEsc(item.id)+'" aria-label="Selected entry details">'+(art?'<div class="rpg-sigil">'+rpgGlyph(item.icon??'journal')+'</div>':'')+
  '<div class="rpg-kicker">'+rpgEsc(item.label??'')+'</div><h3>'+rpgEsc(item.name)+'</h3>'+
  (item.marked?'<p class="rpg-equipped">◆ '+rpgEsc(item.markLabel??'Equipped')+'</p>':'')+
  (item.info?.length?'<dl class="rpg-stats">'+item.info.map(([k,v])=>'<div><dt>'+rpgEsc(k)+'</dt><dd>'+rpgEsc(v)+'</dd></div>').join('')+'</dl>':'')+
  (item.desc?'<p class="dim">'+rpgEsc(item.desc)+'</p>':'')+(item.extra??'')+
  (item.actions?.filter(Boolean).length?'<div class="rpg-actions">'+item.actions.join('')+'</div>':'')+'</section></div>';
}
export function renderRpgPack(p,state){
 const tabs={supplies:'Supplies',equipment:'Equipment',parts:'Components',runes:'Runes'};
 const t=own(tabs,state.packTab)?state.packTab:'supplies',filter=state.packFilter??'all';
 const items=packEntries(p,t,filter);
 return '<div class="rpg-inventory-bar">'+rpgTabs(tabs,t,'gearPackTab','Inventory sections')+'<span class="rpg-balance">'+rpgGlyph('coin')+' '+rpgEsc(p.pack?.gold??0)+' <small>gold</small></span></div>'+
  (t==='supplies'?rpgTabs({all:'All',...materialNames},filter,'packFilter','Supply types'):'')+
  renderRpgDossier(items,state.rpgFocus?.inventory,{section:'inventory',empty:filter==='all'?'Nothing in this part of your pack.':'No '+(materialNames[filter]??'matching supplies').toLowerCase()+' in your pack.',name:'Inventory items'})+
  (t==='supplies'?'<details class="rpg-fieldcraft"><summary>Fieldcraft</summary><div class="rpg-actions">'+rpgButton('Make 8 arrows','ammo',{item:'arrows'})+rpgButton('Make 8 bolts','ammo',{item:'bolts'})+rpgButton('Plant tree seed','plant')+'</div></details>':'');
}
