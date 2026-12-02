import assert from 'node:assert/strict';
import {createRealm,enableDirector,enableLivingFrontier,enableSlowerClock,enableTectonics,advanceRealm,realmCustomEvent} from './public/realms/sim.mjs';
import {SIDE,annexWorld,cellKey,terrain,plateField,groundHeight,setRealmOptions,waterAt,marineWaterAt,drawOceanWater} from './public/realms/world.mjs';
import {tickVoxelTerrain,placeLooseWater} from './public/realms/voxels.mjs';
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
 assert.deepEqual(s.earth,{'0,0':1});assert.deepEqual(s.tileEarth,{'0,0':2});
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
 assert.equal(rift.voxelWater['0,0'],1,'the displaced bed reroutes actual conserved runoff into the new lower rift');
}
{
 const s=make();s.localDialogue=true;enableSlowerClock(s);
 assert(enableLivingFrontier(s)&&s.geology?.version===1);
 assert(!enableLivingFrontier(s),'save migration is idempotent');
}
console.log('PASS: towering seeded ranges, 3.55× local relief and tall picking rays, gradual compressive and extensional quakes, slow ambient drift, one-time settlement/damage, save/annex integrity, real rerouted runoff and no phantom rift water.');
