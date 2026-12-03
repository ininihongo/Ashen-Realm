import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRealm,enableDirector,enableHostileFrontier,enableRetribution,applyRealm,advanceRealm,advanceRestingRealm,heroBed,predictRealmStep,doorPoint,workSite} from './public/realms/sim.mjs';
import {setRealmOptions,cellKey,groundHeight,gradeAllows,realmNightShade,roadAt,roadBridgeAt,roadSurfaceHeight} from './public/realms/world.mjs';
import {structureLabor} from './public/realms/rules.mjs';
const quiet={weatherIntensity:0,hazards:0,voxelDynamics:0,foundationTilt:.6,raidFrequency:0,townGrowth:0,worldEvents:0,visitorRate:0,warTension:0,expeditions:0,diplomacy:0};
function make(){
 const s=createRealm(123,5),d=enableDirector(s);s.localDialogue=true;assert(enableRetribution(s));assert(!enableRetribution(s));assert(setRealmOptions(s,quiet).ok);
 d.lastSurvey=d.nextEvolution=1e9;
 Object.assign(s.players[2],{x:.5,y:.5,hp:100,pack:{}});
 for(let y=-24;y<=24;y++)for(let x=-24;x<=24;x++)s.nodes[cellKey(x,y)]={kind:'clear'};
 return [s,s.players[2]];
}
function act(s,a){return applyRealm(s,2,a);}
function ok(s,a){const r=act(s,a);assert(r.ok,r.message);return r;}
const tick=(s,n=.2,active=[2])=>advanceRealm(s,n,active,true);
function wait(s,pred,limit=750,active=[]){
 for(let n=0;n<limit&&!pred();n++)tick(s,.2,active);
 assert(pred(),JSON.stringify({t:s.time,structures:s.construction,roads:s.roadJobs,people:s.people}).slice(0,4000));
}
function building(s,id,type,x,y,hp=100){
 const b=s.buildings[id]={id,type,x,y,flag:'f',radius:type==='flag'?.72:1.18,hp,stock:{},qualities:{},queue:[]};
 if(type==='flag'){
  b.owner=2;for(let v=-1;v<=0;v++)for(let u=-1;u<=0;u++)s.claims[cellKey(u,v)]='f';
 }
 return b;
}
function builder(s,id,hut){
 const n=s.people[id]={id,name:id,x:hut.x,y:hut.y,flag:'f',job:hut.id,mode:'resident',home:null,settled:true,hp:100,
  mana:100,stamina:100,food:100,water:100,nextHit:1e8,mealUntil:1e9,pack:{},quality:{},buffs:{}};
 return n;
}
const site=(s)=>Object.values(s.construction??{})[0];
{
 const [s,p]=make();
 assert.match(readFileSync('public/realms/index.html','utf8'),/<title>New Age Nights: Death of Retribution<\/title>/);
 ok(s,{action:'build',type:'flag',x:.5,y:.5});
 const j=site(s);assert.deepEqual(j.required,{wood:8,stone:4});assert.deepEqual(j.materials,{});assert.deepEqual(p.pack,{});
 tick(s,4);assert.equal(j.work,0);
 p.pack={wood:13,stone:5};p.x=4;
 assert(!act(s,{action:'deliverConstruction',id:j.id}).ok);assert.deepEqual(p.pack,{wood:13,stone:5});
 p.x=.5;ok(s,{action:'deliverConstruction',id:j.id});assert.deepEqual(p.pack,{wood:5,stone:1});assert.deepEqual(j.materials,j.required);
 assert(!act(s,{action:'deliverConstruction',id:j.id}).ok);
 wait(s,()=>!site(s),50,[2]);assert(Object.values(s.buildings).some(b=>b.type==='flag'));
 assert.equal(Object.keys(s.roads).length,0,'the first access roads are not materialized instantly');
}
{
 const [s,p]=make(),f=building(s,'f','flag',.5,-3.5),store=building(s,'store','store',-3.5,-6.5);
 const hut=building(s,'hut','builder',-6.5,1.5),n=builder(s,'crew',hut);
 store.stock={wood:12,stone:5,fiber:9,food:5,water:5};
 Object.assign(p,{x:5.5,y:.5,pack:{wood:32,fiber:5}});
 ok(s,{action:'build',type:'tent',x:5.5,y:.5});
 const j=site(s),start={x:n.x,y:n.y};
 assert.deepEqual(store.stock,{wood:12,stone:5,fiber:9,food:5,water:5});
 assert.deepEqual(j.materials,{});
 wait(s,()=>j.haul?.bag.wood>0);
 assert(Math.hypot(n.x-start.x,n.y-start.y)>2);
 assert.deepEqual(j.materials,{},'cargo picked up but not yet delivered');
 assert.equal(j.work,0);
 const reload=structuredClone(s),copy=site(reload),worker=reload.people.crew;
 assert(copy.haul&&copy.haul.courier===worker.id);
 wait(reload,()=>copy.work>0);assert.deepEqual(copy.materials,copy.required);
 assert(Math.hypot(worker.x-copy.x,worker.y-copy.y)<1.7);
 wait(reload,()=>!site(reload));assert(Object.values(reload.buildings).some(b=>b.type==='tent'));
 assert.deepEqual(p.pack,{wood:32,fiber:5});
 assert.equal(reload.buildings.store.stock.wood,8);assert.equal(reload.buildings.store.stock.fiber,6);
}
for(const kind of ['dirt','wood','stone']){
 const [s,p]=make();building(s,'f','flag',.5,-3.5);building(s,'store','store',-3.5,-6.5).stock={wood:60,stone:60};
 Object.assign(p,{x:.5,y:-2.5,pack:{wood:60,stone:60}});
 if(kind!=='dirt'){s.voxelWater={'2,2':13,'3,2':11};s.tileEarth={'2,2':-9,'3,2':-9};}
 const order={action:'road',flag:'f',kind,tier:'town',sx:.5,sy:2.5,x:5.5,y:2.5};
 ok(s,order);
 const r=Object.values(s.roadJobs)[0],count=r.tiles.length;
 assert.deepEqual(r.material,{});assert(!roadAt(s,0,2));
 assert.equal(s.buildings.store.stock[kind]??0,kind==='dirt'?0:60);
 for(let i=0;i<count;i++){
  assert.equal(r.i,i);
  const w=workSite(s,r.id);
  Object.assign(p,{x:w.label.includes('bridge')?w.x-.73:w.x,y:w.y});
  if(kind!=='dirt'){
   tick(s,.8);assert.equal(r.i,i);
   ok(s,{action:'deliverConstruction',id:r.id});assert(!act(s,{action:'deliverConstruction',id:r.id}).ok);
  }
  wait(s,()=>r.i>i,70,[2]);
 }
 assert.equal(r.phase,'complete');
 if(kind!=='dirt'){
  const b=roadBridgeAt(s,2,2);assert(b?.deck&&b.kind===kind);
  assert.equal(p.pack[kind],60-count);
  assert.equal(s.buildings.store.stock[kind],60);
  assert(roadSurfaceHeight(s,2.5,2.5)>groundHeight(s,2.5,2.5));
  assert(gradeAllows(s,1.8,2.5,3.2,2.5),'a real bridge permits passage above a steep cut');
 }
}
{
 const [s,p]=make();building(s,'f','flag',.5,-3.5);
 const store=building(s,'store','store',-3.5,-6.5);store.stock={stone:37,food:20,water:20};
 const n=builder(s,'crew',building(s,'hut','builder',-5.5,1.5));
 s.voxelWater={'2,2':13,'3,2':11};s.tileEarth={'2,2':-9,'3,2':-9};
 Object.assign(p,{x:.5,y:-2.5});
 ok(s,{action:'road',flag:'f',kind:'stone',tier:'town',sx:.5,sy:2.5,x:5.5,y:2.5});
 const r=Object.values(s.roadJobs)[0];
 wait(s,()=>r.haul?.bag.stone===1);assert.deepEqual(r.material,{});assert.equal(r.i,0);
 wait(s,()=>r.phase==='complete',660);
 assert.equal(store.stock.stone,37-r.tiles.length);assert(roadBridgeAt(s,2,2)?.deck);
 assert(n.x>3);
}
{
 const [s,p]=make();s.tileEarth={};
 for(let y=-8;y<=8;y++)for(let x=1;x<=6;x++)s.tileEarth[cellKey(x,y)]=15;
 assert(!gradeAllows(s,.6,.5,1.4,.5));assert(!gradeAllows(s,1.4,.5,.6,.5));
 Object.assign(p,{x:.6,y:.5});for(let i=0;i<12;i++)predictRealmStep(s,p,1,0,.04);
 assert(p.x<1);Object.assign(p,{x:1.4,y:.5});for(let i=0;i<12;i++)predictRealmStep(s,p,-1,0,.04);assert(p.x>1);
 Object.assign(p,{x:1.5,y:.5,pack:{}});const before=groundHeight(s,1.5,.5);
 ok(s,{action:'earth',mode:'dig',x:1,y:0});
 assert(groundHeight(s,1.5,.5)<before);assert((p.pack.dirt??0)+(p.pack.stone??0)>0);
}
{
 const s=createRealm(123,3),d=enableDirector(s);
 s.localDialogue=true;enableHostileFrontier(s);enableRetribution(s);
 setRealmOptions(s,{...quiet,raidFrequency:1});
 Object.assign(d,{nextCampSeed:0,nextEvolution:0,nextPioneers:1e9,nextWildSurvey:1e9,lastSurvey:1e9});
 let camp,carried=false,landed=false;
 wait(s,()=>{
  camp??=Object.values(d.towns).find(t=>t.kind==='warcamp');
  if(camp?.project?.haul)carried=true;
  if(Object.values(camp?.project?.materials??{}).some(n=>n>0))landed=true;
  return camp?.structures.some(id=>s.buildings[id]?.type==='store');
 },700);
 assert(carried&&landed,'autonomous founders and their crew also load and unload actual supplies');
}
{
 const [s,p]=make();
 const tent=building(s,'bed','tent',.5,.5),hut=building(s,'guest-bed','tent',5.5,.5);
 Object.assign(p,{x:tent.x,y:tent.y,inside:tent.id});
 s.time=143;
 assert(heroBed(s,p));
 const peer={...structuredClone(p),role:3,id:'p3',x:hut.x,y:hut.y,inside:hut.id};s.players[3]=peer;
 ok(s,{action:'sleep',mode:'dawn'});assert(!p.rest.settled);
 let t=s.time;advanceRestingRealm(s,.2,[2,3],true);
 assert(Math.abs(s.time-t-.2)<1e-7,'an awake guest prevents world acceleration');
 wait(s,()=>p.rest?.settled,20,[2,3]);assert(Math.hypot(p.x-heroBed(s,p).x,p.y-heroBed(s,p).y)<.19);
 assert(applyRealm(s,3,{action:'sleep',mode:'dawn'}).ok);
 wait(s,()=>peer.rest?.settled,20,[2,3]);t=s.time;
 advanceRestingRealm(s,.2,[2,3],true);assert(Math.abs(s.time-t-2.4)<1e-7);
 const reload=structuredClone(s);for(let i=0;i<55&&reload.players[2].rest;i++)advanceRestingRealm(reload,.2,[2,3],true);
 assert(!reload.players[2].rest&&!reload.players[3].rest);assert(Math.abs(reload.time-197)<1e-6,'sleep stops at dawn');
 predictRealmStep(s,p,1,0,.04);assert(!p.rest,'moving wakes the sleeper');
 assert(realmNightShade(s,132)>0&&realmNightShade(s,132)<realmNightShade(s,142)&&realmNightShade(s,154)===1);
 assert(realmNightShade(s,182)<1&&realmNightShade(s,182)>realmNightShade(s,194)&&realmNightShade(s,205)===0);
}
console.log('PASS: free stakes, manual on-site unloading, builder pickup and delivery through reload, dirt and material roads/bridges, steep ascent/descent blocking, unchanged digging, shared bed rest, and continuous light curves.');
