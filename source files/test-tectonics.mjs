import assert from 'node:assert/strict';
import {createRealm,enableDirector,enableLivingFrontier,enableSlowerClock,enableTectonics,advanceRealm,realmCustomEvent} from './public/realms/sim.mjs';
import {SIDE,annexWorld,cellKey,terrain,plateField,groundHeight,setRealmOptions,waterAt,marineWaterAt,drawOceanWater,wallBlocks,wallRun,roadAt,resourceAt,voxelType} from './public/realms/world.mjs';
import {tickVoxelTerrain,placeLooseWater,writeVoxelSolid} from './public/realms/voxels.mjs';
import {enableOceanCycle} from './public/realms/hydrology.mjs';
import * as relief from './public/realms/terrain3d.mjs';

const make=(seed=123)=>{
 const s=createRealm(seed,3);enableDirector(s);enableOceanCycle(s);
 assert(setRealmOptions(s,{hazards:0,worldEvents:0,weatherIntensity:0,tideStrength:0}).ok);
 return s;
};
const near=(a,b,eps=1e-6)=>assert(Math.abs(a-b)<eps,`${a} != ${b}`);
const ht=(s,x,y)=>groundHeight(s,x+.5,y+.5);
{
 const s=make(),local=ht(s,0,0),oldMountain=ht(s,124,4);
 assert(enableTectonics(s));assert(!enableTectonics(s));
 near(ht(s,0,0),local);
 const ridge=ht(s,124,4),p=plateField(s,124.5/SIDE,4.5/SIDE);
 assert(p.stress>1&&p.border<.2);
 assert(ridge>10&&ridge-oldMountain>6&&terrain(s,124,4)==='peak','towering convergent plate boundary is real terrain');
 assert(Math.abs(ridge-ht(s,127,4))>.08,'the ridge surface has visible height variation');
 assert(Math.abs(ht(s,128,4)-ht(s,127,4))<1,'province crosses a 16-tile boundary without a cliff at the chunk line');
 assert(!marineWaterAt(s,0,0));
 const before=ht(s,124,4);
 advanceRealm(s,23,[]);
 near(ht(s,124,4),before);
 advanceRealm(s,1.1,[]);
 assert(s.geology.drift>0&&s.geology.drift<.02);
 assert.notEqual(ht(s,124,4),before,'slow drift changes a real peak over long time');
 const zoom=relief.reliefVertical(s);
 assert(zoom>3.25,'modern scenery is exaggerated beyond the original 2× display height');
 near(relief.reliefHeight(s,124.5,4.5),ht(s,124,4)*zoom);
 const cam={x:124.5,y:4.5,h3:ht(s,124,4)*zoom,w:800,h:600,scale:12};
 const pos=relief.reliefProject(cam,124.5,4.5,ht(s,124,4)*zoom);
 const picked=relief.reliefUnproject(s,cam,pos.x,pos.y);
 near(picked.x,124.5);near(picked.y,4.5);
}
{
 const s=make(),p=s.players[2];enableTectonics(s);
 Object.assign(p,{x:.5,y:.5});
 s.earth['0,0']=1;s.tileEarth={'0,0':2};s.sedimentBed={'0,0':-3};
 s.buildings.footing={id:'footing',type:'flag',x:.5,y:.5,hp:100,radius:1};
 const initial=ht(s,0,0),far=ht(s,32,0),record=realmCustomEvent(s,p,'earthquake');
 assert(record.ok,record.message);
 assert(!(realmCustomEvent(s,p,'earthquake')).ok);
 near(ht(s,0,0),initial);
 const fault=s.geology.faults[0];
 assert.equal(fault.polarity,-1);assert.equal(fault.pose,0);
 assert(!(annexWorld(make(2),s)).ok,'cannot strand an active fault mid-event');
 advanceRealm(s,5,[]);
 assert(ht(s,0,0)<initial-.12&&ht(s,0,0)>initial-.75);
 assert(s.buildings.footing.hp<100&&s.buildings.footing.hp>70,'foundations are strained progressively');
 const copy=JSON.parse(JSON.stringify(s));
 advanceRealm(s,14,[]);advanceRealm(copy,14,[]);
 assert.deepEqual(s.geology,copy.geology);
 assert.deepEqual(s.earth,{'0,0':1});assert.equal(s.tileEarth['0,0'],2);assert.equal(Object.values(s.tileEarth).reduce((sum,v)=>sum+v,0),2);
 assert.deepEqual(s.sedimentBed,{'0,0':-3});
 near(ht(s,32,0),far);
 assert(ht(s,0,0)<initial-1);assert(!fault.event&&fault.pose===.92);
 assert.equal(s.director.journal.filter(v=>v.type==='event.resolved'&&v.event===record.event).length,1);
 assert(waterAt(s,0,0)===0,'extension rift is not a new source of water');
 const host=make(2);enableTectonics(host);
 const moved=annexWorld(host,s);assert(moved.ok,moved.message);
 const shifted=moved.offset,newFault=host.atlas[0].geology.faults[0];
 assert.equal(newFault.x,fault.x+shifted.x);assert.equal(newFault.y,fault.y+shifted.y);
 near(ht(host,shifted.x,shifted.y),ht(s,0,0));
}
{
 const s=make(),p=s.players[2];enableTectonics(s);Object.assign(p,{x:124.5,y:4.5});
 assert(setRealmOptions(s,{voxelDynamics:0}).ok); // Separate plate uplift from optional settling rubble.
 const before=ht(s,124,4);
 const event=realmCustomEvent(s,p,'earthquake');
 assert(event.ok);
 advanceRealm(s,8,[]);
 const halfway=ht(s,124,4);
 assert(halfway>before+.1&&halfway<before+.8);
 advanceRealm(s,11,[]);
 assert(ht(s,124,4)>halfway+.4);
 assert.equal(s.geology.faults[0].polarity,1);
}
{
 const original=make();enableTectonics(original);
 Object.assign(original.players[2],{x:.5,y:.5});
 const rift=structuredClone(original);
 assert(realmCustomEvent(rift,rift.players[2],'earthquake').ok);
 advanceRealm(rift,20,[]);
 for(const s of [original,rift]){
  s.waterWaves=null;s.voxelFlow=null;
  assert(drawOceanWater(s,1)&&placeLooseWater(s,0,-1,1,false));
  for(let i=0;i<2;i++){s.time+=.43;tickVoxelTerrain(s);}
  assert.equal(Object.values(s.voxelWater).reduce((n,v)=>n+v,0),1);
  assert.equal(s.waterCycle.taken-s.waterCycle.returned,1);
 }
 assert.equal(original.voxelWater['0,-1'],1);
 const [u,v]=Object.keys(rift.voxelWater)[0].split(',').map(Number);assert(ht(rift,u,v)<ht(rift,0,-1)&&(u!==0||v!==-1),'the displaced bed reroutes actual conserved runoff downhill');
}
{
 const s=make();s.localDialogue=true;enableSlowerClock(s);
 assert(enableLivingFrontier(s)&&s.geology?.version===1);
 assert(!enableLivingFrontier(s),'save migration is idempotent');
}
{
 const s=make(),p=s.players[2];enableTectonics(s);
 assert(setRealmOptions(s,{voxelDynamics:0}).ok);
 Object.assign(p,{x:.5,y:.5});
 const result=realmCustomEvent(s,p,'earthquake');assert(result.ok);
 const nearest={},distant={},region=(cache,x)=>relief.regionMapStamp(cache,s,p,x-10,-11,x+10,11);
 const originRegion=region(nearest,0),awayRegion=region(distant,170);
 const f=s.geology.faults[0],side=o=>(o.x-f.x)*f.nx+(o.y-f.y)*f.ny;
 const spot=n=>({x:f.x+n*f.nx,y:f.y+n*f.ny});
 const b=s.buildings.hut={id:'hut',...spot(7),type:'tent',radius:1,hp:100};
 const rider=s.players[1]={...p,id:'p1',role:1};Object.assign(rider,{x:b.x+.1,y:b.y,inside:b.id});
 const a=s.drops.west={id:'west',...spot(-6),pack:{wood:1}};
 const c=s.drops.east={id:'east',...spot(6),pack:{stone:2}};
 const npc=s.people.bystander={id:'bystander',...spot(24),hp:100,bed:true,pack:{},food:90,water:90,mana:0,stamina:90};
 const w=wallRun({x:2,y:6},{x:2,y:8})[0];s.walls[w.id]=w;
 s.roads['6,0']='dirt';s.roadTypes['6,0']='home';
 s.nodes['-5,2']={kind:'stump',ready:s.time+250};
 writeVoxelSolid(s,5,0,2,'stone');assert.equal(voxelType(s,5,0),'stone');
 s.sedimentBed={'5,0':3,'5,1':-3};
 const bare={x:7,y:0},job=s.roadJobs.waiting={id:'waiting',phase:'waiting',route:[{...bare}],tiles:[{...bare}],project:'road',i:0,material:{wood:1}};
 assert(!s.roads['7,0']&&!s.tileEarth['7,0']&&!s.nodes['7,0']);
 const initial=[side(a),side(c),side(b)],edge={x:w.x,y:w.y};
 advanceRealm(s,5,[]);
 assert(region(nearest,0)>originRegion);assert.equal(region(distant,170),awayRegion,'a distant quake does not rebake this view');
 assert(side(a)<initial[0]-.20&&side(c)>initial[1]+.20&&side(b)>initial[2]);
 near(rider.x-b.x,.1);near(rider.y,b.y);
 const save=JSON.parse(JSON.stringify(s));
 advanceRealm(s,14,[]);advanceRealm(save,14,[]);
 assert.deepEqual(s.buildings,save.buildings);assert.deepEqual(s.walls,save.walls);
 assert.deepEqual(s.drops,save.drops);assert.deepEqual(s.nodes,save.nodes);
 assert.deepEqual(s.roads,save.roads);assert.deepEqual(s.roadJobs,save.roadJobs);
 assert.deepEqual(s.tileEarth,save.tileEarth);assert.deepEqual(s.voxelStrata,save.voxelStrata);assert.deepEqual(s.sedimentBed,save.sedimentBed);
 const [edit]=Object.keys(s.tileEarth);
 assert(edit!=='5,0'&&!s.voxelStrata['5,0']);
 assert.equal(s.tileEarth[edit],2);assert.equal(voxelType(s,...edit.split(',').map(Number)),'stone');
 assert.equal(s.sedimentBed[edit],3);assert.equal(Object.values(s.sedimentBed).reduce((a,b)=>a+b),0);
 assert.notEqual(cellKey(job.tiles[0].x,job.tiles[0].y),'7,0');
 assert.deepEqual(job.tiles[0],job.route[0]);assert.deepEqual(job.material,{wood:1});assert.deepEqual(s.plateTileOffsets,save.plateTileOffsets);
 assert(side(a)<initial[0]-1&&side(c)>initial[1]+1&&side(b)>initial[2]+1);
 assert(b.hp>95);assert.equal(npc.hp,100);near(side(npc),24);
 assert(w.shifted&&wallBlocks(s,w.x,w.y,.15)&&!wallBlocks(s,edge.x,edge.y,.15));
 const road=Object.keys(s.roads)[0].split(',').map(Number);assert.notDeepEqual(road,[6,0]);assert.equal(roadAt(s,...road),'dirt');
 const [node]=Object.entries(s.nodes).filter(([,v])=>v.kind==='stump');
 assert(node&&node[0]!=='-5,2'&&resourceAt(s,...node[0].split(',').map(Number))==='stump');
 near(rider.x-b.x,.1);near(rider.y,b.y);
 const host=make(456);enableTectonics(host);
 const moved=annexWorld(host,s);assert(moved.ok,moved.message);
 assert(wallBlocks(host,w.x+moved.offset.x,w.y+moved.offset.y,.15),'annexed wall keeps its displaced collision');
}
{
 const s=make(),p=s.players[2];enableTectonics(s);Object.assign(p,{x:124.5,y:4.5});
 assert(setRealmOptions(s,{voxelDynamics:0}).ok);
 const event=realmCustomEvent(s,p,'earthquake');assert(event.ok);
 const f=s.geology.faults[0],spot=n=>({x:f.x+n*f.nx,y:f.y+n*f.ny});
 const b=s.buildings.hut={id:'hut',...spot(-3),type:'tent',radius:1,hp:100};
 s.players[1]={...p,...spot(-3),inside:'hut',id:'p1',role:1};
 const supplies=s.drops.crate={id:'crate',...spot(-6),pack:{wood:4}};
 const ballista=s.ballistae.mount={id:'mount',...spot(6),role:2};
 const safe=s.drops.safe={id:'safe',...spot(14),pack:{stone:1}};
 const normal=o=>(o.x-f.x)*f.nx+(o.y-f.y)*f.ny;
 advanceRealm(s,5,[]);
 assert(b.hp>0&&normal(b)>-3&&normal(supplies)>-6&&normal(ballista)<6,'convergence is movement, not an instant damage toggle');
 advanceRealm(s,15,[]);
 assert(b.buried&&b.hp===0&&s.players[1].hp===0&&s.players[1].inside==null);
 assert(!s.drops.crate&&!s.ballistae.mount&&s.drops.safe===safe&&normal(safe)<14,'the fold crushes exposed objects, not everything in range');
 assert(s.director.journal.some(v=>v.type==='event.resolved'&&v.event===event.event&&v.crushed>=4));
}
{
 const s=make(),p=s.players[2];enableTectonics(s);
 Object.assign(p,{x:172.5,y:13.5});const a=s.drops.watch={id:'watch',x:p.x,y:p.y,pack:{wood:1}};
 const before={x:a.x,y:a.y};advanceRealm(s,24.5,[]);
 assert(Math.hypot(a.x-before.x,a.y-before.y)>.00001,'ordinary slow drift also carries objects away from the starter island');
}
console.log('PASS: plate carriage, safe riders and distant residents, moved walls/roads/resources, compressive burial, slow drift, deterministic saves/annexes, mountain relief and conserved runoff.');
{
 const s=make(),d=s.director;enableTectonics(s);
 assert(setRealmOptions(s,{hazards:3,worldEvents:0,townGrowth:0,voxelDynamics:0}).ok);
 d.lastSurvey=d.nextEvolution=1e9;
 s.buildings.anchor={id:'anchor',type:'flag',flag:'anchor',x:124.5,y:4.5,radius:.72,hp:100,stock:{},nextVisitor:1e9};
 s.geology.nextHazard=s.time;
 advanceRealm(s,.2,[]);
 assert(Object.keys(s.geology.strain).length,'observed fault pair tracks pressure');
 const pre=ht(s,124,4);
 for(let i=0;i<4;i++){s.time+=50;s.geology.nextDrift=s.time+100;advanceRealm(s,.2,[]);}
 assert.equal(s.geology.faults.length,0,'calendar time alone cannot trigger an earthquake');
 near(ht(s,124,4),pre);
 for(let i=0;i<70&&!s.geology.faults.length;i++){
  s.time=s.geology.nextDrift;advanceRealm(s,.2,[]);
 }
 assert.notEqual(ht(s,124,4),pre,'slow plate motion continually reshapes real heights');
 assert(s.geology.faults[0]?.event,'physical strain can trigger a rupture without a player action');
 const [rel]=d.journal.filter(row=>row.type==='geology.stress_released');
 assert(rel.stress>0&&rel.drift>0);
 assert(Object.values(s.geology.strain).some(v=>v.releasedAt===rel.drift));
 const copy=JSON.parse(JSON.stringify(s));
 advanceRealm(s,22,[]);advanceRealm(copy,22,[]);
 assert.deepEqual(copy.geology,s.geology,'fault evolution and cleared strain survive a reload');
}
console.log('PASS: accumulated drift triggers natural quakes, not elapsed wall time, and nearby settled sites need no active hero.');
