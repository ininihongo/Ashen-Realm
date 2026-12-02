import {tickWaterWaves,splashWave,carryWaterFlow,waveDisplacement,waveBackwashReady,waterKineticHead,waterReflectFlow} from './waves.mjs';
import {SIDE,cellKey,groundHeight,groundCornerHeight,tidalCell,terrain,sameRealmLand,voxelType,looseWaterAt,nativeWaterAt,consumeNativeWater,returnOceanWater,marineWaterAt,realmOption,VOXEL_HEIGHT,MOBILE_WATER_LIMIT,waterSurfaceLevel,markWaterChanged,wallBlocks} from './world.mjs';

// A surface stack shares the existing earthwork height. A sparse record only
// names layers that differ from the locally generated substrate.
export const VOXEL_HAND_LIMIT=32,VOXEL_FRONT_MAX=480,VOXEL_EDIT_MAX=20_000;
const vsStep=.42,vsBudget=42,vsEps=1e-8;
const voxelOffsets=[[0,-1],[-1,0],[1,0],[0,1],[-1,-1],[1,-1],[-1,1],[1,1]];
const vsPoint=(x,y)=>({x:x+.5,y:y+.5});
const vsHeight=(s,x,y)=>groundHeight(s,x+.5,y+.5);
const vsEdit=(s,x,y)=>s.tileEarth?.[cellKey(x,y)]??0;
const vsMarkMap=s=>s.mapRevision=(s.mapRevision??0)+1;
const vsStructures=new WeakMap();
function voxelObstruction(s,x,y,from,solid){
 if(from&&wallBlocks(s,(from.x+x)/2+.5,(from.y+y)/2+.5))return true;
 // Hard construction, not naturally grown flora, supports banks and dams.
 let bucket=vsStructures.get(s);
 if(bucket?.time!==s.time||bucket?.buildings!==s.buildings){
  const footprints=new Set();
  for(const b of Object.values(s.buildings??{})){
   if(!b?.hp||b.type==='flag')continue;
   for(let j=Math.floor(b.y-b.radius);j<=Math.floor(b.y+b.radius);j++)for(let i=Math.floor(b.x-b.radius);i<=Math.floor(b.x+b.radius);i++){
    if(Math.hypot(i+.5-b.x,j+.5-b.y)<b.radius*.92)footprints.add(cellKey(i,j));
   }
  }
  bucket={time:s.time,buildings:s.buildings,footprints};vsStructures.set(s,bucket);
 }
 return bucket.footprints.has(cellKey(x,y))||(solid&&!!s.roads?.[cellKey(x,y)]);
}
function voxelBorder(s,x,y,u,v,solid){
 if(!sameRealmLand(s,vsPoint(x,y),vsPoint(u,v)))return false;
 return !voxelObstruction(s,u,v,{x,y},solid);
}
export function wakeVoxel(s,x,y,geological=false){
 const f=s.voxelFlow??={tick:0,next:s.time+vsStep,cursor:0,front:{}};
 for(const [dx,dy] of [[0,0],...voxelOffsets]){
  const k=cellKey(x+dx,y+dy);
  if(!Object.hasOwn(f.front,k)&&Object.keys(f.front).length>=VOXEL_FRONT_MAX)continue;
  if(geological)(f.fault??={})[k]=f.tick+26;
  f.front[k]=f.tick+26;
 }
}
// Release stressed slopes at a new fault seam, not simply because a
// player walked by or poured water. At most one chunk perimeter per event.
export function wakeVoxelFault(s,cx,cy){
 const west=cx*SIDE,north=cy*SIDE;
 for(let i=0;i<SIDE;i++){
  wakeVoxel(s,west+i,north,true);wakeVoxel(s,west+i,north+SIDE-1,true);
  wakeVoxel(s,west,north+i,true);wakeVoxel(s,west+SIDE-1,north+i,true);
 }
 wakeVoxel(s,west+SIDE/2,north+SIDE/2,true);
}
export function writeVoxelSolid(s,x,y,to,kind=null){
 const key=cellKey(x,y),previous=vsEdit(s,x,y),edits=s.tileEarth??={};
 if(to)edits[key]=to;else delete edits[key];
 if(s.footpaths)delete s.footpaths[key];
 if(s.treads)delete s.treads[key];
 const strata=s.voxelStrata?.[key];
 if(to<previous&&strata){
  for(let i=to+1;i<=previous;i++)delete strata[i];
  if(!Object.keys(strata).length)delete s.voxelStrata[key];
 }
 if(kind){
  const all=s.voxelStrata??={},top=all[key]??={};
  for(let i=previous+1;i<=to;i++){
   if(kind!==voxelType(s,x,y,i))top[i]=kind;
  }
  if(!Object.keys(top).length)delete all[key];
 }
}
export function exchangeVoxel(s,x,y,u,v,n,material){
 const a=vsEdit(s,x,y),b=vsEdit(s,u,v);
 if(a-n< -VOXEL_HAND_LIMIT||b+n>VOXEL_HAND_LIMIT||!b&&Object.keys(s.tileEarth??{}).length>=VOXEL_EDIT_MAX)return false;
 writeVoxelSolid(s,x,y,a-n);
 writeVoxelSolid(s,u,v,b+n,material);
 wakeVoxel(s,x,y,true);wakeVoxel(s,u,v,true);
 return true;
}
export function placeLooseWater(s,x,y,count,splash=true){
 const k=cellKey(x,y),water=s.voxelWater??={},n=water[k]??0;
 if(!Number.isInteger(count)||n+count<0||n+count>MOBILE_WATER_LIMIT||n===0&&count>0&&Object.keys(water).length>=VOXEL_EDIT_MAX)return false;
 if(n+count)water[k]=n+count;else delete water[k];
 wakeVoxel(s,x,y);markWaterChanged(s);if(splash&&count>0)splashWave(s,x,y,count);return true;
}
function transferVoxelWater(s,x,y,u,v,n,fromNative,drop){
 const source=cellKey(x,y),sink=!!s.waterCycle&&marineWaterAt(s,u,v);
 if(fromNative&&!s.waterFeeds&&!s.waters?.[source]&&Object.keys(s.waters??{}).length>=VOXEL_EDIT_MAX)return false;
 if(!sink&&!placeLooseWater(s,u,v,n,false))return false;
 if(fromNative){if(!consumeNativeWater(s,x,y,n))return false;wakeVoxel(s,x,y);}
 else placeLooseWater(s,x,y,-n);
 if(sink)returnOceanWater(s,n);
 carryWaterFlow(s,x,y,u,v,drop,sink);
 return true;
}
// Seed a bounded drip of finite springs and streams around active heroes.
// Already-running fronts continue in fog. No atlas-wide scan per frame.
export function noticeVoxelSources(s,active){
 if(!realmOption(s,'voxelDynamics'))return;
 const f=s.voxelFlow??={tick:0,next:s.time+vsStep,cursor:0,front:{}};
 if(s.time<(f.scanAt??0))return;
 f.scanAt=s.time+1.2;
 const tick=f.scanIndex??0;f.scanIndex=(tick+1)%7;
 for(const role of active){
  const p=s.players?.[role];if(!p||p.hp<=0)continue;
  const x=Math.floor(p.x)-5,y=Math.floor(p.y)-5;
  for(let j=tick;j<121;j+=7){
   const u=x+j%11,v=y+Math.floor(j/11);
   // Skip sea without loading any water state and do not wake dry sinks.
   if(!tidalCell(s,u,v)&&nativeWaterAt(s,u,v)>0&&(f.front[cellKey(u,v)]??-1)<f.tick)wakeVoxel(s,u,v);
  }
 }
}
function advanceVoxelWater(s,x,y,changed){
 const id=cellKey(x,y),q=looseWaterAt(s,x,y),native=q?0:nativeWaterAt(s,x,y);
 if(!(q||native)||!waveBackwashReady(s,x,y)||voxelObstruction(s,x,y,null,false))return false;
 const kind=terrain(s,x,y),bed=vsHeight(s,x,y);
 const sea=marineWaterAt(s,x,y,kind,bed);
 // Tide fills the generated coast but does not create finite inland runoff.
 if(sea){if(q&&s.waterCycle&&placeLooseWater(s,x,y,-q)){returnOceanWater(s,q);return true;}return false;}
 for(let step=0;step<2;step++){
  const from=waterSurfaceLevel(s,x,y,bed,kind);
  if(from===null)return step>0;
  const crest=waveDisplacement(s,x,y);
  let best=null;
  for(const [dx,dy] of voxelOffsets.slice(0,4)){
   const u=x+dx,v=y+dy,key=cellKey(u,v),n=looseWaterAt(s,u,v);
   if(changed.has(key)||n>=MOBILE_WATER_LIMIT||!voxelBorder(s,x,y,u,v,false))continue;
   const floor=vsHeight(s,u,v),head=waterSurfaceLevel(s,u,v,floor)??floor;
   // Kinetic head covers a small rise until spent. Walls still stop a
   // packet, and a dry depression never receives a unit without a donor.
   const lift=waterKineticHead(s,x,y,dx,dy),drop=from-head;
   const delta=drop+crest-waveDisplacement(s,u,v)+lift;
   if(delta<=VOXEL_HEIGHT+vsEps)continue;
   const a=x+(dx===1?1:0),b=y+(dy===1?1:0);
   const sill=Math.min(groundCornerHeight(s,a,b),groundCornerHeight(s,a+Math.abs(dy),b+Math.abs(dx)));
   if(from+crest+lift<=sill+vsEps)continue;
   if(!best||delta>best.delta+vsEps)best={u,v,delta,key,drop};
  }
  if(!best){if(!step)waterReflectFlow(s,x,y);return step>0;}
  const remaining=q?looseWaterAt(s,x,y):nativeWaterAt(s,x,y);
  if(!remaining||!transferVoxelWater(s,x,y,best.u,best.v,1,!q,best.drop))return step>0;
  changed.add(best.key);changed.add(id);
 }
 return true;
}
function advanceVoxelSolid(s,x,y,changed){
 const id=cellKey(x,y),depth=vsHeight(s,x,y),kind=voxelType(s,x,y);
 if(kind==='rubble'||vsEdit(s,x,y)<=-VOXEL_HAND_LIMIT||voxelObstruction(s,x,y,null,true))return false;
 let best=null;
 for(const [dx,dy] of voxelOffsets){
  const u=x+dx,v=y+dy,key=cellKey(u,v),delta=depth-vsHeight(s,u,v);
  if(changed.has(key)||vsEdit(s,u,v)>=VOXEL_HAND_LIMIT||!voxelBorder(s,x,y,u,v,true))continue;
  // Dirt has a resting slope. Stone requires an exposed, unsupported
  // cliff and a contiguous slab, and then becomes immobile rubble.
  const threshold=kind==='stone'?(dx&&dy?1.32:1.12):(dx&&dy?.65:.47);
  if(delta<=threshold+vsEps)continue;
  if(!best||delta>best.delta+vsEps)best={u,v,key,delta};
 }
 if(!best)return false;
 let layers=1;
 if(kind==='stone'){
  const top=vsEdit(s,x,y);
  while(layers<5&&voxelType(s,x,y,top-layers)==='stone')layers++;
  if(layers<3)return false;
  layers=Math.min(layers,Math.floor((best.delta-.48)/(.2+vsEps)),VOXEL_HAND_LIMIT+top,VOXEL_HAND_LIMIT-vsEdit(s,best.u,best.v));
  if(layers<3)return false;
 }
 if(!exchangeVoxel(s,x,y,best.u,best.v,layers,kind==='stone'?'rubble':'dirt'))return false;
 changed.add(id);changed.add(best.key);return true;
}
export function tickVoxelTerrain(s){
 const f=s.voxelFlow;
 if(!f||!realmOption(s,'voxelDynamics')||s.time+vsEps<f.next)return {water:0,solid:0};
 const dt=Math.min(3,Math.max(1,Math.floor((s.time-f.next)/vsStep)+1));
 f.next+=dt*vsStep;
 const keys=Object.keys(f.front);
 if(!keys.length){f.cursor=0;return {water:0,solid:0};}
 f.tick++;
 let water=0,solid=0;
 const wet=new Set(),earth=new Set(),n=Math.min(vsBudget,keys.length);
 for(let i=0;i<n;i++){
  const key=keys[(f.cursor+i)%keys.length],expires=f.front[key];
  if(expires<f.tick){delete f.front[key];if(f.fault)delete f.fault[key];continue;}
  const [x,y]=key.split(',').map(Number);
  if(!wet.has(key)&&advanceVoxelWater(s,x,y,wet))water++;
  if(f.tick%2===0&&(f.fault?.[key]??0)>=f.tick&&!earth.has(key)&&advanceVoxelSolid(s,x,y,earth))solid++;
 }
 f.cursor=(f.cursor+n)%Math.max(1,keys.length);
 if(solid)vsMarkMap(s);
 return {water,solid};
}

export function advanceVoxelWaves(s,active,climate){
 return tickWaterWaves(s,active,climate,{writeWater:placeLooseWater,blocked:(x,y,from)=>
  from?!voxelBorder(s,from.x,from.y,x,y,false):voxelObstruction(s,x,y,null,false)});
}
