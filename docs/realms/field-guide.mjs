import {civicRankLevel,isCivicCaptain} from './civic-ranks.mjs';
import {hostileLevel,hostileVeteran} from './wildlife.mjs';
import {BUILD,STATS,WEAPONS,display} from './rules.mjs';
import {INDUSTRY_RECIPES,LOCKPICK_SKILL_TEXT} from './industry.mjs';
import {GEAR_PARTS,GEAR_RUNES} from './gear.mjs';
import {REALM_BIOMES,REALM_FLORA,REALM_OPTIONS,realmOption,realmBiomeAt,groundHeight,waterAt,waterHarvestInfo,nodeAt,roadAt,roadTier,terrain,distance,cellKey,realmClimate} from './world.mjs';
import {realmGender,residentFavor,workSite,roomAt,houseSpec,canTakeDrop,canUseBed,REALM_PLAY_RATE} from './sim.mjs';
import {describeRealmBuilding} from './field-buildings.mjs';
import {describeRealmItem,describeRealmAbility} from './field-items.mjs';

const number=(x,d=1)=>Number.isFinite(x)?Math.round(x*10**d)/10**d:null;
const quantities=pack=>Object.entries(pack??{}).filter(([,n])=>Number.isFinite(n)&&n>0).map(([k,n])=>n+' '+display(k)).join(' · ');
const range=(v,max)=>v!=null?v+(max!=null?' / '+max:''):null;
const caption=(title,description,stats=[])=>title?{title,description,stats:stats.filter(([,v])=>v!=null&&v!=='')}:null;
const own=(o,k)=>o&&Object.hasOwn(o,k)?o[k]:null;
const withRows=(card,...rows)=>card?{...card,stats:[...(card.stats??[]),...rows.filter(([,v])=>v!==null&&v!==undefined&&v!=='')]}:null;
const notes={
 hp:['Health','Reaching zero ends this character’s life. Food, rest, and healing can help you recover.'],
 mana:['Mana','Casting uses mana. It gradually regenerates when spent.'],
 stamina:['Stamina','Sprint, block, and swing with stamina. Walking recovers it; standing still recovers it faster.'],
 food:['Food','Eat when hungry. Running out can damage your health.'],
 water:['Water','Drink to stay hydrated. Running out can damage your health.'],
 xp:['Experience','Earn experience through play. Every 50 XP advances your level.']
};
const buttonHelp={
 live:'Create a realm on this host for multiplayer.',solo:'Start a new single-player world in this browser.',resume:'Continue the most recent realm saved in this browser.',
 interact:'Talk to someone, use a nearby door, or use the selected object.',block:'Hold to guard against incoming attacks. Blocking consumes stamina.',attack:'Attack in the direction you face with your equipped weapon.',
 touchSprint:'Toggle automatic sprinting. It starts again at 25 stamina and stops at zero.',fullscreen:'Switch between full-screen and windowed play.',
 openMenu:'Open inventory, building, quests, and game settings.',menuClose:'Close the field menu.',menuBack:'Go back to the previous page.',close:'Close this window.',
 pack:'Inspect and use your supplies, equipment, crafting components, and runes.',spellbook:'Review learned spells and ready a spell for your primary attack.',
 special:'Spend points on attributes. Every 5 ranks earns a sub-point for that letter.',quests:'Review active quests and travel leads.',
 build:'Choose a structure or begin a building project.',ledger:'Review settlement buildings, projects, and known expeditions.',chronicle:'Review recent news and events in this realm.',
 talk:'Open the talk box. Sent messages appear above your character.',room:'Open realm, session, multiplayer, and save options.',options:'Change game rules, display, sound, and connection settings.',help:'Browse what you can do, with tips for PC and touch controls.',
 zoomIn:'Move closer to the world and see more object detail.',zoomOut:'Pull back for a wider view of terrain and settlements.',interior:'See the controls and services for the room you are in.',
 undoFlag:'Remove the last point from your planned market boundary.',cancelAction:'Cancel the current action or wake from rest.',touchInspect:'Inspect the next tile you tap without using it.'
};
const actionHelp={
 placement:'Choose where to stake out this structure.',upgrade:'Improve an existing structure in place.',road:'Choose the route for a road or bridge.',wall:'Place a modular wall section.',
 gearEquip:'Equip this gear.',gearRepair:'Restore this gear’s durability at the forge.',gearSalvage:'Break this gear down at the forge.',
 deploy:'Place the mini-ballista on suitable ground.',readySpell:'Use this spell for your primary attack.',learnSpell:'Learn the spell written on this scroll.',
 deposit:'Move goods into this building’s storage.',withdraw:'Take goods out of this building’s storage.',party:'Invite this resident or release your companion.',
 goto:'Set a walking destination to this spot.',residentGift:'Give this resident one item to earn favor.',packForage:'Turn this edible wild resource into ordinary food provisions.',
 forge:'Order equipment at the forge.',gearPart:'Make one component at the forge.',gearRune:'Craft a rune that can be installed in compatible equipment.',
 move:'Move this stack into or out of the trade basket.',commit:'Confirm the staged transactions and exchange the goods and gold.',
 inspect:'Inspect the next tile you tap.',h:'Cast Heal with an equipped magical weapon.',r:'Cast a ward with an equipped magical weapon.'
};
function label(el){
 const inner=el.querySelector?.('b,strong,.shop-stack-name')?.textContent;
 return (inner||el.getAttribute('aria-label')||el.textContent||el.id).trim().replace(/\s+/g,' ').slice(0,100);
}
function itemCard(s,p,key,instance=null){return describeRealmItem(s,key,p,instance);}
function recipeCard(s,p,k){
 const r=own(INDUSTRY_RECIPES,k);
 if(!r)return itemCard(s,p,k);
 const base=itemCard(s,p,k);
 return caption(r.name,k==='lockpick'?LOCKPICK_SKILL_TEXT:base?.description||'Process these ingredients into a finished batch.',
  [['Output',r.count+' × '+r.name],['Workshop',display(r.station)],['Ingredients',quantities(r.inputs)],['Batch time',number(r.seconds/REALM_PLAY_RATE)+' sec active play'],['In your pack',p.pack?.[k]??0]]);
}
export function realmControlCard(s,p,el,context={}){
 const a=el.dataset??{},act=a.act,id=a.tipId??a.id,section=a.tipKind??a.section,t=label(el);
 if(a.meter&&own(notes,a.meter)){
  const [title,details]=notes[a.meter],bar=el.querySelector('[role=meter]');
  return caption(title,details,[['Current',range(bar?.getAttribute('aria-valuenow'),bar?.getAttribute('aria-valuemax'))]]);
 }
 if(['phase','climate'].includes(el.id)){
  const c=realmClimate(s);
  return caption(el.id==='climate'?'Weather and seasons':'Realm clock',el.id==='climate'?'Conditions change with the season and local weather.':'The realm clock drives daylight, work, and resource growth.',
   [['Season',c.season+' · day '+c.day+' of '+c.length],['Weather',c.weather],['Temperature',c.temperature+'°C'],['Current time',context.clock]]);
 }
 if(el.id==='region')return caption('Current region','Your location and the settlement or wilderness around you.',[['Region',el.textContent.trim()]]);
 if(el.id==='heroTitle'||el.id==='heroLevel')return caption(p.name??'Wayfarer','Your character in this realm.',[['Level',1+Math.floor((p.xp??0)/50)],['Experience',p.xp??0]]);
 if(el.id==='zoomLabel')return caption('Map view','The map changes detail with zoom. Scroll or use the arrow keys.',[['Current',el.textContent.trim()]]);
 const field=a.ruleKey??el.querySelector('[name]')?.name??el.name;
 if(a.ruleSearch&&own(REALM_OPTIONS,field)){
  const r=REALM_OPTIONS[field],v=el.querySelector('[name]')??el;
  return caption(r.label,r.description,[['Current',v.value??realmOption(s,field)],['Default',r.default],['Range',r.min+' to '+r.max]]);
 }
 const ability=a.special??a.stat??a.statTip??a.spell;
 if(ability){
  const key=el.querySelector("kbd")?.textContent;
  return withRows(describeRealmAbility(s,ability,p),["Shortcut",a.special&&key?"Shift+"+key:null],["Status",a.cooling==="true"?"Recovering":null]);
 }
 if(a.touchAction==='h'||a.touchAction==='r')return describeRealmAbility(s,a.touchAction==='h'?'heal':'shield',p);
 if(a.rshopItem){
  const base=itemCard(s,p,a.rshopItem);
  return withRows(base,['At this counter',el.querySelector('.shop-stack-count')?.textContent],
   ['Price',el.querySelector('small')?.textContent]);
 }
 if(section==='inventory'&&id){
  const [kind,...split]=id.split(':'),key=split.join(':');
  if(kind==='gear'||kind==='part'){
   const g=own(kind==='gear'?p.gearItems:p.gearParts,key);
   return g?itemCard(s,p,g.kind,g):null;
  }
  return itemCard(s,p,kind==='rune'?'rune:'+key:key);
 }
 if(section==='recipe'||act==='industry'&&a.item)return recipeCard(s,p,a.item??id);
 if(section==='build'||act==='placement')return describeRealmBuilding(s,a.type??id);
 if(['road','wall'].includes(act)&&['dirt','wood','stone'].includes(a.kind)){
  const labor=a.kind==='stone'?4:2.5,material=a.kind==='dirt'?'Labor only':a.kind==='wood'?'1 wood':'1 stone';
  return caption(display(a.kind)+' '+act,a.kind==='dirt'?'Choose dry ground for this route.':act==='road'?'This route can include eligible bridge crossings.':'Place along a clear boundary, leaving a gate for paths.',
   [['Per segment',material],['Work per segment','~'+number(labor/Math.max(.025,realmOption(s,'workSpeed'))/REALM_PLAY_RATE)+' sec of active work']]);
 }

 if(section==='spellbook')return describeRealmAbility(s,id,p);
 if(['storage','forgeParts'].includes(section))return itemCard(s,p,id);
 if(section==='quests'){
  const q=own(p.quests,id);
  return q?caption(q.name,q.description??(q.kind==='supplies'?'Bring '+q.qty+' '+display(q.item)+'.':q.kind==='hunt'?'Defeat the foe at the marked location.':'Visit the marked survey point.'),[['Status',display(q.state)],['Distance',q.target?number(distance(q.target,p))+' tiles':null]]):
   caption(t,'An exploration lead to a nearby settlement.');
 }
 const gear=own(p.gearItems,a.gear)||(act==='gearUnequip'?own(p.gearItems,p.gearEquipped?.[a.slot]):null);
 if(gear)return withRows(itemCard(s,p,gear.kind,gear),['Action',own(actionHelp,act)]);
 const personId=['converse','residentService','party','assign','npcQuest'].includes(act)?id:null;
 const npc=own(s.people,personId);
 if(npc)return personCard(s,p,npc);
 const building=own(s.buildings,id);
 if(building&&['upgrade','building','viewBuilding','muster','zoning'].includes(act))return describeRealmBuilding(s,building.type,building);
 const item=a.item??(a.part?'part:'+a.part:null)??(a.rune?'rune:'+a.rune:null)??(act==='gearCommission'?a.kind:null)??(act==='deploy'?'ballista':null);
 if(item)return withRows(itemCard(s,p,item),['Action',own(actionHelp,act)]);
 if(el.classList.contains('loot-card')){
  const btn=el.querySelector('[data-act][data-item],[data-tip-id],[data-gear],[data-part],[data-rune]');
  const precise=btn&&realmControlCard(s,p,btn,context);if(precise)return precise;
 }
 if(el.classList.contains('rpg-balance'))return itemCard(s,p,'gold');
 const native=a.tipNative,child=el.querySelector('.dim,small')?.textContent.trim();
 const orders={charge:'Advance and engage nearby enemies.',hold:'Hold this position.',follow:'Follow the player in formation.'};
 const kindHelp={melee:'Select close-combat troops.',ranged:'Select bow and crossbow troops.',magic:'Select spellcasters.'};
 const description=own(buttonHelp,el.id)??own(actionHelp,act)??own(actionHelp,a.rshopCommand)??own(actionHelp,a.touchAction)??own(orders,a.order)??own(kindHelp,a.kind)??native??child;
 const hotkey=el.querySelector('kbd')?.textContent;
 if(description&&t)return caption(t,description,[['Shortcut',hotkey],['State',el.disabled?'Unavailable':null]]);
 return null;
}
function personCard(s,p,n){
 const rank=n.royalCrown||n.royalTitle?'King':n.royalDeputy?'Stand-in king':isCivicCaptain(n)?'Captain':null;
 const party=n.party===p.role?'Your companion':n.event?'On an expedition':n.adventurer?'Tavern adventurer':n.watch||n.unit?'Town guard':n.advisor?'Settlement advisor':null;
 const work=s.buildings?.[n.job];
 return caption(n.name??'Resident',party??(n.child?'A child who stays close to their family.':n.settled?'A resident you can speak with.':'A visitor in the area.'),
  [['Gender',realmGender(s,n)??'Genderless'],['Level',s.royalRealms===1&&n.settled?civicRankLevel(n)+' / 10':null],['Rank',rank],['Work',work?display(work.type):null],['Duty',party],['Health',range(number(n.hp),n.maxHp)],['Favor',residentFavor(p,n)+' / 100'],['Equipment',n.weapon?display(n.weapon):n.watch?.issued?display(n.watch.issued):null]]);
}
function groundCard(s,x,y){
 const t=terrain(s,x,y),b=REALM_BIOMES[realmBiomeAt(s,x,y)],road=roadAt(s,x,y),tier=roadTier(s,x,y);
 const desc={grass:'Open land suitable for travel and building where flat.',forest:'Wooded ground with trees and forage.',hill:'Higher, sloping ground. A foundation may need leveling.',peak:'Steep high ground. It is not a build site.',sand:'Loose shoreline soil.',river:'A river channel that can carry water.',ocean:'The sea. Tides change its level.'};
 return caption(tier?display(road??tier)+' '+(tier==='foot'?'path':'road'):b?.name??display(t),tier?
  'A traveled route. Built roads and adequate bridges provide easier travel.':desc[t],
  [['Terrain',display(t)],['Location',x+', '+y],['Ground height',number(groundHeight(s,x+.5,y+.5),2)],['Road class',tier?display(tier):null]]);
}
export function realmWorldCard(s,p,o,tile,{resourceNodeAt}){
 if(!o){
  const x=Math.floor(tile.x),y=Math.floor(tile.y),b=roomAt(s,tile.x,tile.y);
  if(b){const card=describeRealmBuilding(s,b.type,b);return card?{...card,key:'building:'+b.id}:null;}
  return {...groundCard(s,x,y),key:'terrain:'+x+','+y};
 }
 const {sel,id}=o,b=own(s.buildings,id);
 let card;
 if(sel==='building')card=describeRealmBuilding(s,b?.type??o.type,b);
 if(sel==='door'){
  const condition=b?.door?.hp!=null?b.door.hp<=0?'Broken':b.door.locked?'Locked':b.door.open?'Open':'Closed':null;
  card=caption(display(b?.type??'Building')+' door',condition==='Locked'?'Knock, use a lockpick, or break it down.':'Interact to open or close this entrance.',
   [['State',condition],['Door health',number(b?.door?.hp)],['Building',b?display(b.type):null]]);
 }
 if(sel==='person')card=personCard(s,p,own(s.people,id)??o);
 if(sel==='partner'||sel==='hero'){
  const n=own(s.players,o.role)??o;
  card=caption(n.name??'Wayfarer',sel==='hero'?'Your character.':'Another player in this realm.',
   [['Health',range(number(n.hp),realmOption(s,'heroHealth'))],['Weapon',n.weapon?display(n.weapon):null],['Armor',n.armor?display(n.armor):null]]);
 }
 if(sel==='project'){
  const q=workSite(s,id)??o,raw=own(s.construction,id),cardBuilding=raw?.type?describeRealmBuilding(s,raw.type,raw):null;
  card=cardBuilding??caption(q.label??o.label??'Work site','Supply the materials and complete the work on site.',
   [['Status',q.state],['Required',quantities(q.required)||'Labor only'],['Delivered',quantities(q.materials)||'None'],
    ['Labor',Number.isFinite(q.labor)?number(q.work??0)+' / '+q.labor:null],
    ['Time remaining',q.labor!=null?'~'+number(Math.max(0,q.labor-(q.work??0))/Math.max(.025,realmOption(s,'workSpeed'))/REALM_PLAY_RATE)+' sec of work':null]]);
 }
 if(sel==='node'){
  const x=Math.floor(o.x),y=Math.floor(o.y),q=resourceNodeAt(s,x,y),k=o.kind==='water'?'water':q?.kind??o.kind??nodeAt(s,x,y);
  if(k==='water'||k==='spring'){
   const water=waterHarvestInfo(s,x,y),labels={spring:'Spring',river:'River water',sea:'Seawater',pool:'Water pool'};
   const desc=water.draws?'Draw one bucket at a time. Each bucket removes 0.1 from this supply.':'Dry. There is nothing to draw until water returns.';
   return {...caption(labels[water.type],desc,[['Water available',water.amount.toFixed(1)],['Draws left',water.draws]]),key:'node:'+id};
  }
  const species=own(REALM_FLORA,q?.species),desc={grass:'Cut by hand for one fiber. Take the last fiber to clear the clump. Partly cut grass can regrow on dry ground.',
   tree:'Gather wood. Leave the stump to regrow; uproot it to clear the ground.',stump:'Leave it in place to regrow if its roots survived.',sapling:'A young tree. Leave it to grow.',
   bush:'Pick the food first, then gather the stems for fiber.',stone:'Gather stone or mineral material from this deposit.',
   spring:'Collect water while the source has a supply.',water:'Collect water if there is enough here.'};
  card=caption(species?.name??display(q?.deposit??k),desc[k]??'A wild resource.',
   [['Available',Number.isFinite(q?.amount)?range(q.amount,q.cap):['water','spring'].includes(k)?waterAt(s,x,y):null],
    ['Food',q?.food],['Fiber',k==='grass'?q?.amount:q?.fiber],['Yield',q?.deposit?display(q.deposit):null],
    ['Growth',q?.growth!=null?Math.round(q.growth*100)+'%':null]]);
 }
 if(sel==='corpse'){
  const d=own(s.drops,id)??o;
  card=caption(d.corpse?.name??'Remains','Open the body to loot, harvest, or carry it. A handcart holds three bodies. A carcass is gone when all its contents are taken.',
   [['Loot',quantities(d.pack)||null],['Meat',d.corpse?.meat>0?d.corpse.meat:null]]);
 }
 if(sel==='enemy'){
  const n=own(s.foes,id)??o,name=n.creature??o.label??'Hostile';
  const hints=[[/Chieftain/i,'A spellcaster who leads foragers and can rally rival warband survivors.'],[/Goblin/i,'Quick and lightly built. Nearby allies may answer a shout.'],[/Orc/i,'A strong fighter. Nearby warband members can rally to it.'],
   [/ooze/i,'Attacks on contact and can absorb another ooze it defeats.'],[/raptor/i,'Often moves and hunts in a group.']];
  card=caption(name,hints.find(([re])=>re.test(name))?.[1]??'A hostile creature. Watch its movement before engaging.',[['Gender',realmGender(s,n)??'Genderless'],['Health',range(number(n.hp),number(n.maxHp))],['Level',hostileLevel(n)+' / 10'],
   ['Rank',hostileVeteran(n)?n.chieftain?'Veteran chieftain':n.eliteUnder||/Goblin/i.test(name)?'Elite':'Alpha':null],
   ['Fighting style',n.tier===1?'Melee':n.tier===2?'Ranged':n.tier===3?'Magic':null],['Distance',number(distance(p,o))+' tiles']]);
 }
 if(sel==='drop'){
  const drop=own(s.drops,id)??o;
  card=caption('Dropped supplies',canTakeDrop(s,p,drop)?'Gather the supplies if you are within reach.':'These supplies belong to someone else.',[['Contents',quantities(drop.pack)]]);
 }
 if(sel==='ballista')card=itemCard(s,p,'ballista',o.gearItem);
 if(sel==='bed')card=caption('Bed',canUseBed(s,p,o)?'Rest here and let time pass.':'You cannot use this bed. Stay somewhere you have permission.');
 if(sel==='site')card=caption(o.name??o.label??'Settlement','Explore the settlement to discover residents, trade, and quests.',[['Type',display(o.kind)],['Distance',number(distance(p,o))+' tiles']]);
 return card?{...card,key:sel+':'+(id??[o.x,o.y].join(','))}:null;
}
