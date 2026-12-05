// Seeded wilderness ecology. Coordinates are stable across chart annexes.
import {DAY,realmCalendarTime,SIDE,cellKey,chunkAt,terrain,hash,distance,sitesFor,wetPlacementTile,sameRealmLand,realmLocalCoordinates} from './world.mjs';

export const WILD_BEASTS=Object.freeze({
 wolf:{label:'Ash wolf',shape:'hound',color:'#77798c',accent:'#d2bc89',hp:35,damage:7,time:.96,range:1.12,sight:8.2,speed:3.35,loot:{hide:1,food:1}},
 tusker:{label:'Thornback tusker',shape:'tusk',color:'#815c47',accent:'#e6d3a3',hp:58,damage:13,time:1.53,range:1.3,sight:6,speed:2.75,loot:{hide:1,food:2}},
 spider:{label:'Mire silkspinner',shape:'spider',color:'#6a5881',accent:'#d6a9d9',hp:32,damage:8,time:.86,range:1.07,sight:6.7,speed:3.15,loot:{fiber:2}},
 crawler:{label:'Flint-shell crawler',shape:'shell',color:'#819398',accent:'#b9d6c2',hp:72,damage:12,time:1.65,range:1.22,sight:5.8,speed:2.35,loot:{stone:2}},
 slime:{label:'Dross ooze',shape:'ooze',color:'#668f5a',accent:'#c6d784',hp:39,damage:8,time:1.24,range:1.05,sight:5.8,speed:2.45,loot:{fiber:1}},
 manticore:{label:'Cinder manticore',shape:'stinger',color:'#a9624e',accent:'#e5a66f',hp:78,damage:16,time:1.47,range:1.4,sight:8.5,speed:3.0,loot:{hide:2,crystal:1}},
 raptor:{label:'Reed raptor',shape:'raptor',color:'#608284',accent:'#e3b76a',hp:22,damage:5,time:1.04,range:1.08,sight:7.2,speed:3.6,loot:{hide:1,food:1}},
});
// Ooze colors are separate ecologies. A saved old dross ooze is green.
export const OOZE_PROFILES=Object.freeze({
 green:{label:'Green ooze',shape:'ooze',color:'#739b54',accent:'#c5de7f',hp:31,damage:7,time:1.32,speed:1.48,line:'melee',fire:1.55,melee:1,loot:{fiber:1}},
 orange:{label:'Orange ooze',shape:'ooze',color:'#bd6b31',accent:'#ffc36c',hp:40,damage:11,time:1.45,speed:1.54,line:'ranged',fire:1,melee:1,loot:{fiber:1}},
 red:{label:'Red ooze',shape:'ooze',color:'#a84942',accent:'#ffa185',hp:62,damage:23,time:.94,speed:2.25,line:'melee',fire:1.20,melee:1,loot:{fiber:2}},
 blue:{label:'Blue ooze',shape:'ooze',color:'#488fb4',accent:'#9de9f7',hp:23,damage:21,time:1.70,speed:1.72,line:'ranged',fire:0,melee:1.65,loot:{fiber:1}}
});
export const oozeType=n=>n?.wild==='slime'?(Object.hasOwn(OOZE_PROFILES,n.oozeColor)?OOZE_PROFILES[n.oozeColor]:OOZE_PROFILES.green):null;
export const oozeMass=n=>1+Math.min(8,Math.max(0,n?.oozeAbsorbed??0))*.055;
export const oozeStrength=n=>1+Math.min(8,Math.max(0,n?.oozeAbsorbed??0))*.075;
export function oozeTint(hex,n){
 const dark=Math.min(.35,(Number.isFinite(n?.oozeAbsorbed)?n.oozeAbsorbed:0)*.04);
 if(dark<=0)return hex;
 return '#'+[1,3,5].map(i=>Math.round(parseInt(hex.slice(i,i+2),16)*(1-dark)+21*dark).toString(16).padStart(2,'0')).join('');
}
export function configureOoze(s,n,color='green'){
 if(!Object.hasOwn(OOZE_PROFILES,color))color='green';
 const q=OOZE_PROFILES[color];
 return Object.assign(n,{wild:'slime',oozeColor:color,oozeAbsorbed:0,creature:q.label,hp:q.hp,maxHp:q.hp,
  food:100,water:100,stamina:100,nextHit:0});
}
const wildBiomes={forest:['wolf','tusker','spider','raptor','orc','goblin'],
 grass:['wolf','tusker','raptor','green','red','orc','goblin'],
 hill:['wolf','crawler','manticore','orc','orange','hobgoblin'],
 peak:['crawler','manticore','red'],sand:['crawler','green','orange','raptor','goblin'],
 river:['blue','blue','raptor']};
export const HOSTILE_GROUP_RANGES=Object.freeze({
 wolf:[2,5],tusker:[2,4],spider:[3,6],crawler:[2,5],manticore:[1,3],raptor:[2,9],
 green:[5,9],orange:[3,6],red:[1,3],blue:[3,6],
 orc:[3,5],goblin:[6,11],hobgoblin:[3,5],raid:[3,6],war:[4,10]
});
export const WAR_KIN=Object.freeze({
 Orc:{hp:64,speed:.86,melee:16,ranged:15,recovery:1.24,bowRecovery:1.52,formerHp:56},
 Goblin:{hp:33,speed:1.17,melee:6,ranged:8,recovery:.88,bowRecovery:1.24,formerHp:42}
});
export function smartHostileKin(n){
 if(n?.warKind==='Orc'||n?.warKind==='Goblin')return n.warKind;
 if(n?.warKind)return null;
 return /^Orc\b/.test(n?.creature??'')?'Orc':/^(?:Briar )?Goblin\b/i.test(n?.creature??'')?'Goblin':null;
}
// A chieftain commands and casts; the militia roster contains soldiers,
 // never the band’s chief. Existing saves are normalized in the sim ticks.
export function equipOrcChieftain(n){
 if(!n?.chieftain||smartHostileKin(n)!=='Orc')return false;
 n.tier=3;n.weapon='spellstaff';n.militia=false;
 return true;
}
const packCount=224,wildPacksPerSurvey=2,wildSpawnAudits=new WeakMap(),bandCircles=new WeakMap();
const wildNameSeed=k=>[...k].reduce((n,a)=>Math.imul(n,31)+a.charCodeAt(0),41);
export function seededHostileSize(seed,x,y,kind,salt=0){
 const [min,max]=HOSTILE_GROUP_RANGES[kind]??[2,5];
 return min+Math.min(max-min,Math.floor(hash(seed,x,y,999+wildNameSeed(kind)+salt)*(max-min+1)));
}
export const wildType=n=>oozeType(n)??(n?.wild&&Object.hasOwn(WILD_BEASTS,n.wild)?WILD_BEASTS[n.wild]:null);
export const wildFoes=(a,b)=>a!==b&&(!!oozeType(a)||!!oozeType(b)||((!!wildType(a)||!!wildType(b))&&a.wild!==b.wild));
export const wildWeapon=beast=>({damage:beast.damage,time:beast.time,line:'melee',stat:'strength',range:beast.range});
export function wildHabitat(s,cx,cy){
 const ox=cx*SIDE,oy=cy*SIDE,h=realmLocalCoordinates(s,ox,oy),[a,b]=chunkAt(h.x,h.y);
 if(Math.abs(a)+Math.abs(b)<2||sitesFor(s,cx,cy,s.settlementGen)||hash(h.seed,a,b,995)<.65)return null;
 const x=ox+4.5+Math.floor(hash(h.seed,a,b,996)*7),y=oy+4.5+Math.floor(hash(h.seed,a,b,997)*7);
 const biome=terrain(s,x,y);
 const coast=biome==='sand'&&[[0,-3],[0,3],[-3,0],[3,0]].some(([u,v])=>terrain(s,x+u,y+v)==='ocean');
 const types=coast?[...wildBiomes.sand,'blue','blue']:wildBiomes[biome];
 if(!types)return null;
 const species=types[Math.floor(hash(h.seed,a,b,998)*types.length)];
 const primary=seededHostileSize(h.seed,a,b,species);
 const mixed=species==='orc'&&hash(h.seed,a,b,1002)<.46;
 const goblins=mixed?seededHostileSize(h.seed,a,b,'goblin',17):0;
 const [min,max]=HOSTILE_GROUP_RANGES[species], [gMin,gMax]=HOSTILE_GROUP_RANGES.goblin;
 return {x,y,cx,cy,species,size:primary+goblins,min:min+(mixed?gMin:0),max:max+(mixed?gMax:0),primary,goblins,
  phase:hash(h.seed,a,b,1000)*2*Math.PI,chief:species==='orc'&&hash(h.seed,a,b,1001)<.42};
}
export function scoutWildPacks(s,p,blocked,spawn){
 const [cx,cy]=chunkAt(p.x,p.y),at=cellKey(cx,cy),prev=wildSpawnAudits.get(p);
 if(prev?.pos===at&&s.time<prev.next)return;
 wildSpawnAudits.set(p,{pos:at,next:s.time+4});
 const fauna=Object.values(s.foes).filter(n=>wildType(n)||n.bandId);
 const bands=s.hostileBands??={},occupied=new Map();
 let live=0;
 for(const n of fauna){
  if(!n.dead&&n.hp>0)live++;
  if(!n.packSite)continue;
  let group=occupied.get(n.packSite);
  if(!group)occupied.set(n.packSite,group=[]);
  if(n.dead&&!Number.isFinite(n.wildFellDay))n.wildFellDay=realmCalendarTime(s)/DAY;
  group.push(n);
 }
 if(live>=packCount)return;
 const now=realmCalendarTime(s)/DAY;
 let found=0;
 for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
  const h=wildHabitat(s,cx+dx,cy+dy);
  if(!h||distance(p,h)<11||distance(p,h)>29||s.claims[cellKey(h.cx,h.cy)])continue;
  const site=cellKey(h.cx,h.cy),id='wild:'+site,prior=occupied.get(site);
  if(prior?.some(n=>!n.dead||now-(n.wildFellDay??now)<6)||bands[id]?.members.some(key=>s.foes[key]?.hp>0))continue;
  if(bands[id]?.settled||prior?.some(n=>n.camp))continue;
  if(prior?.length&&Object.values(s.players).some(a=>!a.offline&&distance(a,h)<11))continue;
  const spots=[];
  // Try a deterministic fan of nearby legal locations. Do not shrink the
  // seeded group just because some of its first positions fall in a river.
  for(let i=0;i<72&&spots.length<h.size;i++){
   const a=h.phase+i*2.399963229728653,r=1.10+Math.sqrt(i)*.72;
   const q={x:h.x+Math.cos(a)*r,y:h.y+Math.sin(a)*r};
   if(sameRealmLand(s,h,q)&&!wetPlacementTile(s,q.x,q.y)&&!blocked(s,q.x,q.y)&&
      !s.claims[cellKey(...chunkAt(q.x,q.y))]&&spots.every(t=>distance(t,q)>.78))spots.push(q);
  }
  if(spots.length!==h.size||live+spots.length>packCount)continue;
  if(prior)for(const old of prior)delete s.foes[old.id];
  const band=bands[id]={id,kind:h.species,min:h.min,max:h.max,seededSize:h.size,members:[],x:h.x,y:h.y,turn:0,moveAt:s.time+.6,...(h.goblins?{mixed:true}:{})};
  for(const [i,q] of spots.entries()){
   const key=id+':'+i,n=spawn(key,q);
   const kin=i>=h.primary&&h.goblins?'Goblin':{orc:'Orc',goblin:'Goblin',hobgoblin:'Hobgoblin'}[h.species],beast=WILD_BEASTS[h.species];
   Object.assign(n,{bandId:id,packSite:site,den:{x:h.x,y:h.y},wanderAt:s.time+1+i*.22});
   if(kin){
    const chief=kin==='Orc'&&h.chief&&i===0,job=chief?'chieftain':i%3===1?'forager':i%3===2?'scout':'warrior';
    Object.assign(n,{warKind:kin,creature:kin+' '+job,chieftain:chief,advisor:chief,bandJob:job,
     hp:WAR_KIN[kin]?.hp??49,maxHp:WAR_KIN[kin]?.hp??49,
     tier:job==='scout'?2:1,weapon:job==='scout'?'bow':kin==='Orc'?'greatclub':'axe'});
    if(chief)equipOrcChieftain(n);
   }else if(beast)Object.assign(n,{wild:h.species,creature:beast.label,hp:beast.hp,maxHp:beast.hp});
   else configureOoze(s,n,h.species);
   band.members.push(key);
  }
  live+=spots.length;if(++found>=wildPacksPerSurvey)return;
 }
}
// Only independent roaming parties can merge. Camp and campaign allegiance
// belongs to the diplomacy system; a neighboring rival is not a recruit.
export function mergeWildWarbands(s,orc,goblin){
 const table=s.hostileBands,lead=table?.[orc.bandId],tail=table?.[goblin.bandId];
 if(!lead||!tail||lead===tail||lead.kind!=='orc'||tail.kind!=='goblin'||lead.mixed||
    lead.settled||tail.settled||lead.mergedInto||tail.mergedInto||
    distance(orc,goblin)>6.5||!sameRealmLand(s,orc,goblin))return false;
 const units=band=>band.members.map(id=>s.foes[id]).filter(n=>n?.hp>0&&!n.dead);
 const a=units(lead),b=units(tail),free=n=>!n.camp&&!n.flag&&!n.event&&!n.frontierNeed&&!n.battleRally&&!n.combat;
 if(!a.length||!b.length||a.length+b.length>16||a.some(n=>!free(n))||b.some(n=>!free(n)||distance(n,orc)>14))return false;
 for(const n of b){n.bandId=lead.id;lead.members.push(n.id);}
 // Keep the old den and roster as the respawn anchor for the original pack.
 lead.mixed=true;lead.min=HOSTILE_GROUP_RANGES.orc[0]+HOSTILE_GROUP_RANGES.goblin[0];
 lead.max=HOSTILE_GROUP_RANGES.orc[1]+HOSTILE_GROUP_RANGES.goblin[1];
 tail.mergedInto=lead.id;
 return true;
}
const WAR_BAND_INFLUENCE=23,WAR_BAND_BOUNDS=33,WAR_BAND_PATIENCE=58,GOBLIN_MORALE_LOSSES=2;
const bandActor=n=>n?.hp>0&&!n.dead&&!n.camp&&!n.flag&&!n.event&&!!smartHostileKin(n);
function roamingBand(s,n){
 const band=n?.bandId&&s.hostileBands?.[n.bandId];
 return band&&!band.settled&&!band.mergedInto&&['orc','goblin'].includes(band.kind)?band:null;
}
function bandMembers(s,band){
 return [...new Set(band.members??[])].map(id=>s.foes[id])
  .filter(n=>bandActor(n)&&n.bandId===band.id);
}
function bandChief(s,band,members=bandMembers(s,band)){
 return members.find(n=>n.id===band.leader&&n.chieftain&&smartHostileKin(n)==='Orc')??
  members.find(n=>n.chieftain&&smartHostileKin(n)==='Orc')??null;
}
// This check is used by damage, targeting, and friendly fire, rather than
// running a separate combat model or deciding a result at range.
export function rivalWildWarbands(s,a,b){
 if(!a?.bandId||!b?.bandId||a.bandId===b.bandId||a.camp||b.camp||a.flag||b.flag||a.event||b.event)return false;
 const from=roamingBand(s,a),to=roamingBand(s,b);
 return !!(from&&to&&from.clash?.other===to.id&&to.clash?.other===from.id);
}
function endBandClash(s,band,pause=14){
 const other=s.hostileBands?.[band.clash?.other];
 if(other?.clash?.other===band.id){delete other.clash;other.parleyUntil=s.time+pause;}
 delete band.clash;band.parleyUntil=s.time+pause;
}
function crownBandOrc(band,n){
 band.leader=n.id;band.kind='orc';
 Object.assign(n,{chieftain:true,advisor:true,bandJob:'chieftain',orcJob:'chieftain',creature:'Orc chieftain'});
 equipOrcChieftain(n);
}
function takeBandSurvivors(s,winner,loser,chief){
 const incoming=bandMembers(s,loser),retinue=bandMembers(s,winner);
 endBandClash(s,loser);endBandClash(s,winner);
 loser.mergedInto=winner.id;
 // Keep each old den's original roster and each actor's packSite so save
 // reload and revisiting the old den can never respawn living members.
 for(const n of incoming){
  if(n!==chief&&n.chieftain){
   Object.assign(n,{chieftain:false,advisor:false,bandJob:'warrior',orcJob:'warrior',creature:'Orc warrior',tier:1,weapon:'greatclub'});
  }
  if(!(winner.members??=[]).includes(n.id))winner.members.push(n.id);
  n.bandId=winner.id;delete n.battleRally;delete n.battleRetreat;
 }
 const kin=new Set([...retinue,...incoming].map(smartHostileKin));
 if(kin.size>1)winner.mixed=true;
 if(chief)crownBandOrc(winner,chief);
}
function bannerWords(s,n,message,log){
 if(Object.values(s.players??{}).some(p=>!p.offline&&!p.ghost&&p.hp>0&&distance(p,n)<21))log(message);
}
// Called only by real damage. For succession a grown/settled camp is
// deliberately excluded: those factions have their own established rules.
export function wildBandDamage(s,source,target,lethal,log=()=>{}){
 if(!target?.bandId||!source?.id)return;
 const attacker=s.foes[source.id];
 if(!bandActor(attacker))return;
 const losing=roamingBand(s,target);
 if(!losing)return;
 if(rivalWildWarbands(s,attacker,target)){
  losing.clash.lastHit=s.time;
  s.hostileBands[attacker.bandId].clash.lastHit=s.time;
  // Count only real Goblin casualties inflicted by this rival in this clash.
  // Hunger, unrelated battles, and losses before issuing the challenge do not count.
  if(lethal&&losing.kind==='goblin'&&smartHostileKin(target)==='Goblin'){
   losing.clash.goblinLosses=Math.min(GOBLIN_MORALE_LOSSES,(losing.clash.goblinLosses??0)+1);
  }
 }
 if(!lethal||!target.chieftain||smartHostileKin(target)!=='Orc'||target.camp||target.flag||target.event)return;
 const winning=roamingBand(s,attacker);
 const kin=smartHostileKin(attacker);
 const members=bandMembers(s,losing);
 endBandClash(s,losing,24);
 if(kin==='Orc'){
  if(winning&&winning!==losing&&bandChief(s,winning)===attacker){
   takeBandSurvivors(s,winning,losing,attacker);
  }else{
   // A regular Orc is the chief of the party they won, not their old
   // party. No other chief is removed and no followers appear at a camp.
   if(winning&&winning!==losing)winning.members=winning.members.filter(id=>id!==attacker.id);
   if(!(losing.members??=[]).includes(attacker.id))losing.members.push(attacker.id);
   attacker.bandId=losing.id;
   if(new Set([...members,attacker].map(smartHostileKin)).size>1)losing.mixed=true;
   delete attacker.battleRally;delete attacker.battleRetreat;
   crownBandOrc(losing,attacker);
  }
  bannerWords(s,target,'An Orc took command after killing the chieftain.',log);
  return;
 }
 if(kin==='Goblin'){
  const candidates=members.filter(n=>smartHostileKin(n)==='Orc').sort((a,b)=>a.id.localeCompare(b.id));
  if(candidates.length){
   const local=realmLocalCoordinates(s,target.x,target.y);
   const pick=Math.floor(hash(local.seed,Math.floor(local.x),Math.floor(local.y),
    17411+wildNameSeed(target.id)+wildNameSeed(attacker.id))*candidates.length);
   crownBandOrc(losing,candidates[pick]);
   bannerWords(s,target,'A Goblin slew the chief. Another Orc took command.',log);
  }else{
   delete losing.leader;
   bannerWords(s,target,'The chieftain fell. No Orc remained to take command.',log);
  }
 }
}
function closestBandPair(s,a,b){
 // Use the actual member positions to detect separated columns. At most
 // the occupants of these two present bands are examined.
 let near=null,best=Infinity;
 for(const n of a)for(const o of b){
  if((n.inside??null)!==(o.inside??null))continue;
  const dx=n.x-o.x,dy=n.y-o.y,gap=dx*dx+dy*dy;
  if(gap<best&&sameRealmLand(s,n,o)){near=[n,o];best=gap;}
 }
 return near&&{a:near[0],b:near[1],gap:Math.sqrt(best)};
}
function bandVitality(units){
 return units.reduce((sum,n)=>sum+(smartHostileKin(n)==='Orc'?1.4:1)*
  Math.max(.25,Math.min(1,n.hp/Math.max(1,n.maxHp??n.hp))),0);
}
function viableSubmission(s,loserBand,loser,winner,chief){
 const state=loserBand.clash;
 if(!loser.length||!winner.length)return false;
 // Goblins can yield to a nearby living chief before losing a majority.
 // Orc-led rivals still use the older strength/attrition rules.
 if(loserBand.kind==='goblin'&&state.goblinLosses>=GOBLIN_MORALE_LOSSES&&
    loser.every(n=>smartHostileKin(n)==='Goblin')&&
    loser.some(n=>distance(n,chief)<=12&&sameRealmLand(s,chief,n)))return true;
 if(winner.length<=loser.length)return false;
 const losses=loser.length<=1||loser.length<=Math.floor(state.initial*.55);
 return losses&&bandVitality(loser)*1.28<=bandVitality(winner);
}
function impressedByWarband(s,chief,retinue,peer){
 // Only unled wilderness parties volunteer. A rival chief never abandons
 // command, and settlement/campaign membership isn't admitted to this system.
 if(peer.chief||peer.units.some(n=>n.combat||n.battleRally?.until>s.time))return false;
 const size=retinue.length,small=peer.units.length;
 if(size<6||size<2*small||size-small<4)return false;
 const advantage=bandVitality(retinue)/bandVitality(peer.units);
 if(advantage<1.6)return false;
 const kind=peer.band.kind;
 const chance=Math.min(.9,(kind==='goblin'?.55:.40)+(advantage-1.6)*.16);
 // Once per pairing, not a new roll each simulation tick or after a reload.
 const {seed}=realmLocalCoordinates(s,chief.x,chief.y);
 return hash(seed,wildNameSeed(chief.id),wildNameSeed(peer.band.id),17394)<chance;
}
export function advanceWildWarbands(s,nearby,log=()=>{}){
 const bands=s.hostileBands,d=s.director;
 if(!bands||!d||s.time<(d.wildBandAuditAt??0))return;
 d.wildBandAuditAt=s.time+.9;
 const views=new Map();
 for(const band of Object.values(bands)){
  if(band.settled||band.mergedInto||!['orc','goblin'].includes(band.kind))continue;
  const units=bandMembers(s,band);
  if(!units.length){if(band.clash)endBandClash(s,band);continue;}
  const chief=bandChief(s,band,units);
  if(chief){
   const eligible=units.filter(n=>smartHostileKin(n)==='Goblin');
   const ready=eligible.sort((a,b)=>Number(b.bandJob==='forager')-Number(a.bandJob==='forager')||a.id.localeCompare(b.id)).slice(0,2).map(n=>n.id);
   if(ready.join('|')!==band.foragers?.join('|'))band.foragers=ready;
  }else delete band.foragers;
  views.set(band.id,{band,units,chief});
 }
 for(const {band,units,chief} of views.values()){
  if(!band.clash||band.mergedInto)continue;
  const peer=views.get(band.clash.other);
  if(!peer||peer.band.clash?.other!==band.id||peer.band.mergedInto){endBandClash(s,band);continue;}
  if(band.id>peer.band.id)continue;
  const pair=closestBandPair(s,units,peer.units);
  if(!pair||pair.gap>WAR_BAND_BOUNDS||s.time-Math.max(band.clash.started,band.clash.lastHit??0)>WAR_BAND_PATIENCE){
   endBandClash(s,band,24);continue;
  }
  band.clash.x=pair.b.x;band.clash.y=pair.b.y;
  peer.band.clash.x=pair.a.x;peer.band.clash.y=pair.a.y;
  if(pair.gap>6)continue;
  if(chief&&viableSubmission(s,peer.band,peer.units,units,chief)){
   takeBandSurvivors(s,band,peer.band,chief);
   bannerWords(s,chief,'A weakened warband yielded and joined the Orc chief.',log);
  }else if(peer.chief&&viableSubmission(s,band,units,peer.units,peer.chief)){
   takeBandSurvivors(s,peer.band,band,peer.chief);
   bannerWords(s,peer.chief,'A weakened warband yielded and joined the Orc chief.',log);
  }
 }
 for(const {band,units,chief} of views.values()){
  if(!chief||chief.orcChallenge||chief.battleRally?.until>s.time||band.clash||band.mergedInto||(band.parleyUntil??0)>s.time)continue;
  const pick=nearby(chief).filter(n=>bandActor(n)&&n.bandId&&n.bandId!==band.id&&
   distance(chief,n)<=WAR_BAND_INFLUENCE&&sameRealmLand(s,chief,n)).sort((a,b)=>distance(chief,a)-distance(chief,b)||a.id.localeCompare(b.id))
   .find(n=>{const peer=views.get(n.bandId);return peer&&!peer.band.mergedInto&&!peer.band.clash&&(peer.band.parleyUntil??0)<=s.time;});
  if(!pick)continue;
  const peer=views.get(pick.bandId);
  if(impressedByWarband(s,chief,units,peer)){
   takeBandSurvivors(s,band,peer.band,chief);
   // Even a resting party has a meeting point; the recruits walk there.
   band.goal??={x:chief.x,y:chief.y};
   bannerWords(s,chief,`A roaming ${peer.band.kind==='goblin'?'Goblin':'Orc'} band joined the chieftain without a fight.`,log);
   continue;
  }
  band.clash={other:peer.band.id,started:s.time,initial:units.length,x:pick.x,y:pick.y};
  peer.band.clash={other:band.id,started:s.time,initial:peer.units.length,x:chief.x,y:chief.y};
  bannerWords(s,chief,'Rival warbands were drawn to the Orc chieftain.',log);
 }
}
const bandRejoin=new WeakMap();
export function hostileBandWalk(s,n,dt,blocked,walk){
 const band=s.hostileBands?.[n.bandId];if(!band||n.event||n.campDuty||n.camp)return false;
 let memo=bandCircles.get(band);
 if(memo?.time!==s.time){
  const units=band.members.map(id=>s.foes[id]).filter(o=>o?.hp>0&&!o.dead&&!o.camp&&!o.event);
  const lead=units.find(o=>o.id===band.leader&&o.chieftain)??units.find(o=>o.chieftain)??units[0];
  memo={time:s.time,units,lead};bandCircles.set(band,memo);
 }
 const {units,lead}=memo;if(!lead)return false;
 const roving=band.kind==='orc',period=roving?24:10;
 if(!band.clash&&!band.founding&&s.time>=band.moveAt){
  band.turn++;band.moveAt=s.time+period;band.goal=null;
  const cell=realmLocalCoordinates(s,lead.x,lead.y);
  for(let i=0;i<15;i++){
   const a=hash(cell.seed,Math.floor(band.x)+i,Math.floor(band.y)+band.turn,1123)*Math.PI*2;
   const r=(roving?10:3)+hash(cell.seed,i,band.turn+Math.floor(band.x),1124)*(roving?20:7);
   const spot={x:lead.x+Math.cos(a)*r,y:lead.y+Math.sin(a)*r};
   if(distance(spot,band)>(roving?80:28)||wetPlacementTile(s,spot.x,spot.y)||blocked(s,spot.x,spot.y)||
     !sameRealmLand(s,lead,spot)||s.claims[cellKey(...chunkAt(spot.x,spot.y))])continue;
   band.goal=spot;break;
  }
 }
 const goal=band.clash??band.founding??band.goal;
 if(!goal)return false;
 const slot=units.indexOf(n),i=n===lead?0:Math.max(1,slot),angle=i*2.399963229728653,r=i?1.1+Math.sqrt(i)*.64:0;
 const prior=bandRejoin.get(n),gap=distance(n,lead);
 const catchUp=n!==lead&&gap>(prior?.leader===lead&&prior.catching?4.4:8.4);
 bandRejoin.set(n,{leader:lead,catching:catchUp});
 const center=catchUp?lead:goal;
 const local={x:center.x+Math.cos(angle)*r,y:center.y+Math.sin(angle)*r};
 const at=wetPlacementTile(s,local.x,local.y)||blocked(s,local.x,local.y)?center:local;
 if(distance(n,at)>.24){
  const pace=roving?2.45:band.kind==='goblin'?2.65:1.65;
  // Faster Goblins match their Orc leader when marching in place, but
  // can still run at their own speed while catching up or in combat.
  const escort=band.mixed&&n.warKind==='Goblin'&&lead.warKind==='Orc'&&!catchUp;
  walk(s,n,at,dt,pace*(escort?WAR_KIN.Orc.speed/WAR_KIN.Goblin.speed:1));
 }
 return true;
}
export function wildIdle(s,e,dt,blocked,walk){
 if(e.wanderGoal&&s.time<(e.wanderLimit??0)){
  if(!wetPlacementTile(s,e.wanderGoal.x,e.wanderGoal.y)&&distance(e,e.wanderGoal)>.21&&!walk(s,e,e.wanderGoal,dt,1.26))return;
  delete e.wanderGoal;
 }
 if(s.time<(e.wanderAt??0))return;
 const origin=e.den??{x:e.x0,y:e.y0};
 if(!Number.isFinite(origin.x+origin.y))return;
 const period=Math.floor(s.time/6),cell=realmLocalCoordinates(s,origin.x,origin.y);
 e.wanderAt=s.time+5+hash(cell.seed,Math.floor(e.x0),Math.floor(e.y0),1010)*5;
 for(let i=0;i<4;i++){
  const a=hash(cell.seed,Math.floor(e.x0)+i,Math.floor(e.y0),period+1009)*Math.PI*2,r=2+i*.54;
  const q={x:origin.x+Math.cos(a)*r,y:origin.y+Math.sin(a)*r};
  if(wetPlacementTile(s,q.x,q.y)||blocked(s,q.x,q.y)||!sameRealmLand(s,origin,q))continue;
  e.wanderGoal=q;e.wanderLimit=s.time+7;break;
 }
}
