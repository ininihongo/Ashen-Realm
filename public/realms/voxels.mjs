import {tickWaterWaves,splashWave,carryWaterFlow,waveDisplacement,waveBackwashReady,waterKineticHead,waterReflectFlow} from './waves.mjs';
import {SIDE,cellKey,groundHeight,groundCornerHeight,tidalCell,terrain,sameRealmLand,voxelType,looseWaterAt,nativeWaterAt,consumeNativeWater,returnOceanWater,marineWaterAt,realmOption,realmDayLength,roadAt,chunkAt,VOXEL_HEIGHT,MOBILE_WATER_LIMIT,waterSurfaceLevel,markWaterChanged,wallBlocks} from './world.mjs';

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
// Sediment is counted in hundredths of a terrain layer's world height.
// This ledger moves existing soil: bed change + suspended load always sums
// to zero. Micro-wear is independent of the player's tenth-unit earthwork.
const ER_STRESS_LIMIT=768,ER_LOAD_LIMIT=1024,ER_BED_LIMIT=12_000,ER_BED_DEPTH=36,ER_LOAD_DEPTH=9;
const erRainTime=s=>Math.max(90,realmDayLength(s));
function erProtected(s,x,y){
 const id=cellKey(x,y),claim=s.claims?.[cellKey(...chunkAt(x,y))];
 return (claim&&s.buildings[claim]?.generated)||voxelObstruction(s,x,y,null,true)||
  wallBlocks(s,x+.5,y+.5,.54)||!!(s.roads&&roadAt(s,x,y));
}
function erMoveBed(s,id,n){
 const bed=s.sedimentBed??={},h=(bed[id]??0)+n;
 if(h)bed[id]=h;else delete bed[id];
 vsMarkMap(s);markWaterChanged(s);
}
function erCanMoveBed(s,id,n){
 const bed=s.sedimentBed;
 return Math.abs((bed?.[id]??0)+n)<=ER_BED_DEPTH&&
  (bed?.[id]!==undefined||Object.keys(bed??{}).length<ER_BED_LIMIT);
}
function erCarry(s,x,y,u,v,units,energy){
 if(!s.waterCycle||!realmOption(s,'voxelDynamics'))return;
 const from=cellKey(x,y),to=cellKey(u,v),loads=s.sedimentLoad;
 const a=loads?.[from],b=loads?.[to];
 const delay=Math.max(6,erRainTime(s)*.024);
 const canLoad=()=>(s.sedimentLoad?.[to]?.units??0)<ER_LOAD_DEPTH&&
  (s.sedimentLoad?.[to]||Object.keys(s.sedimentLoad??{}).length<ER_LOAD_LIMIT);
 if(a&&canLoad()){
  const take=Math.min(a.units,units,ER_LOAD_DEPTH-(b?.units??0));
  loads[to]={units:(b?.units??0)+take,at:s.time+delay};
  a.units-=take;if(!a.units)delete loads[from];
 }
 // Pressure crests alone do not abrade: require an actual water packet,
 // above a bed-shear threshold. Credit leaks away during long dry periods.
 if(energy<.05||voxelType(s,x,y)!=='dirt')return;
 const er=s.erosion??={stress:{},next:0,cursor:0};
 let stress=er.stress[from];
 if(!stress){
  const ids=Object.keys(er.stress);
  if(ids.length>=ER_STRESS_LIMIT){
   const expired=ids.find(id=>s.time-er.stress[id].at>erRainTime(s));
   delete er.stress[expired??ids[0]];
  }
  stress=er.stress[from]={value:0,at:s.time};
 }
 const day=erRainTime(s),gap=Math.max(0,s.time-stress.at-8);
 stress.value=Math.min(1,Math.max(0,stress.value-gap/(day*2))+
  (Math.min(.50,energy)-.04)*1.7*units/day);
 stress.at=s.time;
 if(stress.value<1||!canLoad()||
    !erCanMoveBed(s,from,-1)||erProtected(s,x,y))return;
 const floor=vsHeight(s,x,y);
 // Ordinary weathering cannot dig a near-vertical notch into a natural bank.
 // Stop before the next centimeter would worsen an already steep edge.
 if(voxelOffsets.slice(0,4).some(([dx,dy])=>sameRealmLand(s,vsPoint(x,y),vsPoint(x+dx,y+dy))&&
    vsHeight(s,x+dx,y+dy)-floor>.23))return;
 erMoveBed(s,from,-1);
 const ledger=s.sedimentLoad??={},prior=ledger[to];
 ledger[to]={units:(prior?.units??0)+1,at:s.time+delay};
 stress.value=0;wakeVoxel(s,x,y);
}
function settleSediment(s){
 if(!s.sedimentLoad||!s.waterCycle||!realmOption(s,'voxelDynamics'))return;
 const er=s.erosion??={stress:{},next:0,cursor:0};
 if(s.time<er.next)return;
 er.next=s.time+2;
 const ids=Object.keys(s.sedimentLoad);if(!ids.length){er.cursor=0;return;}
 const n=Math.min(24,ids.length);
 for(let i=0;i<n;i++){
  const id=ids[(er.cursor+i)%ids.length],load=s.sedimentLoad[id];
  if(s.time<load.at)continue;
  const [x,y]=id.split(',').map(Number),floor=vsHeight(s,x,y);
  // A drained puddle can leave silt. A continuing current keeps moving it.
  // Roads, masonry, and established foundations are not filled or undercut.
  if(erProtected(s,x,y)||!erCanMoveBed(s,id,1)||voxelOffsets.slice(0,4).some(([dx,dy])=>
   sameRealmLand(s,vsPoint(x,y),vsPoint(x+dx,y+dy))&&floor-vsHeight(s,x+dx,y+dy)>.23))continue;
  erMoveBed(s,id,1);
  if(--load.units>0)load.at=s.time+Math.max(6,erRainTime(s)*.024);
  else delete s.sedimentLoad[id];
  wakeVoxel(s,x,y);
 }
 er.cursor=(er.cursor+n)%ids.length;
}
function transferVoxelWater(s,x,y,u,v,n,fromNative,drop){
 const source=cellKey(x,y),sink=!!s.waterCycle&&marineWaterAt(s,u,v);
 if(fromNative&&!s.waterFeeds&&!s.waters?.[source]&&Object.keys(s.waters??{}).length>=VOXEL_EDIT_MAX)return false;
 if(!sink&&!placeLooseWater(s,u,v,n,false))return false;
 if(fromNative){if(!consumeNativeWater(s,x,y,n))return false;wakeVoxel(s,x,y);}
 else placeLooseWater(s,x,y,-n);
 erCarry(s,x,y,u,v,n,Math.max(drop,waterKineticHead(s,x,y,u-x,v-y)));
 if(sink&&!returnOceanWater(s,n))return false;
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
 // Round-robin persistent liquid instead of a visibility-only scan.
 // Only cells with an open downhill head are reactivated. A still lake
 // uses no ongoing fine simulation, even when a player is nearby.
 if(s.time>=(f.remoteAt??0)){
  f.remoteAt=s.time+1.2;
  const pools=Object.keys(s.voxelWater??{}),stored=Object.keys(s.waterFeeds??{}),total=pools.length+stored.length;
  let scanned=0,woke=0;
  while(scanned<Math.min(total,36)&&woke<6){
   const i=(f.remoteCursor??0)%total,id=i<pools.length?pools[i]:stored[i-pools.length];
   f.remoteCursor=(i+1)%total;scanned++;
   if((f.front[id]??-1)>=f.tick)continue;
   const [u,v]=id.split(',').map(Number),head=waterSurfaceLevel(s,u,v);
   if(head===null||voxelObstruction(s,u,v,null,false))continue;
   const marine=marineWaterAt(s,u,v);
   if(marine?!!s.voxelWater?.[id]:voxelOffsets.slice(0,4).some(([dx,dy])=>{
    const a=u+dx,b=v+dy,ground=vsHeight(s,a,b);
    if(!voxelBorder(s,u,v,a,b,false))return false;
    const other=waterSurfaceLevel(s,a,b,ground)??ground;
    return head-other>VOXEL_HEIGHT+vsEps;
   })){wakeVoxel(s,u,v);woke++;}
  }
 }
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
 // An ordinary breaker sends a top layer up the beach, then its
 // actual backwash follows the open route to the sea. Don't make a
 // declining wave fill successively lower inland cells like a pump.
 const shore=s.waterWaves?.beach?.[id];
 if(shore&&q){
  const {x:u,y:v}=shore,dx=u-x,dy=v-y,key=cellKey(u,v);
  const from=waterSurfaceLevel(s,x,y,bed,kind),down=waterSurfaceLevel(s,u,v);
  const a=x+(dx===1?1:0),b=y+(dy===1?1:0);
  const sill=Math.min(groundCornerHeight(s,a,b),groundCornerHeight(s,a+Math.abs(dy),b+Math.abs(dx)));
  const lift=waterKineticHead(s,x,y,dx,dy);
  if(Math.abs(dx)+Math.abs(dy)===1&&down!==null&&from!==null&&from>down+.035&&from+lift>sill+vsEps&&
     marineWaterAt(s,u,v)&&voxelBorder(s,x,y,u,v,false)){
   if(changed.has(key))return false; // Retry an occupied outlet next pass, not inland.
   if(transferVoxelWater(s,x,y,u,v,1,false,from-down)){
    delete s.waterWaves.beach[id];changed.add(id);changed.add(key);return true;
   }
  }
  // A closed or newly raised sill is a real obstruction. Let gravity
  // route the water normally if the beach was physically blocked.
 }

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
 settleSediment(s);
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
