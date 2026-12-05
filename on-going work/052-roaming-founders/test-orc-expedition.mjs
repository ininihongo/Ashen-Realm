import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=resolve(process.argv[2]??'realms'),load=f=>import(pathToFileURL(resolve(root,f+'.mjs')));
const {createRealm,enableDirector,enableHostileFrontier,enableRetribution,advanceRealm,buildingsOf}=await load('sim');
const {cellKey,chunkAt,terrain,wetPlacementTile,waterAt,resourceNodeAt,setRealmOptions,distance,hash}=await load('world');
function arena(goblins=8,seed=404){
 const s=createRealm(seed,5),d=enableDirector(s,{combat:true});s.localDialogue=true;enableHostileFrontier(s);enableRetribution(s);
 d.nextWildSurvey=d.nextPioneers=d.nextCampSeed=d.nextEvent=d.nextStrategy=1e6;
 for(const p of Object.values(s.players)){p.offline=true;p.x=-1020;p.y=1020;}
 assert(setRealmOptions(s,{hunger:0,thirst:0,worldEvents:0,hazards:0,weatherIntensity:0,foundationTilt:.6,workSpeed:4,constructionCost:.4}).ok);
 const src={x:8.5,y:5.5},band=s.hostileBands={roving:{id:'roving',kind:'orc',x:src.x,y:src.y,members:[],turn:0,moveAt:1e6}};
 function unit(id,dx,dy,kind,extra={}){
  const p={x:src.x+dx,y:src.y+dy};
  return s.foes[id]={id,...p,x0:p.x,y0:p.y,maxHp:kind==='Orc'?64:33,hp:kind==='Orc'?64:33,food:100,water:100,stamina:100,mana:100,nextHit:0,guardUntil:0,
   buffs:{},pack:{wood:7,stone:5,fiber:3},quality:{},stats:{},weapon:kind==='Orc'?'greatclub':'axe',tier:1,creature:kind+' warrior',
   warKind:kind,bandId:'roving',packSite:'original-den:'+kind,...extra};
 }
 const chief=unit('chief',0,0,'Orc',{chieftain:true,advisor:true,bandJob:'chieftain',militia:true});
 unit('escort',.8,1.4,'Orc',{bandJob:'warrior'});unit('scout',-.5,.8,'Orc',{bandJob:'scout'});
 for(let i=0;i<goblins;i++)unit('g'+i,((i%4)-1.5)*.66,1.6+Math.floor(i/4)*.65,'Goblin',{bandJob:'forager'});
 band.roving.members=Object.keys(s.foes);
 for(let y=-10;y<32;y++)for(let x=-10;x<47;x++)s.nodes[cellKey(x,y)]={kind:'clear'};
 for(const [x,y] of [[7,7],[8,9],[7,9],[11,5],[15,5]]) s.nodes[cellKey(x,y)]={kind:'bush',cap:24,amount:24,fiberReserve:5};
 s.nodes['8,8']={kind:'spring',ready:0};
 return {s,d,src,chief,band:band.roving};
}
const steps=(s,total,until=()=>false)=>{
 for(let i=0;i<total&&!until();i++)advanceRealm(s,.4,[]);
};
const noGoblins=arena(5);steps(noGoblins.s,35);
assert(!Object.values(noGoblins.d.towns).some(t=>t.warKind==='Orc'),'five Goblins are not enough');
{
 const {s,d,chief,src,band}=arena(),before=Object.keys(s.foes),waterBefore=waterAt(s,8,8),fruitBefore=resourceNodeAt(s,7,7).food;
 assert(waterBefore>0&&fruitBefore>0);
 advanceRealm(s,.2,[]);
 const t=Object.values(d.towns).find(t=>t.warKind==='Orc');
 assert(t?.expeditionBand===band.id&&t.stage==='scouting'&&!t.flag);
 assert(!Object.keys(s.claims).length,'reserving a survey does not claim land');
 assert.equal(chief.weapon,'spellstaff');assert.equal(chief.tier,3);assert.equal(chief.militia,false);
 assert.deepEqual([chief.x,chief.y],[src.x,src.y]);
 steps(s,14,()=>Object.values(s.foes).some(n=>(n.pack.water??0)>0)&&Object.values(s.foes).some(n=>(n.pack.food??0)>0));
 assert(t.expeditionBand,'supplies were collected on the road, not by an established town');
 assert(Object.values(s.foes).some(n=>(n.pack.water??0)>0),'a Goblin took real fresh water during the journey');
 assert(Object.values(s.foes).some(n=>(n.pack.food??0)>0),'a Goblin gathered real berries during the journey');
 assert(waterAt(s,8,8)<waterBefore,'the pool lost the water put in their packs');
 assert(resourceNodeAt(s,7,7).food<fruitBefore,'carried rations depleted a real bush');
 const couldUseMana=chief.mana;
 const hero=s.players[2];
 Object.assign(hero,{x:chief.x+3,y:chief.y-1.35,offline:false,ghost:false,hp:100,maxHp:100});
 steps(s,12,()=>chief.combatCue?.kind==='magic');
 assert(chief.combatCue?.kind==='magic','on the march, the chief actually casts at a threat');
 assert(chief.mana<couldUseMana);
 assert(!t.flag&&t.stage==='scouting');
 hero.offline=true;
 const restored=structuredClone(s);const resumed=restored.director.towns[t.id];
 steps(restored,190,()=>resumed.flag);
 assert(resumed.flag,'real workers reached, supplied and built the claim banner after save/reload');
 assert(distance(restored.foes.chief,src)>3,'arrival did not relocate or retain the party at old coordinates');
 assert(resumed.roster.every(id=>before.includes(id)&&restored.foes[id].flag===resumed.flag),'the actual party acquired the new banner');
 assert.equal(restored.claims[cellKey(...chunkAt(resumed.x,resumed.y))],resumed.flag);
 assert(restored.foes.escort.militia&&restored.foes.scout.militia&&!restored.foes.chief.militia);
 assert(resumed.roster.filter(id=>id.startsWith('g')).every(id=>!restored.foes[id].militia));
 steps(restored,900,()=>resumed.stage==='established');
 const facilities=buildingsOf(restored,null,resumed.flag).map(b=>b.type);
 assert.equal(resumed.stage,'established','actual camp facilities completed the full settlement loop');
 for(const type of ['flag','store','tent','gatherer','lumber','barracks','market'])assert(facilities.includes(type),type);
}
{
 const {s,d,band}=arena();
 advanceRealm(s,.2,[]);
 const target=Object.values(d.towns).find(t=>t.expeditionBand);
 assert(target);
 const claim=cellKey(...chunkAt(target.x,target.y));s.claims[claim]='another-faction';
 steps(s,8,()=>!d.towns[target.id]);
 assert.equal(s.claims[claim],'another-faction');assert(!band.founding);assert(!s.buildings[target.flag]);
}
{
 let prevented=0;
 for(let seed=400;seed<430;seed++){
  const {s,d,src}=arena(0,seed);
  s.hostileBands={};s.foes={};
  Object.assign(s.players[2],src);
  d.nextCampSeed=0;
  advanceRealm(s,.2,[]);
  for(const t of Object.values(d.towns).filter(t=>t.kind==='warcamp')){
   const former=Math.floor(hash(s.seed,Math.floor(t.x),Math.floor(t.y),638)*6)%3===1;
   if(!former)continue;
   assert.notEqual(t.warKind,'Orc','a generic camp seed cannot spawn a new unqualified Orc chieftain');
   prevented++;
  }
 }
 assert(prevented>0,'fixtures cover seeds that previously produced independent Orc camps');
}
console.log('PASS: Goblin headcount, casting, real finite forage, paused/resumed scouting, physical haul/claim and constructed Hold, Goblin/Orc roles and blocked land safety.');
