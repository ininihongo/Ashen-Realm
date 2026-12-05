import {tickWaterWaves,splashWave,carryWaterFlow,waveDisplacement,waterKineticHead,waterReflectFlow} from './waves.mjs';
import {syncGrassWater,SIDE,cellKey,groundHeight,groundCornerHeight,tidalCell,terrain,sameRealmLand,voxelType,looseWaterAt,nativeWaterAt,consumeNativeWater,returnOceanWater,marineWaterAt,realmOption,realmDayLength,roadAt,chunkAt,waterUnitHeight,mobileColumnLimit,waterSurfaceLevel,markWaterChanged,wallBlocks} from './world.mjs';

// A surface stack shares the existing earthwork height. A sparse record only
// names layers that differ from the locally generated substrate.
export const VOXEL_HAND_LIMIT=32,VOXEL_FRONT_MAX=480,VOXEL_EDIT_MAX=20_000;
const vsStep=.42,vsBudget=42,vsEps=1e-8,vsSpillHops=48,vsSpillBudget=144;
// Keep the same ceiling per round, but split ordinary work into three
// short slices. Real dam-break overflow still bypasses this scheduler.
export const WATER_FLOW_SLICE=vsStep/3,WATER_FLOW_SLICE_CAP=vsBudget/3;
const RETURN_MEMORY=5.2;
const waterStepPace=s=>s.waterFlowPace===2?2:1;
export function initializeSteadyWater(s,fast=false){
 const changed=s.steadyWater!==1||fast&&s.waterFlowPace!==2;
 s.steadyWater=1;
 if(fast&&s.waterFlowPace!==2){
  s.waterFlowPace=2;
  if(s.voxelFlow)s.voxelFlow.next=Math.min(s.voxelFlow.next??Infinity,s.time+WATER_FLOW_SLICE/2);
  if(s.waterWaves){
   s.waterWaves.next=Math.min(s.waterWaves.next??Infinity,s.time+.09);
   s.waterWaves.publishAt=Math.min(s.waterWaves.publishAt??0,s.time+.18);
  }
 }
 return changed;
}
function rememberArrival(s,x,y,u,v){
 if(s.steadyWater!==1)return;
 const f=s.voxelFlow,id=cellKey(u,v);
 if(!f?.front[id])return;
 const routes=f.arrivals??={};
 (routes[id]??={})[cellKey(x,y)]=s.time+RETURN_MEMORY/waterStepPace(s);
}
function isReturnRoute(s,a,b){
 return s.steadyWater===1&&(s.voxelFlow?.arrivals?.[a.id]?.[b.id]??-1)>s.time;
}
const vsCardinal=[[0,-1],[-1,0],[1,0],[0,1]];
const voxelOffsets=[...vsCardinal,[-1,-1],[1,-1],[-1,1],[1,1]];
// Sub-tenth discharge is carried as a work credit, not as water. On a
// coarse grid, resistance mainly comes from the bed/banks rather than
// simulating molecular viscosity per voxel. The scaled rough-channel
// approximation uses depth^(2/3)*sqrt(slope)/roughness: thin films have
// more drag and steep/deep channels carry more water per update.
const VS_RIVER_SLOPE=.0015,VS_RIVER_HEAD=.0006;
export function riverPacketRate(depth,slope,diagonal=false){
 if(!(depth>0&&slope>0))return 0;
 const rough=.048+.035/(1+14*depth)+(diagonal?.008:0);
 return Math.min(3,vsStep*2.2*Math.pow(Math.min(1.25,depth),2/3)*Math.sqrt(Math.min(.9,slope))/rough);
}
const riverGrade=(a,b)=>a.kind==='river'&&(b.kind==='river'||b.sea)&&a.bed-b.bed>=VS_RIVER_SLOPE;
// Sub-tenth differences across a newly excavated cross-section come
// from integer depth quantization. Move actual tenths down a sufficient
// free-surface gradient, not toward a deep bed under a level surface.
const riverDepthThreshold=(s,a,b,downhill,unit)=>downhill&&!s.riverBeds?.[cellKey(a.x,a.y)]&&!s.riverBeds?.[cellKey(b.x,b.y)]?VS_RIVER_HEAD:unit;

// One packet clears an ordinary raised sill. The wet channel adds a
// second packet of slack on its rising banks, so a single packet does not
// slosh onto dry land and immediately fall back into the same reach.
const bankHead=(a,b,rim,unit)=>rim+unit*(a.kind==='river'&&b.bed>a.bed+.006?2:1);
const vsPoint=(x,y)=>({x:x+.5,y:y+.5});
const vsHeight=(s,x,y)=>groundHeight(s,x+.5,y+.5);
const vsEdit=(s,x,y)=>s.tileEarth?.[cellKey(x,y)]??0;
const vsMarkMap=s=>s.mapRevision=(s.mapRevision??0)+1;
const vsStructures=new WeakMap(),vsFrontCounts=new WeakMap(),vsLooseCounts=new WeakMap();
function vsFrontCount(front){
 let n=vsFrontCounts.get(front);
 if(n===undefined){n=Object.keys(front).length;vsFrontCounts.set(front,n);}
 return n;
}
function voxelObstruction(s,x,y,from,solid){
 if(from&&wallBlocks(s,(from.x+x)/2+.5,(from.y+y)/2+.5))return true;
 // A building does not dam the whole tile. Water can wet its footprint
 // and drain away from it; actual walls are the barriers.
 if(!solid)return false;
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
 const f=s.voxelFlow??={tick:0,next:s.time+(s.waterFlowPace===2?WATER_FLOW_SLICE/2:vsStep),cursor:0,front:{}};
 for(const [dx,dy] of [[0,0],...voxelOffsets]){
  const k=cellKey(x+dx,y+dy);
  if(!Object.hasOwn(f.front,k)){
   const n=vsFrontCount(f.front);if(n>=VOXEL_FRONT_MAX)continue;
   vsFrontCounts.set(f.front,n+1);
  }
  if(geological)(f.fault??={})[k]=f.tick+26*waterStepPace(s);
  f.front[k]=Math.max(f.tick+26,f.fault?.[k]??0);
 }
}
// Local earthworks must react even when the general front is busy
// processing a long river. Reserve the next slice for wet neighbors.
export function wakeVoxelEdit(s,x,y){
 wakeVoxel(s,x,y);
 const f=s.voxelFlow,urgent=f.urgent??={},queue=Object.keys(urgent);
 for(const [dx,dy] of [[0,0],...voxelOffsets]){
  const u=x+dx,v=y+dy,id=cellKey(u,v);
  if(!looseWaterAt(s,u,v)&&!nativeWaterAt(s,u,v))continue;
  if(!Object.hasOwn(urgent,id)&&queue.length>=32)delete urgent[queue.shift()];
  if(!Object.hasOwn(urgent,id))queue.push(id);
  urgent[id]=f.tick+6;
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
 const k=cellKey(x,y),water=s.voxelWater??={},n=water[k]??0,after=n+count;
 if(!Number.isInteger(count)||after<0||after>mobileColumnLimit(s))return false;
 const revision=s.waterRevision??0;
 let census=vsLooseCounts.get(water);
 if(census?.revision!==revision)census=null;
 if((n===0)!==(after===0)){
  const size=census?.size??Object.keys(water).length;
  if(!n&&size>=VOXEL_EDIT_MAX)return false;
  census={size:size+(after?1:-1)};
 }
 if(after)water[k]=after;
 else{delete water[k];if(s.voxelFlow?.arrivals)delete s.voxelFlow.arrivals[k];}
 if((n===0)!==(n+count===0))syncGrassWater(s,x,y);
 wakeVoxel(s,x,y);markWaterChanged(s);
 if(census){census.revision=s.waterRevision;vsLooseCounts.set(water,census);}
 if(splash&&count>0){
  splashWave(s,x,y,count);
  if(n+count>=2&&s.waterCycle&&realmOption(s,'voxelDynamics'))instantOverflowAt(s,x,y);
 }
 return true;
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
 if(vsCardinal.some(([dx,dy])=>sameRealmLand(s,vsPoint(x,y),vsPoint(x+dx,y+dy))&&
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
  if(erProtected(s,x,y)||!erCanMoveBed(s,id,1)||vsCardinal.some(([dx,dy])=>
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
 if((fromNative?nativeWaterAt(s,x,y):looseWaterAt(s,x,y))<n)return false;
 if(fromNative&&!s.waterFeeds&&!s.waters?.[source]&&Object.keys(s.waters??{}).length>=VOXEL_EDIT_MAX)return false;
 if(!sink&&!placeLooseWater(s,u,v,n,false))return false;
 if(fromNative){if(!consumeNativeWater(s,x,y,n))return false;wakeVoxel(s,x,y);}
 else placeLooseWater(s,x,y,-n);
 erCarry(s,x,y,u,v,n,Math.max(drop,waterKineticHead(s,x,y,u-x,v-y)));
 if(sink&&!returnOceanWater(s,n))return false;
 if(!sink)rememberArrival(s,x,y,u,v);
 carryWaterFlow(s,x,y,u,v,drop,sink,terrain(s,x,y)==='river'&&(sink||terrain(s,u,v)==='river'),n);
 return true;
}
function vsSill(s,a,b){
 const dx=b.x-a.x,dy=b.y-a.y,x=a.x+(dx>0?1:0),y=a.y+(dy>0?1:0);
 return Math.min(groundCornerHeight(s,x,y),groundCornerHeight(s,x+Math.abs(dy),y+Math.abs(dx)));
}
function waterEdgeRim(s,a,b,column){
  if(!voxelBorder(s,a.x,a.y,b.x,b.y,false))return Infinity;
  const dx=b.x-a.x,dy=b.y-a.y;
  if(!dx||!dy)return vsSill(s,a,b);
  // A diagonal can share through an open corner, never across a wall
  // or between two shoulders higher than the current water surface.
  const u=column(a.x+dx,a.y),v=column(a.x,a.y+dy);
 const linked=u=>voxelBorder(s,a.x,a.y,u.x,u.y,false)&&voxelBorder(s,u.x,u.y,b.x,b.y,false);
 if(!linked(u)||!linked(v))return Infinity;
 // Do not use the sea as an intermediate bridge to a dry cell.
 // Water entering it returns to the reservoir, even at a diagonal.
 const rim=u=>!b.sea&&(u.sea??marineWaterAt(s,u.x,u.y,undefined,u.bed))?Infinity:
  Math.max(u.bed,vsSill(s,a,u),vsSill(s,u,b));
 return Math.min(rim(u),rim(v));
}
function spillColumn(s,x,y){
 const bed=vsHeight(s,x,y),kind=terrain(s,x,y),sea=marineWaterAt(s,x,y,kind,bed);
 return {x,y,id:cellKey(x,y),bed,kind,sea,head:waterSurfaceLevel(s,x,y,bed,kind,sea)};
}
// A bucket creates a local head deficit even when the rotating solver
// is busy elsewhere. Redistribute real freshwater along at most three
// connected edges immediately. A one-packet difference is allowed for
// this vacancy only; the ordinary solver still rests at that precision.
export function refillRiverIntake(s,x,y){
 if(!s.waterFeeds||!realmOption(s,'voxelDynamics'))return 0;
 const surveyed=id=>!!s.riverBeds?.[id]||Object.hasOwn(s.waterFeeds,id);
 if(!surveyed(cellKey(x,y)))return 0;
 const unit=waterUnitHeight(s),initial=spillColumn(s,x,y),seen=new Set([initial.id]);
 const channel=q=>!q.sea&&(!!s.riverBeds?.[q.id]||q.kind==='river'&&Object.hasOwn(s.waterFeeds,q.id));
 if(!channel(initial))return 0;
 const column=(u,v)=>spillColumn(s,u,v);
 const choose=(to,headGap)=>{
  if(looseWaterAt(s,to.x,to.y)>=mobileColumnLimit(s))return null;
  const target=to.head??to.bed;
  let best=null,back=null;
  for(const [dx,dy] of voxelOffsets){
   const u=to.x+dx,v=to.y+dy,id=cellKey(u,v);
   if(seen.has(id)||!surveyed(id)||!(s.waterFeeds[id]>0||s.voxelWater?.[id]>0))continue;
   const from=column(u,v);
   if(!channel(from)||from.head===null)continue;
   const loose=looseWaterAt(s,from.x,from.y),drop=from.head-target;
   if(drop+vsEps<headGap||!loose&&!nativeWaterAt(s,from.x,from.y))continue;
   const rim=waterEdgeRim(s,from,to,column);
   if(from.head<=rim+vsEps||to.bed>from.bed+.006&&from.head<=bankHead(from,to,Math.max(rim,to.bed),unit)+vsEps)continue;
   // Avoid undoing the current if another viable route is open.
   const candidate={from,drop,native:!loose};
   if(isReturnRoute(s,from,to)){if(!back||drop>back.drop+vsEps)back=candidate;}
   else if(!best||drop>best.drop+vsEps)best=candidate;
  }
  return best??back;
 };
 const pull=(to,gap)=>{
  const z=choose(to,gap);
  if(!z||!transferVoxelWater(s,z.from.x,z.from.y,to.x,to.y,1,z.native,z.drop))return null;
  return column(z.from.x,z.from.y);
 };
 let to=initial,filled=0;
 for(let hop=0;hop<3;hop++){
  const from=pull(to,unit);if(!from)break;
  if(!hop)filled++;
  seen.add(from.id);to=from;
 }
 // Also help level a hole left by earlier draws. Unlike the new single
 // vacancy, these extra transfers need a two-packet gap, so they cannot
 // just move a dip from one equally low stack to the next.
 seen.clear();seen.add(initial.id);
 for(let i=0;i<3;i++){
  const from=pull(column(x,y),2*unit);if(!from)break;
  filled++;
 }
 return filled;
}
function spillEdge(s,a,b){
 const unit=waterUnitHeight(s);
 if(a.head===null||!voxelBorder(s,a.x,a.y,b.x,b.y,false)||!b.sea&&looseWaterAt(s,b.x,b.y)>=mobileColumnLimit(s))return null;
 const sill=vsSill(s,a,b),rim=Math.max(sill,b.bed),drop=a.head-(b.head??b.bed);
 const clears=a.head>bankHead(a,b,rim,unit)+vsEps,raised=clears&&rim>a.bed+.035;
 // A rising bed is not an uphill flow when the donor surface already
 // stands higher than the neighboring ground and water behind the rim.
 if(drop<=unit+vsEps||a.head<=sill+vsEps||b.bed>a.bed+.006&&!clears)return null;
 return {b,drop,raised,rim};
}
// Once a real lip overtops the released packet traverses an open descending
// reach in the same update. Only that packet may advance, not the pre-existing
// stock of pools it passes. Every edge is checked and every unit is conserved.
function postponeVoxelSpill(s,a,b,stock){
 const f=s.voxelFlow;if(!f||b.sea||stock<=0)return;
 const pending=f.overflows??={};
 if(!pending[b.id]&&Object.keys(pending).length>=24)return;
 pending[b.id]={ux:a.x,uy:a.y,x:b.x,y:b.y,stock:Math.min(mobileColumnLimit(s),(pending[b.id]?.stock??0)+stock),until:s.time+8};
}
function cascadeVoxelSpill(s,a,b,stock,budget){
 const unit=waterUnitHeight(s);
 const seen=new Set([a.id]);
 let step=0;
 for(;step<vsSpillHops&&budget.left>0&&stock>0&&!b.sea;step++){
  if(seen.has(b.id)||voxelObstruction(s,b.x,b.y,null,false))return;
  seen.add(b.id);
  const from=spillColumn(s,b.x,b.y);let best=null,back=null;
  for(const [dx,dy] of vsCardinal){
   const to=spillColumn(s,from.x+dx,from.y+dy);
   const returning=isReturnRoute(s,from,to);
   if(seen.has(to.id)&&!(returning&&to.id===a.id))continue;
   const e=spillEdge(s,from,to);if(!e)continue;
   if(returning){if(!back||e.drop>back.drop+vsEps)back=e;}
   else if(!best||e.drop>best.drop+vsEps)best=e;
  }
  const returning=!best&&!!back;
  best??=back;
  if(!best)return;
  const above=Math.max(0,1+Math.floor((from.head-bankHead(from,best.b,best.rim,unit)-vsEps)/unit));
  const n=Math.min(stock,looseWaterAt(s,from.x,from.y),best.b.sea?stock:mobileColumnLimit(s)-looseWaterAt(s,best.b.x,best.b.y),
   best.b.bed>from.bed+.006?above:stock,Math.max(1,Math.ceil((best.drop-unit)/(unit*(best.b.sea?1:2)))),budget.left);
  if(n<1||!transferVoxelWater(s,from.x,from.y,best.b.x,best.b.y,n,false,best.drop))return;
  budget.left-=n;
  if(returning)return; // An open cul-de-sac drains once, not in a same-tick cycle.
  stock=n;a=from;b=best.b;
 }
 if(stock>0&&!b.sea&&(step>=vsSpillHops||budget.left<=0))postponeVoxelSpill(s,a,b,stock);
}
function resumeVoxelSpills(s,f,budget){
 let n=0;
 for(const [id,p] of Object.entries(f.overflows??{})){
  if(budget.left<=0||n++>=4)break;
  delete f.overflows[id];
  const stock=Math.min(p.stock,looseWaterAt(s,p.x,p.y));
  if(stock<=0||s.time>p.until)continue;
  cascadeVoxelSpill(s,{x:p.ux,y:p.uy,id:cellKey(p.ux,p.uy)},spillColumn(s,p.x,p.y),stock,budget);
 }
}
const markVoxelSpill=s=>s.waterSpillRevision=(s.waterSpillRevision??0)+1;
// A player pour or new rainfall can trigger overflow without waiting for
// the next periodic terrain pass. Leave ordinary shallow spreading batched.
function instantOverflowAt(s,x,y){
 const a=spillColumn(s,x,y);
 if(a.sea||voxelObstruction(s,x,y,null,false))return;
 const budget={left:vsSpillBudget};let n=0;
 for(;n<4&&budget.left>0;n++){
  const from=n?spillColumn(s,x,y):a;if(from.head===null)break;
  let best=null,back=null;
  for(const [dx,dy] of vsCardinal){
   const b=spillColumn(s,x+dx,y+dy),e=spillEdge(s,from,b);if(!e)continue;
   if(isReturnRoute(s,from,b)){if(!back||e.drop>back.drop+vsEps)back=e;}
   else if(!best||e.drop>best.drop+vsEps)best=e;
  }
  best??=back;
  if(!best?.raised||!transferVoxelWater(s,x,y,best.b.x,best.b.y,1,false,best.drop))break;
  budget.left--;cascadeVoxelSpill(s,a,best.b,1,budget);
 }
 if(n)markVoxelSpill(s);
}
// The bed stock is drawn explicitly by gatherers, not scheduled as a
// moving packet. A real new loose packet wakes the channel normally.
function heldRiverBed(s,x,y,id=cellKey(x,y),kind=terrain(s,x,y)){
 const held=s.waterFeeds?.[id]??0;
 if(s.waterFlowPace!==2||held<=0||(kind!=='river'&&kind!=='sand'))return 0;
 if(s.riverBeds?.[id])return Math.min(3,held);
 return held<=2&&s.riverChart?.[cellKey(...chunkAt(x,y))]===2?held:0;
}
// Seed a bounded drip of finite springs and streams around active heroes.
// Already-running fronts continue in fog. No atlas-wide scan per frame.
export function noticeVoxelSources(s,active){
 if(!realmOption(s,'voxelDynamics'))return;
 const unit=waterUnitHeight(s);
 const f=s.voxelFlow??={tick:0,next:s.time+(s.waterFlowPace===2?WATER_FLOW_SLICE/2:vsStep),cursor:0,front:{}};
 if(s.time<(f.scanAt??0))return;
 f.scanAt=s.time+1.2/waterStepPace(s);
 // Round-robin persistent liquid instead of a visibility-only scan.
 // Only cells with an open downhill head are reactivated. A still lake
 // uses no ongoing fine simulation, even when a player is nearby.
 if(s.time>=(f.remoteAt??0)){
  f.remoteAt=s.time+1.2/waterStepPace(s);
  const pools=Object.keys(s.voxelWater??{}),stored=Object.keys(s.waterFeeds??{}),total=pools.length+stored.length;
  let scanned=0,woke=0;
  while(scanned<Math.min(total,36)&&woke<6){
   const i=(f.remoteCursor??0)%total,id=i<pools.length?pools[i]:stored[i-pools.length];
   f.remoteCursor=(i+1)%total;scanned++;
   if((f.front[id]??-1)>=f.tick)continue;
   const [u,v]=id.split(',').map(Number);
   if(!s.voxelWater?.[id]&&heldRiverBed(s,u,v,id)===(s.waterFeeds?.[id]??-1))continue;
   const head=waterSurfaceLevel(s,u,v);
   if(head===null||voxelObstruction(s,u,v,null,false))continue;
   const marine=marineWaterAt(s,u,v),a={x:u,y:v,bed:vsHeight(s,u,v),kind:terrain(s,u,v)};
   const column=(x,y)=>({x,y,bed:vsHeight(s,x,y),kind:terrain(s,x,y)});
   if(marine?!!s.voxelWater?.[id]:voxelOffsets.some(([dx,dy])=>{
    const b=column(u+dx,v+dy);b.sea=marineWaterAt(s,b.x,b.y,undefined,b.bed);
    const other=waterSurfaceLevel(s,b.x,b.y,b.bed,undefined,b.sea)??b.bed;
    if(head-other<=riverDepthThreshold(s,a,b,riverGrade(a,b),unit)+vsEps)return false;
    const sill=waterEdgeRim(s,a,b,column);
    return head>sill+vsEps&&(b.bed<=a.bed+.006||head>bankHead(a,b,Math.max(sill,b.bed),unit)+vsEps);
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
   if(!tidalCell(s,u,v)&&nativeWaterAt(s,u,v)>0&&(f.front[cellKey(u,v)]??-1)<f.tick&&heldRiverBed(s,u,v)!==s.waterFeeds?.[cellKey(u,v)])wakeVoxel(s,u,v);
  }
 }
}
// Propose the compatible edge transfers from a common snapshot, then
// apply the volume ledger. A tile can receive from upstream and let its
// own existing water continue downstream in one pass. Arriving water
// cannot jump a second tile that same pass.
function vsWaterPass(s,cells,budget){
 const unit=waterUnitHeight(s);
 const cache=new Map(),incoming=new Map(),outlet=[],edges=[],touched=new Set();
 const flow=s.voxelFlow,riverCredits=flow.riverCredits??={};
 let riverCreditCount=Object.keys(riverCredits).length;
 const water=(x,y)=>{
  const id=cellKey(x,y);let q=cache.get(id);if(q)return q;
  const bed=vsHeight(s,x,y),kind=terrain(s,x,y),sea=marineWaterAt(s,x,y,kind,bed);
  const head=waterSurfaceLevel(s,x,y,bed,kind,sea),loose=looseWaterAt(s,x,y);
  q={id,x,y,bed,head,kind,sea,loose};cache.set(id,q);return q;
 };
 const reserve=(a,b,drop,native,spill=false,beach=false)=>{
  if(!b.sea||!s.waterCycle)incoming.set(b.id,(incoming.get(b.id)??0)+1);
  edges.push({a,b,n:1,drop,native,spill,beach});
 };
 for(const {x,y} of cells){
  const a=water(x,y),{id,bed,head,loose,sea}=a;
  if(head===null||voxelObstruction(s,x,y,null,false))continue;
  if(sea){if(loose&&s.waterCycle)outlet.push(a);continue;}
  const native=loose?0:nativeWaterAt(s,x,y);
  // The finite shallow stock of a surveyed channel is its wetted bed,
  // not a detached packet. Only runoff above it travels as bulk flow.
  // The player can still withdraw that stock; the solver never refills
  // it magically after the one-time survey.
  const held=loose?0:heldRiverBed(s,x,y,id,a.kind);
  const stock=loose||Math.max(0,native-held);
  if(!stock)continue;
  const crest=waveDisplacement(s,x,y),beach=s.waterWaves?.beach?.[id];
  let backwash=null;
  if(beach&&loose){
   const {x:u,y:v}=beach,dx=u-x,dy=v-y;
   if(Math.abs(dx)+Math.abs(dy)===1){
    const b=water(u,v),lift=waterKineticHead(s,x,y,dx,dy);
    if(b.sea&&b.bed<=bed+vsEps&&b.head!==null&&head>b.head+.035&&head+lift>vsSill(s,a,b)+vsEps&&voxelBorder(s,x,y,u,v,false)){
     if(s.steadyWater===1)backwash=b;
     else{reserve(a,b,head-b.head,false,false,true);continue;}
    }
   }
  }
  // Start with one conserved liquid packet per eligible edge.
  // Start at the lowest target surface, then consider its solid bed.
  // Equal-height ground can spread water; a lower bed can keep the
  // last packet moving. A one-packet head difference rests instead
  // of swapping back and forth forever at the ledger's precision.
  let candidates=[];
  for(const [dx,dy] of voxelOffsets){
   const b=water(x+dx,y+dy),arriving=incoming.get(b.id)??0;
   if(b.loose+arriving>=mobileColumnLimit(s)&&!b.sea)continue;
   const sill=waterEdgeRim(s,a,b,water);
   if(head<=sill+vsEps||b.bed>bed+.006&&head<=bankHead(a,b,Math.max(sill,b.bed),unit)+vsEps)continue;
   const target=(b.head??b.bed)+arriving*unit;
   const downhill=riverGrade(a,b);
   const beachReturn=backwash===b,minDrop=beachReturn?.035:riverDepthThreshold(s,a,b,downhill,unit);
   if(head-target<=minDrop+vsEps)continue;
   const lift=waterKineticHead(s,x,y,dx,dy);
   const pressure=Math.max(-.03,Math.min(.03,crest-waveDisplacement(s,b.x,b.y)))+lift*.25;
   candidates.push({b,sill,target,pressure,downhill,diagonal:!!(dx&&dy),minDrop,beachReturn,returning:beachReturn||isReturnRoute(s,a,b)});
  }
  // Only evaluate against passable destinations that can actually accept
  // volume. A wall, higher water head, or full stack isn't an alternative.
  if(s.steadyWater===1&&candidates.some(z=>!z.returning))candidates=candidates.filter(z=>!z.returning);
  // Low flow follows the channel. A backed-up stack also needs routes
  // to lower *surfaces* on its sides. Keep those routes independent of
  // the friction budget of the downstream face, but only under real head.
  const relief=a.kind==='river'&&loose>=3&&candidates.some(z=>!z.downhill&&
   head-Math.max(z.target,z.sill,z.b.bed)>2*unit+vsEps);
  candidates.sort((u,v)=>(relief?0:Number(v.downhill)-Number(u.downhill))||u.target-v.target||u.b.bed-v.b.bed||
   v.pressure-u.pressure||Number(u.diagonal)-Number(v.diagonal)||u.b.y-v.b.y||u.b.x-v.b.x);
  const preferred=candidates.find(z=>z.downhill),metered=a.kind==='river'&&!!preferred;
  let quota=Infinity,credit=0;
  if(metered){
   const delta=Math.max(a.bed-preferred.b.bed,head-preferred.target);
   const prior=riverCredits[id],dt=prior?Math.min(5,Math.max(1,flow.tick-prior.tick)):1;
   const rate=riverPacketRate(head-bed,delta/(preferred.diagonal?Math.SQRT2:1),preferred.diagonal);
   credit=Math.min(s.waterPacking===80?6.999:3.999,(prior?.credit??0)+dt*rate*(s.waterPacking===80?2:1));quota=Math.floor(credit+vsEps);
   // Persist a shallow active channel through the front rotation, never
   // minting volume. Credit is pruned with the bounded terrain front.
   if(Object.hasOwn(flow.front,id))flow.front[id]=flow.tick+26;
  }
  let sent=0,channelSent=0;
  const sourceHead=()=>loose||s.riverBeds?.[id]?head-sent*unit:bed+Math.min((a.kind==='river'?2.4:1.9)*unit,(stock+held-sent)*unit);
  const send=(z)=>{
   const {b,sill,diagonal,downhill,minDrop,beachReturn}=z,from=sourceHead(),target=(b.head??b.bed)+(incoming.get(b.id)??0)*unit;
   const drop=from-target,rim=Math.max(sill,b.bed);
   // Flood overflow must still clear the bank and one whole packet. It
   // does not become an artificial side entrance at low-flow heights.
   const decompress=relief&&!downhill&&from-Math.max(rim,target)>2*unit+vsEps;
   if(metered&&!downhill&&from<=rim+unit+vsEps)return false;
   if(sent>=stock||!decompress&&channelSent>=quota||drop<=minDrop+vsEps||from<=sill+vsEps||
      b.loose+(incoming.get(b.id)??0)>=mobileColumnLimit(s)&&!b.sea)return false;
   const clears=from>bankHead(a,b,rim,unit)+vsEps;
   if(b.bed>bed+.006&&!clears)return false;
   reserve(a,b,drop,!loose,!diagonal&&clears&&rim>bed+.035,beachReturn);
   sent++;if(!decompress)channelSent++;
   return true;
  };
  let lowest=null;
  for(const z of candidates){
   // A low outlet catches the bulk of a drop. Do not spread over a
   // nearly level shoulder while the lower routes still have room.
   if(!relief&&lowest&&z.target>lowest.target+.20+vsEps){
    for(let i=0;i<2;i++){
     const t=(lowest.b.head??lowest.b.bed)+(incoming.get(lowest.b.id)??0)*unit;
     if(z.target<=t+.20+vsEps||!send(lowest))break;
    }
    const t=(lowest.b.head??lowest.b.bed)+(incoming.get(lowest.b.id)??0)*unit;
    if(z.target>t+.20+vsEps&&sourceHead()-t>unit+vsEps)break;
   }
   if(send(z)&&!lowest)lowest=z;
  }
  // Give each viable neighbor its first share before moving a second
  // packet. Keep the same staggered cell budget and never spend arrivals.
  if(s.waterPacking===80&&lowest){
   const level=lowest.target;
   for(const z of candidates){
    if(!relief&&z.target>level+.20+vsEps)continue;
    send(z);
   }
  }
  if(metered){
   if(riverCredits[id]||riverCreditCount<VOXEL_FRONT_MAX){
    if(!riverCredits[id])riverCreditCount++;
    riverCredits[id]={credit:Math.min(.999,Math.max(0,credit-channelSent)),tick:flow.tick};
   }
  }else{
   if(riverCredits[id]){delete riverCredits[id];riverCreditCount--;}
   if(!sent)waterReflectFlow(s,x,y);
  }
 }
 // Debit the ocean catchments independently of new arrivals; they cannot
 // reinject the finite stock into another terrestrial tile.
 for(const a of outlet){
  if(placeLooseWater(s,a.x,a.y,-a.loose)){returnOceanWater(s,a.loose);touched.add(a.id);}
 }
 const spills=[];
 for(const {a,b,n,drop,native,beach,spill} of edges){
  if(n&&transferVoxelWater(s,a.x,a.y,b.x,b.y,n,native,drop)){
   if(beach&&s.waterWaves?.beach)delete s.waterWaves.beach[a.id];else if(spill&&!b.sea)spills.push({a,b,n});touched.add(a.id);
  }
 }
 if(spills.length)markVoxelSpill(s);
 for(const {a,b,n} of spills)cascadeVoxelSpill(s,a,b,n,budget);
 return touched.size;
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
// A quake adds momentum to water that really exists. For ocean faces the
// debit is atomic via transferVoxelWater; inland it can only redistribute
// volume already in the named wet cells. The rest of the hydrology solver
// drains and equilibrates these cells with the rest of the world.
export function advanceTidalWater(s,w){
 const unit=waterUnitHeight(s);
 const moved=[],next={},seen=new Set();
 const census=(x,y)=>{
  const floor=vsHeight(s,x,y),sea=marineWaterAt(s,x,y,undefined,floor);
  return {x,y,id:cellKey(x,y),floor,sea,head:waterSurfaceLevel(s,x,y,floor,undefined,sea)??floor};
 };
 const advance=(a,b,n,energy)=>{
  const rise=b.floor-a.floor,head=a.head+energy;
  // Walls and their sealed corners are respected. The incoming ocean
  // pulse may spill onto a low beach only below its real raised crest.
  if(b.sea||head<Math.max(vsSill(s,a,b),b.head)+.045||
    (!a.sea&&rise>.105)||!voxelBorder(s,a.x,a.y,b.x,b.y,false))return 0;
  const loose=looseWaterAt(s,a.x,a.y),fromNative=!loose;
  const cap=mobileColumnLimit(s)-looseWaterAt(s,b.x,b.y);
  const qty=Math.min(n,cap,fromNative?nativeWaterAt(s,a.x,a.y):loose,
   Math.max(0,Math.floor((head-b.head+.044)/unit)));
  if(!qty||!transferVoxelWater(s,a.x,a.y,b.x,b.y,qty,fromNative,Math.max(.07,head-b.head)))return 0;
  const dx=b.x-a.x,dy=b.y-a.y;
  moved.push({x:b.x,y:b.y,dx,dy,units:qty,energy});
  // A target can receive from more than one face but moves at most one
  // tile per event step. Store only the strongest arriving current.
  if(!next[b.id]||next[b.id].energy<energy*.78)next[b.id]={x:b.x,y:b.y,dx,dy,energy:energy*.78};
  return qty;
 };
 for(const row of Object.values(w.fronts??{}).slice(0,64)){
  const a=census(row.x,row.y),energy=row.energy;
  if(energy<.035||!looseWaterAt(s,a.x,a.y)&&!nativeWaterAt(s,a.x,a.y))continue;
  let targets=vsCardinal.map(([dx,dy])=>({b:census(a.x+dx,a.y+dy),along:dx*row.dx+dy*row.dy})).filter(v=>
   !v.b.sea&&Math.hypot(v.b.x+.5-w.x,v.b.y+.5-w.y)<28&&(s.steadyWater===1||v.along>=0));
  if(s.steadyWater===1){
   targets=targets.filter(({b})=>!seen.has(b.id)&&looseWaterAt(s,b.x,b.y)<mobileColumnLimit(s)&&
    a.head+energy>=Math.max(vsSill(s,a,b),b.head)+.056&&b.floor-a.floor<=.105&&voxelBorder(s,a.x,a.y,b.x,b.y,false));
   const forward=targets.filter(v=>v.along>=0&&!isReturnRoute(s,a,v.b));
   if(forward.length)targets=forward;
  }
  targets.sort((u,v)=>(u.b.head-u.along*.014)-(v.b.head-v.along*.014));
  const before=moved.length;let allowance=3;
  for(const v of targets){
   if(allowance<=0||seen.has(v.b.id))continue;
   const n=advance(a,v.b,Math.min(allowance,v===targets[0]?2:1),energy);
   if(n){allowance-=n;seen.add(v.b.id);}
  }
  if(moved.length===before&&looseWaterAt(s,a.x,a.y)>1&&energy>.08)
   next[a.id]={...row,energy:energy*.61};
 }
 const elapsed=s.time-w.start,peak=Math.max(0,1-Math.abs(elapsed-2.5)/3.6);
 if(elapsed<6.1&&w.budget>0)for(const face of w.shore??[]){
  if(w.budget<=0)break;
  const a=census(face.x,face.y),b=census(face.x+face.dx,face.y+face.dy);
  if(!a.sea)continue;
  const n=advance(a,b,Math.min(w.budget,1+Math.floor(3*peak)),.15+.62*peak);
  w.budget-=n;
 }
 w.fronts=next;
 return moved;
}
function steadyWaterSlice(s,f){
 const slice=f.slice??=0;
 const interval=WATER_FLOW_SLICE/waterStepPace(s);
 f.next=Math.max(f.next+interval,s.time+interval*.25);
 f.slice=(slice+1)%3;
 if(!slice){
  f.tick++;
  if(f.tick%5===0)for(const [id,list] of Object.entries(f.arrivals??{})){
   for(const [source,until] of Object.entries(list))if(until<=s.time)delete list[source];
   if(!Object.keys(list).length)delete f.arrivals[id];
  }
  if(f.tick%12===0)for(const [id,q] of Object.entries(f.riverCredits??{}))if(!Object.hasOwn(f.front,id)||f.tick-q.tick>36)delete f.riverCredits[id];
  f.processed={};
 }
 const processed=f.processed??={},work=[],keys=Object.keys(f.front),urgent=f.urgent??={};
 for(const [key,expiry] of Object.entries(urgent)){
  if(expiry<f.tick||!Object.hasOwn(f.front,key)){delete urgent[key];continue;}
  if(work.length>=WATER_FLOW_SLICE_CAP)break;
  if(processed[key])continue;
  const [x,y]=key.split(',').map(Number);work.push({key,x,y});processed[key]=1;
 }
 let i=0;
 const start=(f.cursor??0)%Math.max(1,keys.length);
 // Bound even the bookkeeping on a stale or recently resized front.
 for(;i<Math.min(keys.length,WATER_FLOW_SLICE_CAP*2)&&work.length<WATER_FLOW_SLICE_CAP;i++){
  const key=keys[(start+i)%keys.length],expiry=f.front[key];
  if(expiry<f.tick){
   const count=vsFrontCount(f.front);delete f.front[key];vsFrontCounts.set(f.front,count-1);
   if(f.fault)delete f.fault[key];
   continue;
  }
  if(processed[key])continue;
  const [x,y]=key.split(',').map(Number);work.push({key,x,y});processed[key]=1;
 }
 f.cursor=(start+i)%Math.max(1,keys.length);
 const budget={left:vsSpillBudget/3},before=budget.left;
 resumeVoxelSpills(s,f,budget);if(budget.left<before)markVoxelSpill(s);
 if(!work.length)return {water:0,solid:0};
 work.sort((a,b)=>a.y-b.y||a.x-b.x);
 const water=vsWaterPass(s,work,budget),earth=new Set();
 let solid=0;
 if(f.tick%(2*waterStepPace(s))===0)for(const {key,x,y} of work)if((f.fault?.[key]??0)>=f.tick&&!earth.has(key)&&advanceVoxelSolid(s,x,y,earth))solid++;
 if(solid)vsMarkMap(s);
 return {water,solid};
}
export function tickVoxelTerrain(s){
 settleSediment(s);
 const f=s.voxelFlow;
 if(!f||!realmOption(s,'voxelDynamics')||s.time+vsEps<f.next)return {water:0,solid:0};
 if(s.steadyWater===1)return steadyWaterSlice(s,f);
 const dt=Math.min(3,Math.max(1,Math.floor((s.time-f.next)/vsStep)+1));
 f.next+=dt*vsStep;
 const budget={left:vsSpillBudget},before=budget.left;
 resumeVoxelSpills(s,f,budget);if(budget.left<before)markVoxelSpill(s);
 const keys=Object.keys(f.front),urgent=[];
 for(const key of Object.keys(f.urgent??{})){
  if(f.urgent[key]<=f.tick)delete f.urgent[key];else urgent.push(key);
 }
 if(!keys.length&&!urgent.length){f.cursor=0;return {water:0,solid:0};}
 f.tick++;
 if(f.tick%12===0)for(const [id,q] of Object.entries(f.riverCredits??{}))if(!Object.hasOwn(f.front,id)||f.tick-q.tick>36)delete f.riverCredits[id];
 let solid=0;
 const earth=new Set(),work=urgent.map(key=>{const [x,y]=key.split(',').map(Number);return {x,y,key};}),
  immediate=new Set(urgent),n=Math.min(vsBudget-urgent.length,keys.length);
 for(let i=0;i<n;i++){
  const key=keys[(f.cursor+i)%keys.length],expires=f.front[key];
  if(immediate.has(key))continue;
  if(expires<f.tick){
   const count=vsFrontCount(f.front);
   delete f.front[key];vsFrontCounts.set(f.front,count-1);if(f.fault)delete f.fault[key];continue;
  }
  const [x,y]=key.split(',').map(Number);work.push({x,y,key});
 }
 work.sort((a,b)=>a.y-b.y||a.x-b.x);
 const water=vsWaterPass(s,work,budget);
 for(const {x,y,key} of work){
  if(f.tick%2===0&&(f.fault?.[key]??0)>=f.tick&&!earth.has(key)&&advanceVoxelSolid(s,x,y,earth))solid++;
 }
 f.cursor=(f.cursor+n)%Math.max(1,keys.length);
 if(solid)vsMarkMap(s);
 return {water,solid};
}

export function advanceVoxelWaves(s,active,climate){
 return tickWaterWaves(s,active,climate,{writeWater:(state,x,y,n,splash,origin)=>{
  if(!placeLooseWater(state,x,y,n,splash))return false;
  if(origin)rememberArrival(state,origin.x,origin.y,x,y);
  return true;
 },blocked:(x,y,from)=>
  from?(voxelObstruction(s,x,y,from,false)||!sameRealmLand(s,vsPoint(from.x,from.y),vsPoint(x,y))&&
    !(marineWaterAt(s,from.x,from.y)&&marineWaterAt(s,x,y))):voxelObstruction(s,x,y,null,false)});
}

// Dedicated hosts sometimes advance a 0.2-second world slice. Schedule the
// faster liquid-only beats inside it without re-running combat or NPC logic.
export function advanceLiquidWindow(s,start,active,climate){
 const end=s.time,flow=s.voxelFlow;
 if(!realmOption(s,'voxelDynamics')){
  tickVoxelTerrain(s);
  if(s.waterCycle&&(!s.waterWaves||end+vsEps>=s.waterWaves.next))advanceVoxelWaves(s,active,climate());
  return;
 }
 let weather;
 try{
  if(s.waterCycle&&!s.waterWaves){s.time=start;advanceVoxelWaves(s,active,weather??=climate());}
  for(let i=0;i<8;i++){
   const liquid=flow?.next??Infinity,wave=s.waterWaves?.next??Infinity;
   const due=Math.min(liquid,wave);
   if(due>end+vsEps)break;
   s.time=Math.max(start,Math.min(end,due));
   if(liquid<=s.time+vsEps)tickVoxelTerrain(s);
   if(wave<=s.time+vsEps)advanceVoxelWaves(s,active,weather??=climate());
  }
 }finally{s.time=end;}
}
