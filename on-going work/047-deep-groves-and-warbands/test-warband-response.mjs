import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const load=name=>import(pathToFileURL(resolve(process.argv[2]??'realms',name+'.mjs')));
const {createRealm,advanceRealm,applyRealm,enableDirector,enableHostileFrontier,setRealmFacing}=await load('sim');
const {wildHabitat,scoutWildPacks,HOSTILE_GROUP_RANGES,WAR_KIN,WILD_BEASTS,mergeWildWarbands}=await load('wildlife');
const {setRealmOptions,cellKey,distance}=await load('world');
function arena(){
 const s=createRealm(91822,5),d=enableDirector(s,{combat:true});
 s.localDialogue=true;enableHostileFrontier(s);
 d.nextWildSurvey=d.nextPioneers=d.nextCampSeed=d.nextEvent=d.nextStrategy=d.nextEvolution=1e6;
 setRealmOptions(s,{hunger:0,thirst:0,hazards:0,worldEvents:0});
 for(const p of Object.values(s.players))p.offline=true;
 for(let y=-16;y<20;y++)for(let x=-16;x<24;x++)s.nodes[cellKey(x,y)]={kind:'clear'};
 return {s,d,p:s.players[2]};
}
function foe(s,id,kind,x,y,extra={}){
 const maxHp=WAR_KIN[kind]?.hp??WILD_BEASTS.raptor.hp;
 return s.foes[id]={id,x,y,x0:x,y0:y,creature:kind==='raptor'?'Reed raptor':kind+' warrior',
  ...(kind==='raptor'?{wild:kind}:{warKind:kind}),hp:maxHp,maxHp,tier:1,dead:false,
  pack:{},stats:{},buffs:{},quality:{},food:100,water:100,stamina:100,mana:100,nextHit:0,...extra};
}
const cries=s=>s.fx.filter(e=>e.k==='rally');
{
 const {s,p,d}=arena();
 Object.assign(p,{x:.5,y:.5,offline:false,bed:false});
 const caller=foe(s,'caller','Orc',5.25,.5,{camp:'friends'});
 const help=foe(s,'cap','Goblin',12,.5,{camp:'friends'});
 for(let i=0;i<12;i++)foe(s,'extra'+i,'Goblin',6+(i%4)*.25,.8+(i%3)*.42,{camp:'friends'});
 const rival=foe(s,'rival','Goblin',11.8,1.1,{camp:'rival',guardUntil:100});
 const far=foe(s,'far','Goblin',23.0,.5,{camp:'friends'});
 d.towns.friends={id:'friends',flag:'f',faction:'orc:friends',x:-60,y:-60,roster:[]};
 d.towns.rival={id:'rival',flag:'r',faction:'Mossfang',x:-63,y:-60,roster:[]};
 const start=help.x;
 advanceRealm(s,.15,[]);
 assert.equal(cries(s).length,1,'one healthy caller, no duplicate choir in crowded pack');
 assert.equal(cries(s)[0].contact,'orc');
 assert(caller.nextBattleCry>0);
 assert(Object.values(s.foes).filter(e=>e.battleRally?.target===p.id).length<=8,'one local tactical call has bounded fan-out');
 assert(!rival.battleRally&&!far.battleRally);
 assert(Object.values(s.foes).filter(e=>e.camp==='friends'&&e!==far).every(e=>e.nextBattleCry>0));
 assert.equal(help.x,start,'already visible allies receive priority over distant responder when crew is full');
}
{
 const {s,p}=arena();
 Object.assign(p,{x:.5,y:.5,offline:false,bed:false});
 const caller=foe(s,'caller','Orc',5.25,.5),ally=foe(s,'ally','Goblin',12,.5);
 const start=ally.x;
 advanceRealm(s,.15,[]);
 assert.equal(cries(s).length,1);
 assert.equal(ally.battleRally?.target,p.id,'ally beyond ordinary sight hears the call');
 assert(ally.x<start&&start-ally.x<.7,'reinforcement walks, without teleporting');
 const save=structuredClone(s);
 advanceRealm(save,.15,[]);
 assert(save.foes.ally.x<ally.x,'response persists in an existing save');
 save.players[2].offline=true;
 advanceRealm(save,.15,[]);
 assert(!save.foes.ally.battleRally,'invalid target releases reinforcement');
 assert(caller.x<5.25);
}
{
 const {s,p}=arena();
 Object.assign(p,{x:.5,y:.5,offline:false,bed:false});setRealmFacing(p,[1,0]);
 const recovering=foe(s,'victim','Goblin',1.37,.5,{guardUntil:s.time+8,aimX:1,aimY:0});
 const ally=foe(s,'hears','Orc',9.4,.5);
 assert(applyRealm(s,2,{action:'attack'}).ok);
 advanceRealm(s,.12,[]);assert.equal(cries(s).length,0,'recovering foe could not issue a sighting');
 advanceRealm(s,.075,[]);
 assert(recovering.hp<recovering.maxHp);
 assert.equal(cries(s).length,1);assert.equal(cries(s)[0].contact,'goblin','actual incoming hit is itself a shout trigger');
 assert.equal(ally.battleRally?.target,p.id);
}
{
 const {s}=arena();
 const a=foe(s,'orc','Orc',3,3,{bandId:'a',chieftain:true,packSite:'0,0'});
 const b=foe(s,'goblin','Goblin',7,3,{bandId:'b',packSite:'1,0'});
 s.hostileBands={a:{id:'a',kind:'orc',members:['orc'],x:3,y:3,moveAt:1e6},b:{id:'b',kind:'goblin',members:['goblin'],x:7,y:3,moveAt:1e6}};
 const before={x:b.x,y:b.y};
 assert(mergeWildWarbands(s,a,b));
 assert.equal(distance(b,before),0);
 assert.equal(b.bandId,'a');assert.equal(b.packSite,'1,0','the original den stays recorded for depletion');
 assert.deepEqual(s.hostileBands.a.members,['orc','goblin']);
 assert(!mergeWildWarbands(s,a,b),'can not duplicate actors by joining twice');
}
{
 const {s}=arena(),habitats=[];
 for(let y=-15;y<=15;y++)for(let x=-15;x<=15;x++){
  const a=wildHabitat(s,x,y);
  if(a)habitats.push(a);
 }
 const h=habitats.find(n=>n.goblins>0);
 assert(h&&h.primary>=3&&h.primary<=5&&h.goblins>=6&&h.goblins<=11);
 const spawned=habitats.filter(n=>n.goblins>0).some(n=>{
  const a=arena().s,scout={x:n.x-13,y:n.y};
  scoutWildPacks(a,scout,()=>false,(id,q)=>a.foes[id]={...q,id,x0:q.x,y0:q.y,hp:100});
  const band=a.hostileBands['wild:'+cellKey(n.cx,n.cy)];if(!band)return false;
  assert.equal(band.members.length,n.size);
  assert.equal(band.members.filter(k=>a.foes[k].warKind==='Orc').length,n.primary);
  assert.equal(band.members.filter(k=>a.foes[k].warKind==='Goblin').length,n.goblins);
  return true;
 });
 assert(spawned);
 assert(HOSTILE_GROUP_RANGES.raptor[1]>5&&WILD_BEASTS.raptor.hp<33&&WILD_BEASTS.raptor.damage<9);
}
{
 // A retired Goblin habitat must not refill just because its patrol now
 // travels under a different band ID, even after writing and reading a save.
 const {s}=arena();let h;
 for(let y=-12;y<=12&&!h;y++)for(let x=-12;x<=12&&!h;x++){
  const q=wildHabitat(s,x,y);if(q?.species==='goblin')h=q;
 }
 assert(h);
 const site=cellKey(h.cx,h.cy),tail='wild:'+site;
 const lead=foe(s,'head','Orc',h.x,h.y,{bandId:'head',chieftain:true});
 const goblin=foe(s,'tail','Goblin',h.x+1,h.y,{bandId:tail,packSite:site});
 s.hostileBands={head:{id:'head',kind:'orc',members:['head']},[tail]:{id:tail,kind:'goblin',members:['tail']}};
 assert(mergeWildWarbands(s,lead,goblin));
 const saved=JSON.parse(JSON.stringify(s));
 assert.equal(saved.hostileBands[tail].mergedInto,'head');
 const spawns=[];
 scoutWildPacks(saved,{x:h.x-13,y:h.y},()=>false,(id,q)=>{
  spawns.push(id);return saved.foes[id]={...q,id,x0:q.x,y0:q.y,hp:100};
 });
 assert(!spawns.some(k=>k.startsWith(tail+':')));
 assert.equal(saved.foes.tail.bandId,'head');
}
function style(kind,start){
 const {s,p}=arena();
 Object.assign(p,{x:.5,y:.5,offline:false,bed:false});
 const n=foe(s,'warrior',kind,.5+start,.5);
 advanceRealm(s,.2,[]);
 return {dist:distance(p,n),damage:n.combat?.w.damage,n};
}
assert(style('Goblin',5).dist<style('Orc',5).dist);
assert(style('Goblin',.7).damage<style('Orc',.7).damage);
{
 const {s}=arena(),raptor=foe(s,'savedRaptor','raptor',3.5,.5,{hp:16.5,maxHp:33});
 advanceRealm(s,.15,[]);
 assert.equal(raptor.maxHp,22);assert.equal(raptor.hp,11,'a save migration retains the fraction of health');
}
console.log('PASS: genuine sight and hit cries, bounded allies and hostile separation, physical reinforcement and mixing, species strength and speed, seeded pack diversity and old raptor health.');
