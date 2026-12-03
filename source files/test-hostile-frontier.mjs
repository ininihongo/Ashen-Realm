import assert from 'node:assert/strict';
import {createRealm,enableDirector,enableHostileFrontier,advanceRealm,applyDirector} from './public/realms/sim.mjs';
import {planEvent} from './public/realms/campaign.mjs';
import {WILD_BEASTS,wildHabitat,scoutWildPacks,wildFoes} from './public/realms/wildlife.mjs';
import {RealmMesh} from './public/realms/render3d.mjs';
import {addActorModel} from './public/realms/assets3d.mjs';
import {distance,setRealmOptions,annexWorld,cellKey,chunkAt,terrain,waterTile} from './public/realms/world.mjs';

const quiet={worldEvents:0,townGrowth:0,raidFrequency:0,diplomacy:0,expeditions:0,visitorRate:0,hazards:0,weatherIntensity:0,warTension:0};
function setup(){
 const s=createRealm(123,3),d=enableDirector(s);
 s.localDialogue=true;assert(enableHostileFrontier(s));assert(!enableHostileFrontier(s));
 assert(setRealmOptions(s,quiet).ok);
 Object.assign(d,{nextCampSeed:1e9,nextPioneers:1e9,nextWildSurvey:1e9,lastSurvey:1e9});
 Object.assign(s.players[2],{x:200,y:200});
 return [s,d];
}
const dt=(s,n=.18)=>advanceRealm(s,n,[]);
function wait(s,ok,max=220){
 for(let i=0;i<max&&!ok();i++)dt(s);
 assert(ok(),'timed out at '+s.time);
}
function flag(s,id,x,y,kind='town',owner=null){
 const t=s.director.towns[id]={id,flag:id,name:id,x,y,kind,faction:kind==='warcamp'?'Broken Tusk':owner?'hero:'+owner:id,
  stage:'established',generated:!owner,roster:[],structures:[id,id+'-store'],nextGrowth:1e9,raidAt:1e9,nextOutpost:1e9,roadPatrolAt:1e9,started:1};
 s.buildings[id]={id,type:'flag',flag:id,x,y,radius:.51,hp:100,generated:!owner,...(owner?{owner}:{}),stock:{}};
 s.buildings[id+'-store']={id:id+'-store',type:'store',flag:id,x:x+3,y:y+2,radius:1.2,hp:100,
  stock:{food:20,water:20,wood:20,stone:10},qualities:{},queue:[]};
 return t;
}
function unit(s,id,x,y,extra={}){
 return {id,name:id,x,y,x0:x,y0:y,hp:100,maxHp:100,stamina:100,mana:100,nextHit:0,pack:{},quality:{},buffs:{},...extra};
}
function raider(s,id,x,y,t){
 const n=s.foes[id]=unit(s,id,x,y,{creature:'Orc raider',warKind:'Orc',camp:t.id,flag:t.flag,tier:1,militia:true});
 t.roster.push(id);return n;
}
function wild(s,id,k,x,y,extra={}){
 return s.foes[id]=unit(s,id,x,y,{creature:WILD_BEASTS[k].label,wild:k,tier:1,den:{x,y},...extra});
}
{
 const [s]=setup(),species=new Set(),models=new Set();
 for(let y=-36;y<=36;y++)for(let x=-36;x<=36;x++){
  const h=wildHabitat(s,x,y);if(h){species.add(h.species);assert.deepEqual(wildHabitat(s,x,y),h);assert(h.size>=2&&h.size<=4);}
 }
 assert.deepEqual([...species].sort(),Object.keys(WILD_BEASTS).sort());
 for(const spec of species){
  const mesh=new RealmMesh();
  addActorModel(mesh,{id:'probe',wild:spec,creature:spec,x:0,y:0,hp:50,aimX:1,aimY:0},0);
  assert(mesh.values.length>150&&mesh.values.every(Number.isFinite));models.add(mesh.values.length);
 }
 assert(models.size>=5,'different creatures get different silhouettes, not only a name change');
 const h=Array.from({length:49},(_,i)=>[i%7-3,Math.floor(i/7)-3]).map(([x,y])=>wildHabitat(s,x,y)).find(Boolean);
 const p={x:h.x-12,y:h.y};
 const survey=(s,p)=>scoutWildPacks(s,p,()=>false,(id,q)=>s.foes[id]=unit(s,id,q.x,q.y));
 survey(s,p);
 const pack=Object.values(s.foes).filter(o=>o.packSite===cellKey(h.cx,h.cy));
 assert(pack.length>=2&&pack.length<=4);assert(pack.every(o=>o.wild===h.species&&distance(o,h)<2));
 const ids=pack.map(o=>o.id);for(const n of pack){n.dead=true;n.hp=0;}
 const copy=structuredClone(s);copy.time+=30;survey(copy,p);
 assert.deepEqual(Object.values(copy.foes).filter(o=>o.packSite===cellKey(h.cx,h.cy)).map(o=>o.id),ids);
 assert(ids.every(id=>copy.foes[id].dead),'a cleared pack does not respawn on reload');
 const [host]=setup();host.seed=391;
 const moved=annexWorld(host,copy);assert(moved.ok,moved.message);
 const imported=Object.values(host.foes).find(o=>o.wild&&o.dead);
 assert(imported&&imported.den.x===h.x+moved.offset.x&&imported.den.y===h.y+moved.offset.y);
 assert.equal(imported.packSite,cellKey(...chunkAt(imported.den.x,imported.den.y)));
}
{
 const [s]=setup(),a=wild(s,'wolf-a','wolf',.5,.5),mate=wild(s,'wolf-b','wolf',.79,.5,{nextHit:1e8});
 const gob=s.foes.gob=unit(s,'gob',1.42,.53,{creature:'Briar goblin',tier:1,nextHit:1e8});
 assert(!wildFoes(a,mate)&&wildFoes(a,gob));
 wait(s,()=>gob.hp<100,18);assert.equal(mate.hp,100,'bite passes its own species without friendly damage');
 delete s.foes.gob;
 const caught=wild(s,'slime','slime',1.27,.5,{nextHit:1e8});
 wait(s,()=>caught.hp<100,30);assert.equal(mate.hp,100);
 delete s.foes.slime;
 const civilian=s.people.c=unit(s,'c',1.28,.52,{nextHit:1e8});
 wait(s,()=>civilian.hp<100,36);assert.equal(mate.hp,100);
}
{
 const [s,d]=setup();
 Object.assign(s.players[2],{x:0,y:0});
 d.nextCampSeed=0;d.nextEvolution=0;
 setRealmOptions(s,{raidFrequency:1});
 wait(s,()=>Object.values(d.towns).some(t=>t.kind==='warcamp'),50);
 const t=Object.values(d.towns).find(t=>t.kind==='warcamp');
 assert.equal(t.stage,'scouting');assert(t.warKind&&t.roster.length>=2);
 assert(!t.flag&&t.structures.length===0);
 const first=t.roster.map(id=>({x:s.foes[id].x,y:s.foes[id].y}));
 assert(first.every(p=>distance(p,t)>14)&&distance(first[0],first[1])<3);
 const loaded=structuredClone(s),ld=loaded.director,lt=ld.towns[t.id];
 wait(loaded,()=>!!lt.flag,620);
 assert(lt.roster.some((id,i)=>distance(loaded.foes[id],first[i])>12));
 const types=ld.journal.filter(e=>e.town===lt.id).map(e=>e.type);
 assert(types.includes('warband.scouted')&&types.indexOf('faction.founders_met')<types.indexOf('goblin.camp_founded'));
 assert(loaded.buildings[lt.flag]?.hp>0);
 wait(loaded,()=>lt.structures.some(id=>loaded.buildings[id]?.type==='store'),1100);
 assert(ld.journal.some(e=>e.type==='town.expanded'&&e.town===lt.id&&e.structure==='store'));
}
{
 const [s,d]=setup();d.nextEvolution=1e9;
 const camp=flag(s,'Tusk',0,0,'warcamp'),town=flag(s,'Port',-8,-5),town2=flag(s,'Mill',13,0);
 const a=raider(s,'raider1',1.6,.5,camp),b=raider(s,'raider2',.65,1.2,camp);
 const trader=s.people.trader=unit(s,'trader',2.43,.51,{flag:town.flag,town:town.id,hp:5});
 const trade=planEvent(s,town,'trade',[trader],{x:town2.x,y:town2.y,town:town2.id,cargo:{wood:7}});
 Object.assign(trade,{stage:'outbound',cargo:{wood:7}});
 const band=planEvent(s,camp,'warband',[a,b],{x:16,y:.5});
 Object.assign(band,{stage:'outbound',cargo:{food:2,water:2}});
 wait(s,()=>d.journal.some(e=>e.type==='warband.intercepted'&&e.target===trade.plan.id),16);
 const copy=structuredClone(s),j=copy.director.journal,cb=copy.director.events[band.plan.id];
 assert.equal(copy.people.trader.hp,5,'contact begins with a telegraph, not abstract damage');
 wait(copy,()=>j.some(e=>e.type==='warband.ambush_resolved'&&e.captured===6),70);
 assert.equal(copy.people.trader.hp,0);
 assert.equal((copy.foes[a.id].pack.wood??0)+(copy.foes[b.id].pack.wood??0),6);
 wait(copy,()=>copy.director.events[trade.plan.id].finished,14);
 assert.equal(Object.values(copy.drops).filter(o=>o.pack.wood).reduce((n,o)=>n+o.pack.wood,0),1,'leftover cart stock drops where its runner fell');
 assert(!cb.intercept);
 // An armed adventuring company is targeted by the same physical proximity rule.
 const fight=s.director.events[trade.plan.id];fight.finished=true;fight.ambushedBy=null;trader.hp=0;
 delete band.intercept;band.nextIntercept=0;
 const x=s.people.x=unit(s,'x',2.3,.51,{flag:town.flag,town:town.id,watch:{issued:'quarterstaff'}});
 const y=s.people.y=unit(s,'y',3,.83,{flag:town.flag,town:town.id,watch:{issued:'quarterstaff'}});
 const adventure=planEvent(s,town,'adventure',[x,y],{x:9,y:.5,foe:'a-monster'});
 adventure.stage='outbound';
 wait(s,()=>d.journal.some(e=>e.type==='warband.intercepted'&&e.target===adventure.plan.id),15);
}
for(const owner of [null,2]){
 const [s,d]=setup();d.nextEvolution=1e9;
 const camp=flag(s,'Tusk',-5,-2,'warcamp'),town=flag(s,owner?'Player Haven':'Milltown',10,1,'town',owner);
 camp.raidAt=0;
 const ally=raider(s,'raider1',-.5,1.5,camp);
 raider(s,'raider2',-.8,1.8,camp);raider(s,'raider3',-1,2,camp);
 // The host may be away. Raids are a settlement event, not a radius around the hero.
 const start={x:ally.x,y:ally.y},depot=s.buildings[town.id+'-store'];
 assert(applyDirector(s,{action:'dmPlan',kind:'raid',town:town.id}).ok);
 const raid=Object.values(d.events).find(e=>e.plan.kind==='raid');
 assert.deepEqual(raid.phaseHistory,['assemble']);assert.equal(raid.plan.destination.town,town.id);
 wait(s,()=>raid.stage==='resolve',450);
 assert(distance(ally,start)>4&&distance(ally,raid.plan.destination)<1.5);assert(depot.stock.food===20);
 wait(s,()=>raid.looted>0,550);
 assert(depot.stock.food<20);assert(raid.cargo.food>0);
}
{
 const [s,d]=setup();d.nextEvolution=1e9;
 const t=flag(s,'Tusk',-7,0,'warcamp'),marketTown=flag(s,'Port',8,-8);
 const a=raider(s,'r1',1,.7,t),b=raider(s,'r2',.6,1.2,t);
 const victim=s.people.runner=unit(s,'runner',1.91,.70,{town:marketTown.id,flag:marketTown.flag,hp:4});
 const key='port-market';
 s.buildings[key]={id:key,type:'market',flag:marketTown.flag,radius:1.2,x:9,y:-6,hp:100,stock:{}};
 const market=s.markets[key]={id:'cart',phase:'outbound',flag:marketTown.flag,runner:victim.id,cargo:{ore:8},staged:{wood:3},errands:{},reserves:{}};
 const e=planEvent(s,t,'warband',[a,b],{x:18,y:.6});Object.assign(e,{stage:'outbound',cargo:{food:2,water:2}});
 wait(s,()=>market.phase==='cancelled',120);
 assert.equal(victim.hp,0);assert.strictEqual(market.runner,null);
 assert.equal((a.pack.ore??0)+(b.pack.ore??0),6);
 assert.equal(Object.values(s.drops).reduce((n,o)=>n+(o.pack.ore??0),0),2);
 assert.equal(Object.values(s.drops).reduce((n,o)=>n+(o.pack.wood??0),0),3);
}
console.log('PASS: seven wild species and distinct models, bounded packs and annex persistence, cross-species aggression without pack friendly fire, marching founders and construction, physical caravan and adventurer encounters with conserved cargo, and physical raids on both NPC and player towns.');
