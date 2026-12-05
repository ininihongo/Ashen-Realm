import assert from 'node:assert/strict';
import {resolve} from 'node:path';
const root=resolve(process.argv[2]),load=n=>import(root+'/'+n+'.mjs');
const {createRealm,enableDirector,enableRetribution}=await load('sim');
const {enableOceanCycle}=await load('hydrology');
const {cellKey,terrain,drawOceanWater,looseWaterAt,groundHeight,waterSurfaceLevel,setRealmOptions}=await load('world');
const {placeLooseWater,wakeVoxel,tickVoxelTerrain,noticeVoxelSources,VOXEL_FRONT_MAX}=await load('voxels');
const X=-62,Y=-149;
function fixture({wall=false,bank=.63,height=28,activate=true}={}){
 const s=createRealm(1234,5);enableDirector(s);enableRetribution(s);enableOceanCycle(s);
 assert(setRealmOptions(s,{voxelDynamics:1,tideStrength:0,hazards:0,worldEvents:0,weatherIntensity:0}).ok);
 const set=(x,y,z)=>{
  const old=groundHeight(s,x+.5,y+.5),id=cellKey(x,y),step=Math.round((z-old)*10);
  (s.tileEarth??={})[id]=step;(s.sedimentBed??={})[id]=Math.round((z-old-step/10)*100);
 };
 for(let y=Y-3;y<=Y+5;y++)for(let x=X-3;x<=X+4;x++){
  let z=4.5;
  if(x===X&&y>=Y&&y<=Y+4)z=.45-(y-Y)*.024;
  if((x===X+1||x===X+2)&&y>=Y-1&&y<=Y+1)z=bank+(x-X-1)*.07+(y-Y)*.008;
  set(x,y,z);
 }
 assert.equal(terrain(s,X,Y),'river');
 if(wall){s.movedWalls=true;s.walls.levee={id:'levee',shifted:true,a:{x:X+1,y:Y-3},b:{x:X+1,y:Y+5}};}
 assert(drawOceanWater(s,height));assert(placeLooseWater(s,X,Y,height,false));
 if(!activate)delete s.voxelFlow;
 else wakeVoxel(s,X,Y);
 return s;
}
const total=s=>Object.values(s.voxelWater??{}).reduce((n,c)=>n+c,0);
function next(s,n){
 for(let i=0;i<n;i++){
  s.time=s.voxelFlow?.next??s.time+.5;
  noticeVoxelSources(s,[]);
  if(s.time<s.voxelFlow.next)s.time=s.voxelFlow.next;
  tickVoxelTerrain(s);
 }
}
const side=s=>[-1,0,1].reduce((t,v)=>t+looseWaterAt(s,X+1,Y+v)+looseWaterAt(s,X+2,Y+v),0);
{
 const s=fixture();
 assert(groundHeight(s,X+1.5,Y+.5)>groundHeight(s,X+.5,Y+.5));
 const prev=waterSurfaceLevel(s,X,Y);
 next(s,2);
 assert(side(s)>0,'deep water can overtop a higher bank when its surface stands above it');
 assert(looseWaterAt(s,X,Y+1)>0,'the current still runs downstream while excess goes sideways');
 next(s,34);
 assert(waterSurfaceLevel(s,X,Y)<=prev-1.4,'the pictured tall mound collapses into nearby low surfaces');
 assert(side(s)>=6,'a backed-up reach shares a meaningful amount instead of moving one thin line');
 assert.equal(total(s),28);
 assert.equal(s.waterCycle.taken-s.waterCycle.returned,28);
 assert(Object.keys(s.voxelFlow.front).length<=VOXEL_FRONT_MAX);
}
{
 const s=fixture();
 const before=6;
 for(const y of [Y-1,Y,Y+1]){
  assert(drawOceanWater(s,2));assert(placeLooseWater(s,X+1,y,2,false));
 }
 next(s,3);
 assert(side(s)>before,'the stack also feeds nearby water when its surface is lower');
 assert.equal(total(s),34);
}
{
 const s=fixture({bank:3.9});next(s,25);
 assert.equal(side(s),0,'the same tall stack cannot cross ground above its surface');
 assert.equal(total(s),28);
}
{
 const s=fixture({wall:true}),before=total(s);next(s,38);
 assert.equal(side(s),0,'a real wall still blocks direct and corner leakage');
 assert.equal(total(s),before);
}
{
 const s=fixture({height:1}),before=total(s);next(s,30);
 assert.equal(side(s),0,'a shallow stream cannot climb an un-overtopped dry bank');
 assert.equal(total(s),before);
}
{
 const s=fixture({activate:false});
 const restored=structuredClone(s);
 next(s,22);next(restored,22);
 assert(side(s)>0,'saved stacks reactivate in fog with no player or new rain nearby');
 assert.deepEqual(s.voxelWater,restored.voxelWater);
 assert.equal(total(s),28);
}
console.log('PASS: river bank pressure relief, downstream current, high-bank/dam protection, offscreen reload and exact volume conservation.');
