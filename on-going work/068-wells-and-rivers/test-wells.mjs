import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=resolve(process.argv[2]),load=k=>import(pathToFileURL(resolve(root,k+'.mjs')));
const {createRealm,advanceRealm,enableDirector,enableRetribution,applyRealm,inspectStructurePlacement,buildingsOf,wellWaterStatus,canReachWell,blocked,roomAt}=await load('sim');
const {cellKey,chunkAt,waterAt,waterCapacity,waterTile,wetPlacementTile,terrain,groundHeight,setRealmOptions,VOXEL_HEIGHT}=await load('world');
const {addBuildingModel}=await load('assets3d');
const {RealmMesh}=await load('render3d');
const {BUILD,structureLabor}=await load('rules');
const ticks=(s,n,active=[])=>{for(let i=0;i<n;i++)advanceRealm(s,.2,active);};
function create(){
 const s=createRealm(404,5),guest=s.players[1],d=enableDirector(s,{combat:true});
 s.players[1]=guest;s.localDialogue=true;enableRetribution(s);
 for(const k of ['nextCampSeed','nextPioneers','nextEvent','nextWildSurvey','nextEvolution'])d[k]=1e6;
 assert(setRealmOptions(s,{hunger:0,thirst:0,hazards:0,worldEvents:0,weatherIntensity:0,raidFrequency:0,
   townGrowth:0,diplomacy:0,expeditions:0,foundationTilt:.6,workSpeed:4,voxelDynamics:0}).ok);
 s.time=60;d.lastSurvey=1e6;s.voxelWater={};
 for(let y=-40;y<=40;y++)for(let x=-40;x<=40;x++)s.nodes[cellKey(x,y)]={kind:'clear'};
 const p=s.players[2],flag={type:'flag',id:'village',x:7.5,y:7.5,radius:1,hp:100,owner:2,flag:'village',stock:{},queue:[],qualities:{},nextVisitor:1e6};
 s.buildings[flag.id]=flag;
 for(let j=-3;j<=3;j++)for(let i=-3;i<=3;i++)s.claims[cellKey(i,j)]=flag.id;
 return {s,d,p,guest,flag};
}
const find=(s,center,r,allow)=>{for(let y=Math.floor(center.y-r);y<=center.y+r;y++)for(let x=Math.floor(center.x-r);x<=center.x+r;x++){
 const q={x:x+.5,y:y+.5},dist=Math.hypot(q.x-center.x,q.y-center.y);if(dist<=r&&allow(x,y,q,dist))return q;
}return null;};
function placeWell({s,p,flag},origin){
 let at=find(s,origin,6,(x,y,q)=>!wetPlacementTile(s,x,y)&&inspectStructurePlacement(s,p,'well',q.x,q.y).ok);
 assert(at,'a dry flat site is buildable in claimed land');
 p.x=at.x+1;p.y=at.y;
 p.pack={...BUILD.well[1]};
 const order=applyRealm(s,2,{action:'build',type:'well',...at});
 assert(order.ok,order.message);
 const job=Object.values(s.construction).find(j=>j.type==='well');
 assert(job&&!buildingsOf(s,'well').length,'uses live material/labor construction');
 assert.equal(job.labor,structureLabor('well'));
 assert(applyRealm(s,2,{action:'deliverConstruction',id:job.id}).ok,'deliver specified stone and timber');
 ticks(s,30,[2]);
 const well=buildingsOf(s,'well').find(b=>b.flag===flag.id);
 assert(well&&!s.construction[job.id], JSON.stringify({job,position:[p.x,p.y], time:s.time,clock:s.calendar,hp:p.hp,inside:p.inside,offline:p.offline}));
 assert(!roomAt(s,well.x,well.y)&&blocked(s,well.x,well.y),'solid open well has no door or interior');
 return well;
}
assert.equal(VOXEL_HEIGHT,.1);
{
 const w=create(),{s,p,guest,flag}=w;
 p.x=5.5;p.y=7.5;
 const b=placeWell(w,{x:4.5,y:8.5});
 assert.equal(wellWaterStatus(s,b),null,'dry land does not conjure water');
 const q=find(s,b,8,(x,y,at,dist)=>dist>4&&!waterTile(terrain(s,x,y))&&Math.abs(groundHeight(s,at.x,at.y)-groundHeight(s,b.x,b.y))<.16);
 assert(q,'local dry basin test point');
 const key=cellKey(Math.floor(q.x),Math.floor(q.y));
 s.voxelWater[key]=3;s.waterRevision=(s.waterRevision??0)+1;
 const nearest=wellWaterStatus(s,b);
 assert.deepEqual(nearest,{x:Math.floor(q.x),y:Math.floor(q.y),units:3},'real local water makes a well usable');
 const other={...b,id:'other-well',x:b.x+.1,y:b.y+.1};
 s.buildings[other.id]=other;
 guest.x=p.x;guest.y=p.y;guest.pack={};
 const before=p.pack.water??0;
 assert(canReachWell(s,p,b)&&canReachWell(s,guest,other));
 assert(applyRealm(s,2,{action:'drawWell',id:b.id}).ok);
 assert.equal(waterAt(s,nearest.x,nearest.y),2,'draw debits a tenth-depth unit');
 assert(applyRealm(s,1,{action:'drawWell',id:other.id,qty:300}).ok);
 assert.equal(waterAt(s,nearest.x,nearest.y),1,'two wells share a finite intake');
 assert(applyRealm(s,2,{action:'drawWell',id:b.id}).ok);
 assert(!applyRealm(s,1,{action:'drawWell',id:other.id}).ok);
 assert.equal(waterAt(s,nearest.x,nearest.y),0);
 assert.equal(p.pack.water,before+2);
 assert.equal(guest.pack.water,1);
 assert(!applyRealm(s,2,{action:'door',id:b.id}).ok);
 const restored=structuredClone(s);assert.equal(wellWaterStatus(restored,restored.buildings[b.id]),null);
 const far={...restored.players[2],x:b.x+6,y:b.y};assert(!canReachWell(restored,far,restored.buildings[b.id]));
 restored.voxelWater[key]=2;restored.waterRevision++;
 assert(wellWaterStatus(restored,restored.buildings[b.id]),'new water can replenish a dry well');
 restored.claims[cellKey(...chunkAt(nearest.x,nearest.y))]='foreign';
 assert.equal(wellWaterStatus(restored,restored.buildings[b.id]),null,'cannot draw another settlement’s water');
 const mesh=new RealmMesh();addBuildingModel(mesh,b,0);
 assert(mesh.values?.length>100,'open stone ring and timber drawing frame render');
}
{
 const w=create(),{s,p,flag}=w;
 p.x=5.5;p.y=7.5;const well=placeWell(w,{x:4.5,y:8.5});
 const source=find(s,well,8,(x,y,q,dist)=>dist>4&&!waterTile(terrain(s,x,y))&&Math.abs(groundHeight(s,q.x,q.y)-groundHeight(s,well.x,well.y))<.16);
 assert(source);const key=cellKey(Math.floor(source.x),Math.floor(source.y));s.voxelWater[key]=4;
 s.waterRevision=(s.waterRevision??0)+1;
 const b={type:'gatherer',id:'gatherers',x:well.x+3.1,y:well.y,radius:.8,hp:100,flag:flag.id,stock:{},queue:[],qualities:{}};
 s.buildings[b.id]=b;
 const n={id:'fetcher',name:'Fetcher',x:well.x+2,y:well.y-.8,hp:100,settled:true,mode:'resident',flag:flag.id,job:b.id,
  lastSighting:0,pack:{},quality:{},stats:{},mealUntil:1e6,workAt:0,socialAt:1e6};
 s.people[n.id]=n;
 ticks(s,1);
 assert.equal(n.task?.kind,'well-water','Gatherers pick the well, not the remote pool');
 assert.equal(n.task.goal.well,well.id);
 ticks(s,31);
 const delivered=Object.values(s.drops).reduce((sum,d)=>sum+(d.pack.water??0),0);
 assert((n.pack.water??0)+delivered>0,'Gatherer walks, draws Water and returns it to the settlement');
 assert((s.voxelWater[key]??0)<4);
 n.task=null;n.resourceRetry=0;n.pack={};well.hp=0;s.voxelWater[key]=4;
 ticks(s,1);
 assert.equal(n.task?.kind,'water','Gatherer falls back to a natural source without a working well');
 assert(!applyRealm(s,2,{action:'drawWell',id:well.id}).ok,'ruined wells cannot be drawn from');
}
console.log('PASS: settlement well build, shared finite 0.1 draws, dry behavior, real Gatherer walking/fallback, and open stone-well art.');
