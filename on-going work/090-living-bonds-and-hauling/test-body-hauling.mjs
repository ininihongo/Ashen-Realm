import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const importFile=f=>import(pathToFileURL(resolve(process.argv[2],f)));
const {createRealm,enableDirector,enableRetribution,applyRealm,advanceRealm,canReachCorpse,bodyCartViews,corpseOnActor,corpseOnGround,corpseCarryPose,
 replayRealmMotion,blocked}=await importFile('sim.mjs');
const {setRealmOptions,wetPlacementTile,sameRealmLand,gradeAllows,annexWorld,DAY}=await importFile('world.mjs');
const {addYardProp,addWorldProp}=await importFile('assets3d.mjs');
const {RealmMesh}=await importFile('render3d.mjs');
const look=(s,p,a)=>{const r=applyRealm(s,p.role,a);assert(r.ok,r.message);return r;};
function base(){
 const s=createRealm(1234,5),q=s.players[1],d=enableDirector(s,{combat:true});s.players[1]=q;
 s.localDialogue=true;enableRetribution(s);
 for(const k of ['nextCampSeed','nextPioneers','nextEvent','nextWildSurvey','lastSurvey','nextEvolution'])d[k]=1e7;
 s.time=60;s.people={};s.buildings={};s.foes={};s.drops={};
 assert(setRealmOptions(s,{workSpeed:4,weatherIntensity:0,hazards:0,worldEvents:0,tideStrength:0,hunger:0,thirst:0,townGrowth:0,visitorRate:0}).ok);
 for(let i=-30;i<=30;i++)for(let j=-30;j<=30;j++)s.nodes[i+','+j]={kind:'clear'};
 const p=s.players[2];
 for(const u of [p,q])Object.assign(u,{x:1.5,y:.5,aimX:1,aimY:0,offline:false,pack:{},quality:{}});
 return {s,p,q};
}
const dirt=(s,x,y)=>!blocked(s,x,y)&&!wetPlacementTile(s,x,y);
const corpse=(s,id,x,y,wild='wolf',pack={hide:2})=>s.drops[id]={id,x,y,pack,flag:null,reserved:null,unclaimed:true,
 corpse:{name:'Ash wolf',wild,shape:'wolf',color:'#999',meat:2,angle:0,fadesAt:DAY*4}};
{
 const {s,p,q}=base(),d=corpse(s,'body',2.5,.5),second=corpse(s,'body2',1.5,.8);
 assert(canReachCorpse(s,p,d));
 look(s,p,{action:'carryCorpse',id:d.id});
 assert.equal(p.bodyCarry,d.id);assert.equal(corpseOnActor(s,p),d);assert(!corpseOnGround(d));
 assert(!canReachCorpse(s,q,d));
 const pose=corpseCarryPose(d,p),mesh=new RealmMesh();
 assert(pose.x>p.x&&pose.x<d.x,'carried mesh poses with the actor, not the old world location');
 addWorldProp(mesh,'corpse',pose,.43);assert(mesh.values.length>100);
 assert(Math.min(...mesh.values.filter((_,i)=>i%6===2))>.42,'held body mesh is above the terrain');
 assert(!applyRealm(s,q.role,{action:'corpseLoot',id:d.id,all:true}).ok);
 assert(!applyRealm(s,p.role,{action:'carryCorpse',id:second.id}).ok);
 const loaded=structuredClone(s),newP=loaded.players[p.role];newP.x=5.35;newP.y=3.91;
 look(loaded,newP,{action:'dropCorpse'});
 const ground=loaded.drops[d.id];assert(corpseOnGround(ground));
 assert.deepEqual([ground.x,ground.y],[5.35,3.91]);
 assert.deepEqual(ground.pack,{hide:2});
 look(loaded,newP,{action:'harvestCorpse',id:d.id});
 look(loaded,newP,{action:'harvestCorpse',id:d.id});
 assert(loaded.drops[d.id]);look(loaded,newP,{action:'corpseLoot',id:d.id,all:true});
 assert(!loaded.drops[d.id]);
 const ghost=loaded.players[q.role];ghost.ghost=true;
 assert(!applyRealm(loaded,ghost.role,{action:'carryCorpse',id:second.id}).ok);
}
{
 const {s,p,q}=base();
 const cartPos=(()=>{for(let y=-17;y<17;y++)for(let x=-17;x<17;x++){
  const cx=x+.25,cy=y+.53;
  if([0,1,2,3,4].every(n=>dirt(s,cx+n*.45,cy)&&sameRealmLand(s,{x:cx,y:cy},{x:cx+n*.45,y:cy})&&gradeAllows(s,cx+n*.45,cy,cx+(n+1)*.45,cy)))return {x:cx,y:cy};
 }})();
 assert(cartPos);
 const {x,y}=cartPos;
 const flag={id:'own',flag:'own',type:'flag',owner:2,x:x-6,y:y-6,radius:.5,hp:100,stock:{},queue:[],qualities:{}};
 s.buildings.own=flag;
 // A built outdoor handcart at its actual rotated yard location.
 const shed={id:'store',type:'store',x:x+4,y:y+4,angle:0,radius:.8,hp:100,flag:flag.id,stock:{},queue:[],qualities:{},
 yardClutter:{kind:'handcart',u:-4,v:-4,turn:0,variant:.5}};
 s.buildings[shed.id]=shed;
 const c=bodyCartViews(s).find(o=>o.id===shed.id);assert(c);
 assert(Math.abs(c.x-x)<1e-9&&Math.abs(c.y-y)<1e-9);
 Object.assign(p,{x:x+.65,y});Object.assign(q,{x:x+.7,y});
 assert(!applyRealm(s,q.role,{action:'hitchBodyCart',id:c.id}).ok,'another hero cannot take a private cart');
 for(let i=1;i<=4;i++)corpse(s,'c'+i,x+.65,y+(i-2)*.08);
 for(let i=1;i<=3;i++)look(s,p,{action:'loadBodyCart',id:c.id,body:'c'+i});
 assert(!applyRealm(s,p.role,{action:'loadBodyCart',id:c.id,body:'c4'}).ok);
 assert.deepEqual(s.bodyCarts[c.id].bodyIds,['c1','c2','c3']);
 const mesh=new RealmMesh();addYardProp(mesh,c,0);assert(mesh.values.length>200,'cart keeps its physical rendered mesh');
 assert(!canReachCorpse(s,p,s.drops.c1),'loaded cargo is not interactable in its old spot');
 look(s,p,{action:'hitchBodyCart',id:c.id});
 const oldX=p.x,start=c.x;
 replayRealmMotion(s,p,[[1,0,1000,false]]);
 assert(p.x>oldX+.12&&p.bodyCartX>start,'validated hero movement pulls the cart forward');
 const round=structuredClone(s),driver=round.players[p.role],parkAt=driver.bodyCartX;
 look(round,driver,{action:'hitchBodyCart',id:c.id});
 assert.equal(round.bodyCarts[c.id].x,parkAt);
 look(round,driver,{action:'unloadBodyCart',id:c.id,body:'c2'});
 assert.deepEqual(round.bodyCarts[c.id].bodyIds,['c1','c3']);
 assert.deepEqual([round.drops.c2.x,round.drops.c2.y],[driver.x,driver.y]);
 assert(corpseOnGround(round.drops.c2));
 const host=base().s;host.seed++;
 const annex=annexWorld(host,round);
 assert(annex.ok,annex.message);
 const transferred=Object.values(host.bodyCarts)[0];
 assert.equal(transferred.bodyIds.length,2,'annex preserves contents keyed by new IDs');
 assert(transferred.bodyIds.every(id=>host.drops[id].cartId===transferred.id));
 assert(!transferred.driverRole);
}
{
 const {s,p}=base();
 const pt=(()=>{for(let y=-17;y<17;y++)for(let x=-17;x<17;x++){
  const cx=x+.4,cy=y+.4;
  if([[-3,-2],[0,0],[1,0],[2,0],[.6,2],[2,2],[3,2]].every(([u,v])=>dirt(s,cx+u,cy+v)&&sameRealmLand(s,{x:cx,y:cy},{x:cx+u,y:cy+v})))return {x:cx,y:cy};
 }})();
 assert(pt);
 const {x,y}=pt;
 const b=(id,type,x,y,r=.3)=>({id,type,x,y,radius:r,hp:100,flag:'v',angle:0,owner:2,stock:{},queue:[],qualities:{},nextVisitor:1e7});
 const flag=b('v','flag',x-3,y-2);s.buildings.v=flag;
 const depot=b('depot','store',x+3,y+2),gather=b('bench','gatherer',x,y);
 s.buildings.depot=depot;s.buildings.bench=gather;
 const n=(id,job,x,y)=>({id,name:id,x,y,hp:100,flag:'v',job,settled:true,mode:'resident',pack:{},quality:{},stats:{},mealUntil:1e6,workAt:0,socialAt:1e6});
 const worker=n('porter','depot',x+1.9,y),g=n('provisioner','bench',x+.8,y);
 s.people.porter=worker;s.people.provisioner=g;
 const d=corpse(s,'wildBody',x+2.78,y);
 let picked=false,delivered=false;
 for(let i=0;i<155;i++){
  advanceRealm(s,.2,[]);
  picked||=worker.bodyCarry===d.id;
  delivered||=d.bodyBench===gather.id;
  if(!s.drops[d.id])break;
 }
 assert(picked,'a real Storehouse worker collected the animal intact');
 assert(delivered,'hauler physically brought the whole animal to the Gatherers');
 assert(!s.drops[d.id],'Gatherer fully processed the delivery');
 const stock=k=>Object.values(s.drops).reduce((n,d)=>n+(d.pack[k]??0),0)+(worker.pack[k]??0)+(depot.stock[k]??0);
 assert.equal(stock('meat'),2);assert.equal(stock('hide'),2);
 // A flood that blocks every nearby delivery tile cannot silently eat
 // held provisions or count the worker as paid for an absent drop.
 assert(setRealmOptions(s,{voxelDynamics:0}).ok);
 g.x=x+.8;g.y=y;g.task={kind:'supply-return'};g.workAt=0;g.pack={food:4,water:5,fiber:1,hatchet:1};
 s.voxelWater={};
 for(let v=-5;v<=5;v++)for(let u=-5;u<=5;u++)s.voxelWater[Math.floor(g.x+u)+','+Math.floor(g.y+v)]=1;
 const paid=g.civic?.payDue??0;
 advanceRealm(s,.2,[]);
 assert.deepEqual(g.pack,{food:4,water:5,fiber:1,hatchet:1});
 assert.equal(g.civic?.payDue??0,paid);
 const restored=structuredClone(s);restored.voxelWater={};
 const worker2=restored.people.provisioner;
 for(let i=0;i<18;i++)advanceRealm(restored,.2,[]);
 assert.equal(worker2.civic.payDue,paid+10);
 assert.equal(worker2.pack.hatchet,1);
 assert(Object.values(restored.drops).some(d=>d.pack.food===4&&d.pack.water===5&&d.pack.fiber===1));
}
console.log('PASS corpse hauling: single hand load, authoritative reach and exhaustion, bounded cart cargo/physical pull, and real hauler-to-gatherer processing without stock loss.');
