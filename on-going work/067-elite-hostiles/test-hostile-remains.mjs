import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const dir=resolve(process.argv[2]);
const get=p=>import(pathToFileURL(resolve(dir,p)));
const {createRealm,enableDirector,enableHostileFrontier,applyRealm,advanceRealm,canReachCorpse}=await get('sim.mjs');
const {DAY,setRealmOptions}=await get('world.mjs');
const {addWorldProp}=await get('assets3d.mjs');
const {RealmMesh}=await get('render3d.mjs');
const {realmWorldCard}=await get('field-guide.mjs');
const {COMMODITIES,display}=await get('rules.mjs');

function arena(){
 const s=createRealm(1234,5),guest=s.players[1],d=enableDirector(s,{combat:true});
 s.players[1]=guest;s.localDialogue=true;enableHostileFrontier(s);
 d.nextCampSeed=d.nextPioneers=d.nextEvent=d.nextWildSurvey=1e6;
 const p=s.players[2];
 Object.assign(p,{x:0,y:.5,aimX:1,aimY:0,weapon:'quarterstaff'});
 for(let y=-6;y<=6;y++)for(let x=-6;x<=6;x++)s.nodes[x+','+y]={kind:'clear'};
 Object.assign(guest,{x:.12,y:.52,offline:false,aimX:1,aimY:0});
 p.pack={quarterstaff:1};guest.pack={};
 return {s,p,guest};
}
function foe(s,id,type,x=1.05,y=.5,over={}){
 return s.foes[id]={id,x,y,x0:x,y0:y,creature:type??'Ash wolf',...(type?{}:{wild:'wolf'}),hp:1,maxHp:35,
  tier:1,pack:{},buffs:{},stats:{},quality:{},aimX:-1,aimY:0,water:100,food:100,mana:100,stamina:100,event:'hold-fixture',...over};
}
function kill(s,n){
 const {id}=n,res=applyRealm(s,2,{action:'attack',aim:[1,0]});
 assert(res.ok,res.message);
 advanceRealm(s,.45,[]);
 assert(n.dead,'melee actually killed the fixture hostile');
 assert.equal(n.hp,0);
 assert.equal(n,s.foes[id]);
 const d=s.drops[n.corpseId];
 assert(d?.corpse,'the authoritative action leaves a body, not an automatic ground loot bag');
 return d;
}
assert(COMMODITIES.includes('meat'));
assert.equal(display('meat'),'Meat');

{
 const {s,p,guest}=arena(),n=foe(s,'animal');
 assert(!applyRealm(s,2,{action:'harvestCorpse',id:n.id}).ok,'no meat can be harvested while it is alive');
 assert(!p.pack.meat);
 const d=kill(s,n);
 assert.deepEqual([d.x,d.y],[n.x,n.y]);
 assert.deepEqual(d.pack,{hide:1});
 assert.equal(d.corpse.meat,2);
 const mesh=new RealmMesh();
 addWorldProp(mesh,'corpse',d,0);
 assert(mesh.values.length>0,'body has a 3D model');
 assert(Math.max(...mesh.values.filter((_,i)=>i%6===2))<.35,'body is prone, not a standing hostile');
 const card=realmWorldCard(s,p,{...d,sel:'corpse'},d,{});
 assert(card&&JSON.stringify(card).includes('Ash wolf'),'hover describes the actual body');
 assert(!applyRealm(s,2,{action:'pickup',id:d.id}).ok,'generic pickup cannot bypass the loot panel');
 const restored=structuredClone(s),r=restored.drops[d.id];
 assert.equal(r.corpse.meat,2,'finite contents survive reload');
 const q=restored.players[2],other=restored.players[1];
 q.x=-12;assert(!applyRealm(restored,2,{action:'corpseLoot',id:r.id,all:true}).ok,'loot is out of reach');
 q.x=0;q.inside="second-floor-test";q.houseHeight=1;assert(!canReachCorpse(restored,q,r));assert(!applyRealm(restored,2,{action:'harvestCorpse',id:r.id}).ok,'cannot harvest through another floor');
 delete q.houseHeight;delete q.inside;
 assert(applyRealm(restored,2,{action:'corpseLoot',id:r.id,item:'hide'}).ok);
 assert.equal(q.pack.hide,1);
 assert(!applyRealm(restored,1,{action:'corpseLoot',id:r.id,item:'hide'}).ok,'two seats cannot loot the same stack');
 assert.equal(r.corpse.meat,2,'looting the inventory does not harvest meat');
 assert(applyRealm(restored,1,{action:'harvestCorpse',id:r.id}).ok);
 assert.equal(other.pack.meat,1);
 assert.equal(r.corpse.meat,1);
 assert(applyRealm(restored,2,{action:'harvestCorpse',id:r.id,qty:999}).ok);
 assert.equal(q.pack.meat,1,'one portion per action regardless of requested quantity');
 assert(!applyRealm(restored,1,{action:'harvestCorpse',id:r.id}).ok,'carcass is finite and shared across seats');
 assert(restored.drops[r.id]?.corpse,'empty remains persist visibly for a while');
 q.food=60;assert(applyRealm(restored,2,{action:'eat',item:'meat'}).ok);
 assert(q.food>60&&!q.pack.meat);
 restored.time+=DAY*24;
 advanceRealm(restored,.2,[]);
 assert(!restored.drops[r.id],'empty weathered corpses eventually leave the world');
}
{
 const {s,p,guest}=arena();
 const n=foe(s,'g','Goblin scout',1.05,.5,{tier:2,warKind:'Goblin',pack:{wood:507,food:2,arrows:3}});
 const d=kill(s,n);
 assert.equal(d.corpse.meat,0);
 assert(!applyRealm(s,2,{action:'harvestCorpse',id:d.id}).ok,'humanoid foes cannot be butchered');
 assert.equal(d.pack.gold,8);assert.equal(d.pack.crystal,1);assert.equal(d.pack.food,2);
 assert.equal(d.pack.wood,507);
 assert.deepEqual(n.pack,{},'carried inventory is transferred, not duplicated');
 assert(applyRealm(s,2,{action:'corpseLoot',id:d.id,item:'wood',stack:true}).ok);
 assert.equal(p.pack.wood,507);
 assert(applyRealm(s,1,{action:'corpseLoot',id:d.id,all:true}).ok);
 assert.equal(guest.pack.gold,8);assert.equal(guest.pack.arrows,3);
 assert.deepEqual(d.pack,{});
}
{
 const {s,p}=arena();
 const n=foe(s,'drought',null,1.05,.5,{hp:.004,water:0,pack:{fiber:2}});
 assert(setRealmOptions(s,{thirst:1}).ok);
 advanceRealm(s,.9,[]);
 const d=s.drops[n.corpseId];
 assert(n.dead&&d?.corpse,'starvation or thirst leaves remains too');
 assert.equal(d.pack.fiber,2);
 assert(!d.corpse.meat,'a natural death is not a hunted animal');
 s.time+=DAY*24;advanceRealm(s,.2,[]);
 assert(!s.drops[d.id]?.corpse&&s.drops[d.id]?.pack.fiber===2,'carried property survives body decay as dropped supplies');
 assert(applyRealm(s,2,{action:'pickup',id:d.id}).ok);
 assert.equal(p.pack.fiber,2);
}
const ui=readFileSync(resolve(dir,'ui.mjs'),'utf8');
for(const label of ['Loot all','Take one','Take stack','Harvest 1 Meat'])assert(ui.includes(label));
assert(ui.includes("return open('corpse',a.id)")&&ui.includes("keyboardInteraction=new Set(['door','person','partner','bed','corpse'])"));
console.log('PASS: real hostile kills, shared corpse loot, finite hunted Meat, no live harvesting, save/reload, floor and reach checks, body decay and visible body mesh.');
