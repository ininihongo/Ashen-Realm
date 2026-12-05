import {cellKey,hash,terrain,groundHeight,marineWaterAt,oceanWaterAvailable,drawOceanWater,returnOceanWater,realmOption,markWaterChanged,looseWaterAt,wallBlocks,chunkAt,SIDE,MOBILE_WATER_LIMIT,sameRealmLand,riverCrossSection,nearbyBuildings,riverShoulderWidth,roadAt,naturalRealmTerrain,waterUnitHeight} from './world.mjs';
import {placeLooseWater,wakeVoxel,VOXEL_EDIT_MAX} from './voxels.mjs';

const HYDRO_SIDE=16,HYDRO_MAX_REGIONS=24,HYDRO_MAX_SNOW=4096,HYDRO_STEP=2.8;
const hydroOffsets=Array.from({length:HYDRO_SIDE*HYDRO_SIDE},(_,i)=>[i%HYDRO_SIDE,Math.floor(i/HYDRO_SIDE)])
 .sort((a,b)=>Math.hypot(a[0]-7.5,a[1]-7.5)-Math.hypot(b[0]-7.5,b[1]-7.5)||a[1]-b[1]||a[0]-b[0]);
const hydroBearing=Array.from({length:16},(_,i)=>[Math.cos(i*Math.PI/8),Math.sin(i*Math.PI/8)]);
const hydroNearRadii=[8,16,24,36,52,76,108,150,210,300,420,600,850,1200,1700,2400];
const hydroEps=1e-7;
const hydroFarRadii=[...hydroNearRadii,3400,4800,6800,9600,13600,19200,27200,38400];
const riverSurveyAt=new WeakMap(),dryMainland=new Set(), RIVER_CHART_LIMIT=4096;
export const riverStreaming=s=>!!s.waterCycle&&s.localDialogue&&s.settlementGen>=3;
// A thin channel can cross the narrow sand band between the generated
// river and the tide. Only retain water on short, open natural reaches.
const riverNaturalHeight=(s,x,y)=>groundHeight(s,x+.5,y+.5)+(s.riverBeds?.[cellKey(x,y)]??0)/10;
const riverNaturalCorner=(s,x,y)=>(riverNaturalHeight(s,x-1,y-1)+riverNaturalHeight(s,x,y-1)+riverNaturalHeight(s,x-1,y)+riverNaturalHeight(s,x,y))*.25;
const riverSteps=[[0,-1],[-1,0],[1,0],[0,1]];
function hydroNaturalRiverTile(s,x,y){
 return !s.tileEarth?.[cellKey(x,y)]&&!s.terrainGrade?.[cellKey(x,y)]&&!s.waters?.[cellKey(x,y)]?.used;
}
function hydroRiverMouth(s,x,y){
 if(riverNaturalHeight(s,x,y)>.24||!hydroNaturalRiverTile(s,x,y))return false;
 function connect(ocean){
  const seen=new Set([cellKey(x,y)]),queue=[[x,y,0]];
  for(let i=0;i<queue.length;i++){
   const [u,v,step]=queue[i],bed=riverNaturalHeight(s,u,v);
   for(const [dx,dy] of riverSteps){
    const a=u+dx,b=v+dy,k=cellKey(a,b);
    if(seen.has(k)||!hydroNaturalRiverTile(s,a,b))continue;
    const kind=terrain(s,a,b);
    if(kind!=='sand'&&kind!==(ocean?'ocean':'river'))continue;
    if(!sameRealmLand(s,{x:u+.5,y:v+.5},{x:a+.5,y:b+.5})||
       wallBlocks(s,(u+a)/2+.5,(v+b)/2+.5))continue;
    const edgeX=u+(dx>0?1:0),edgeY=v+(dy>0?1:0);
    const lip=Math.min(riverNaturalCorner(s,edgeX,edgeY),riverNaturalCorner(s,edgeX+Math.abs(dy),edgeY+Math.abs(dx)));
    const next=riverNaturalHeight(s,a,b);
    if(lip>Math.max(bed,next)+.085||ocean&&next>bed+.035||!ocean&&next<bed-.035)continue;
    if(kind==='river'||kind==='ocean'&&next<0)return true;
    if(kind==='sand'&&step<4){seen.add(k);queue.push([a,b,step+1]);}
   }
  }
  return false;
 }
 return connect(true)&&connect(false);
}
function prepareConnectedRiverChunk(s,cx,cy,id,chart,atlas,dry,keyForDry){
 const existing=chart[id]===1;
 if(!existing&&Object.keys(chart).length>=RIVER_CHART_LIMIT)return true;
 const pools=s.voxelWater??={},feeds=s.waterFeeds??={},pending=[];
 let need=0,channel=false,newWet=0;
 for(let y=cy*SIDE;y<(cy+1)*SIDE;y++)for(let x=cx*SIDE;x<(cx+1)*SIDE;x++){
  const kind=atlas?terrain(s,x,y):terrain(s.seed,x,y,s.settlementGen);
  if(kind!=='river'&&!(kind==='sand'&&hydroRiverMouth(s,x,y)))continue;
  channel=true;
  const k=cellKey(x,y),loose=pools[k]??0,held=feeds[k]??0;
  if(!hydroNaturalRiverTile(s,x,y)||marineWaterAt(s,x,y,kind)||held>=2)continue;
  const keep=2-held,move=Math.min(keep,loose);
  // Upgrade an old channel by retaining its own water first. A genuinely
  // dry gap or newly charted channel takes real units from the finite sea
  // ledger once, never water that is created by the renderer or each tick.
  const run=!existing&&kind==='river'&&!loose?1+Math.floor(hash(s.seed,x,y,907)*2):0;
  pending.push([x,y,k,held+keep,loose-move+run]);
  if(!loose&&run)newWet++;
  need+=keep-move+run;
 }
 if(!channel){if(dry.size>=8192)dry.delete(dry.values().next().value);dry.add(keyForDry);if(existing)chart[id]=2;return true;}
 const extra=pending.filter(([, ,k])=>!feeds[k]).length;
 if(extra&&Object.keys(feeds).length+extra>VOXEL_EDIT_MAX||newWet&&Object.keys(pools).length+newWet>VOXEL_EDIT_MAX||
    need&&!drawOceanWater(s,need))return true;
 chart[id]=2;
 for(const [x,y,k,stored,mobile] of pending){
  feeds[k]=stored;
  if(mobile)pools[k]=mobile;else delete pools[k];
 }
 pending.forEach(([x,y],i)=>{if(i%8===0)wakeVoxel(s,x,y);});
 if(pending.length)markWaterChanged(s);
 return true;
}
// Activation never walks the save or changes any existing stock. Charted
// river reaches are revised once through the ordinary bounded survey clock.
export function enableFullerWater(s){
 if(!riverStreaming(s)||s.waterPacking!==80||s.waterVolumeVersion===1)return false;
 s.waterVolumeVersion=1;s.mapRevision=(s.mapRevision??0)+1;markWaterChanged(s);return true;
}
// Once per realm, transfer a full matching share of mapped liquid stock
// from the expanded sea reserve. Avoid changing carried water or the weather.
export function enableDoubledWater(s){
 if(!riverStreaming(s)||s.waterPacking!==80||s.waterVolumeVersion!==1||s.waterBodyVolume===2)return false;
 const feeds=s.waterFeeds??={},loose=s.voxelWater??={},beds=s.riverBeds??={};
 const debit=Object.values(feeds).reduce((a,n)=>a+n,0)+Object.values(loose).reduce((a,n)=>a+n,0);
 s.waterBodyVolume=2;
 if(debit&&!drawOceanWater(s,debit)){delete s.waterBodyVolume;return false;}
 for(const [k,n] of Object.entries(feeds)){
  if(!n)continue;feeds[k]=n*2;
  if(!beds[k]||s.roads?.[k]||s.roadLines?.[k]||s.roadBridges?.[k]||s.footpaths?.[k]||
    s.voxelStrata?.[k]||s.sedimentBed?.[k]||Object.hasOwn(s.tileEarth??{},k))continue;
  const [x,y]=k.split(',').map(Number);
  if(s.earth?.[cellKey(...chunkAt(x,y))])continue;
  // Maintain the pre-existing waterline for unmodified channels while adding volume.
  // Impacted columns still flow normally and cannot seep through raised terrain.
  beds[k]=Math.min(100,beds[k]+n/8);
 }
 for(const [k,n] of Object.entries(loose))if(n)loose[k]=n*2;
 for(const k of Object.keys(s.riverChart??{}))if(s.riverChart[k]===6)s.riverChart[k]=7;
 s.mapRevision=(s.mapRevision??0)+1;markWaterChanged(s);return true;
}
const riverChartTarget=s=>s.waterPacking===80?(s.waterVolumeVersion===1?7:6):s.waterPacking===40?5:s.deepRiverVersion===2?4:s.deepRiverVersion===1?3:2;
// The balance uses whole water packets. Deterministic fractional rounding
// avoids bias toward +33% on common three-packet banks: e.g. exactly 1/5
// more when the stock is a multiple of five, otherwise within one packet.
function fullerRiverQuantity(s,x,y,n){
 return n+Math.floor(n/5)+Number(hash(s.seed,x,y,1219)<(n%5)/5);
}
function topUpChartedRiver(s,cx,cy,id,chart){
 const pending=[],beds=s.riverBeds??={},feeds=s.waterFeeds??={};let need=0;
 const coords=cellKey(cx,cy),sites=Object.values(s.construction??{});
 if(!s.earth?.[coords])for(let y=cy*SIDE;y<(cy+1)*SIDE;y++)for(let x=cx*SIDE;x<(cx+1)*SIDE;x++){
  const k=cellKey(x,y),stock=feeds[k]??0;
  if(!beds[k]||stock<1||s.voxelWater?.[k]||s.sedimentBed?.[k]||s.sedimentLoad?.[k]||
     s.voxelStrata?.[k]||s.roads?.[k]||s.roadBridges?.[k]||s.roadLines?.[k]||s.footpaths?.[k]||
     Object.hasOwn(s.tileEarth??{},k)||s.waters?.[k]?.used)continue;
  const kind=terrain(s,x,y);
  if((kind!=='river'&&kind!=='sand')||marineWaterAt(s,x,y,kind)||wallBlocks(s,x+.5,y+.5,.64)||
     sites.some(b=>Number.isFinite(b.x+b.y)&&(b.x-x-.5)**2+(b.y-y-.5)**2<((b.radius??1)+.65)**2)||
     nearbyBuildings(s,x+.5,y+.5,4).some(b=>b.hp>0&&(b.x-x-.5)**2+(b.y-y-.5)**2<(b.radius+.45)**2))continue;
  const extra=fullerRiverQuantity(s,x,y,stock)-stock,cut=beds[k]+extra/8;
  if(extra&&cut<=100){pending.push([k,x,y,stock+extra,cut]);need+=extra;}
 }
 if(need&&!drawOceanWater(s,need))return false;
 chart[id]=7;
 for(const [k,x,y,stock,cut] of pending){feeds[k]=stock;beds[k]=cut;wakeVoxel(s,x,y);}
 if(need){s.mapRevision=(s.mapRevision??0)+1;markWaterChanged(s);}
 return true;
}
function prepareDeepRiverChunk(s,cx,cy,id,chart,atlas,dry,keyForDry){
 const existing=chart[id],pools=s.voxelWater??={},feeds=s.waterFeeds??={},beds=s.riverBeds??={},pending=[];
 const compact=s.deepRiverVersion===2,goal=riverChartTarget(s),wide=goal>=5,fine=goal>=6,fuller=goal===7;
 if(fuller&&existing===6)return topUpChartedRiver(s,cx,cy,id,chart);
 const surveyUnit=waterUnitHeight(s),sites=wide?Object.values(s.construction??{}):[];
 if(!existing&&Object.keys(chart).length>=RIVER_CHART_LIMIT)return true;
 let need=0,channel=false,extraFeeds=0,extraBeds=0;
 const rawKind=(x,y)=>atlas?(fine?naturalRealmTerrain(s,x,y):terrain(s,x,y)):terrain(s.seed,x,y,s.settlementGen);
 const deckRoad=(x,y)=>{const m=roadAt(s,x,y);return (m==='wood'||m==='stone')&&
   (s.roadBridges?.[cellKey(x,y)]>0||rawKind(x,y)==='river');};
 const protectedTile=(x,y,k)=>fuller&&(s.earth?.[id]||Object.hasOwn(s.tileEarth??{},k)||s.sedimentBed?.[k]||
   s.sedimentLoad?.[k]||(!beds[k]&&s.voxelWater?.[k]))||feeds[k]===0||!hydroNaturalRiverTile(s,x,y)||s.voxelStrata?.[k]||
   (s.roads?.[k]||s.roadBridges?.[k]||s.roadLines?.[k]||wide&&roadAt(s,x,y))&&(existing||!deckRoad(x,y))||s.footpaths?.[k]||
   wide&&sites.some(b=>Number.isFinite(b.x+b.y)&&(b.x-x-.5)**2+(b.y-y-.5)**2<((b.radius??1)+.65)**2)||
   wallBlocks(s,x+.5,y+.5,.64)||nearbyBuildings(s,x+.5,y+.5,4).some(b=>b.hp>0&&(wide||b.type!=='flag')&&(b.x-x-.5)**2+(b.y-y-.5)**2<(b.radius+.45)**2);
 for(let y=cy*SIDE;y<(cy+1)*SIDE;y++)for(let x=cx*SIDE;x<(cx+1)*SIDE;x++){
  const kind=rawKind(x,y),k=cellKey(x,y);
  const shoulder=wide?riverShoulderWidth(s,x,y,kind):null,opening=shoulder!==null;
  if(kind!=='river'&&!(kind==='sand'&&hydroRiverMouth(s,x,y))&&!opening)continue;
  channel=true;
  // Never cut through earthwork, solid roads, walls or buildings. Only
  // a fresh survey can shape the bed below an existing elevated deck.
  const oldBed=beds[k]??0;
  // Old widened charts keep the exact wet footprint and the stock they
  // actually have. After halving the column, only regrade untouched beds.
  if(fine&&existing===5&&!oldBed||oldBed&&!compact||protectedTile(x,y,k)||opening&&!oldBed&&(s.nodes?.[k]||pools[k]))continue;
  if(opening&&!riverSteps.some(([dx,dy])=>{
   const u=x+dx,v=y+dy,key=cellKey(u,v);
   return sameRealmLand(s,{x:x+.5,y:y+.5},{x:u+.5,y:v+.5})&&rawKind(u,v)==='river'&&feeds[key]!==0&&
    !wallBlocks(s,x+.5+dx/2,y+.5+dy/2)&&(feeds[key]>0||!protectedTile(u,v,key));
  }))continue;
  const prior=riverNaturalHeight(s,x,y);
  if(kind==='sand'&&marineWaterAt(s,x,y,kind,compact?prior:undefined))continue;
  const profile=riverCrossSection(s,x,y,opening?'river':kind);if(!profile)continue;
  // A broad shallow shoulder shares the graded waterline, instead of
  // becoming a second trough. The coastal taper meets the same estuary.
  const baseline=opening?3+Math.round(5*(1-shoulder)**2):profile.units;
  const sized=fuller&&!existing?fullerRiverQuantity(s,x,y,baseline):baseline;
  const units=s.waterBodyVolume===2?sized*2:sized;
  const nominal=oldBed&&(!wide||existing<4)?profile.legacyUnits:units;
  const priorGrade=profile.surface-(wide&&kind!=='sand'?Math.min(.24,Math.max(0,profile.surface-.04)*.65):0);
  const target=priorGrade-(fine&&kind!=='sand'?Math.min(.055,Math.max(0,priorGrade-.028)*.29):0);
  const precision=fine?8:wide?4:compact?2:1,fullDepth=nominal*surveyUnit;
  const cut=Math.max(1/precision,Math.min(100,Math.round((prior-target+fullDepth)*10*precision)/precision));
  // A previously charted bed keeps precisely the water it really holds:
  // no refills of partially harvested channels and no ocean debit twice.
  const stored=oldBed?(feeds[k]??0):Math.max(feeds[k]??0,units),loose=pools[k]??0;
  const topUp=Math.max(0,stored-(feeds[k]??0)),move=Math.min(topUp,loose);
  if(!Object.hasOwn(feeds,k))extraFeeds++;
  if(!oldBed)extraBeds++;
  // Bridge clearance is stored relative to the bed. Keep the old deck
  // datum as the survey opens the channel under it.
  const clearance=(!existing&&deckRoad(x,y))?Math.min(64,Math.max(.23,Math.max(.23,s.roadBridges?.[k]??.34)+(cut-oldBed)/10)):null;
  need+=topUp-move;pending.push([x,y,k,stored,loose-move,cut,clearance]);
 }
 if(!channel){if(dry.size>=8192)dry.delete(dry.values().next().value);dry.add(keyForDry);if(existing)chart[id]=goal;return true;}
 if(extraFeeds&&Object.keys(feeds).length+extraFeeds>VOXEL_EDIT_MAX||
    extraBeds&&Object.keys(beds).length+extraBeds>VOXEL_EDIT_MAX||need&&!drawOceanWater(s,need))return true;
 chart[id]=fuller&&existing?6:goal;
 for(const [x,y,k,stored,mobile,cut,clearance] of pending){
  beds[k]=cut;feeds[k]=stored;if(clearance!==null)(s.roadBridges??={})[k]=clearance;
  if(mobile)pools[k]=mobile;else delete pools[k];
 }
 pending.forEach(([x,y],i)=>{if(i%5===0)wakeVoxel(s,x,y);});
 if(pending.length){s.mapRevision=(s.mapRevision??0)+1;markWaterChanged(s);}
 return true;
}
export function prepareRiverChunk(s,cx,cy){
 if(!riverStreaming(s))return;
 const id=cellKey(cx,cy),chart=s.riverChart??={};
 const connected=s.waterFlowPace===2,deep=s.deepRiverVersion>=1,goal=riverChartTarget(s);
 if(chart[id]&&(!connected||chart[id]>=goal))return false;
 const atlas=s.atlas?.length?s.atlas:null;
 let known=atlas?riverSurveyAt.get(s):null;
 if(atlas&&(!known||known.atlas!==atlas)){known={atlas,dry:new Set()};riverSurveyAt.set(s,known);}
 const dry=known?.dry??dryMainland,keyForDry=(deep?'deep'+goal+'/':connected?'channel/':'')+(atlas?id:s.seed+'/'+s.settlementGen+'/'+id);
 if(dry.has(keyForDry))return false;
 if(deep)return prepareDeepRiverChunk(s,cx,cy,id,chart,atlas,dry,keyForDry);
 if(connected)return prepareConnectedRiverChunk(s,cx,cy,id,chart,atlas,dry,keyForDry);
 const pools=s.voxelWater??={},pending=[];
 let need=0,channel=false;
 for(let y=cy*SIDE;y<(cy+1)*SIDE;y++)for(let x=cx*SIDE;x<(cx+1)*SIDE;x++){
  if((atlas?terrain(s,x,y):terrain(s.seed,x,y,s.settlementGen))!=='river')continue;
  channel=true;
  const key=cellKey(x,y);
  // Retain existing runoff or a manually supplied river. Never bury an
  // existing player earthwork under newly allocated water on migration.
  if((pools[key]??0)>0||(s.waterFeeds?.[key]??0)>0||s.tileEarth?.[key]||s.waters?.[key]?.used)continue;
  const n=Math.min(MOBILE_WATER_LIMIT,2+Math.floor(hash(s.seed,x,y,907)*2));
  pending.push([x,y,key,n]);need+=n;
 }
 if(!channel){if(dry.size>=8192)dry.delete(dry.values().next().value);dry.add(keyForDry);return true;}
 if(Object.keys(chart).length>=RIVER_CHART_LIMIT||pending.length&&Object.keys(pools).length+pending.length>VOXEL_EDIT_MAX||
    need&&!drawOceanWater(s,need))return true;
 chart[id]=1;
 for(const [x,y,key,n] of pending)pools[key]=n;
 // Schedule a subset first; the normal rotating liquid scan continues
 // offscreen and activation by nearby digging takes immediate priority.
 pending.forEach(([x,y],i)=>{if(i%8===0)wakeVoxel(s,x,y);});
 if(need)markWaterChanged(s);
 return true;
}
function hydroStockRivers(s,state,active){
 if(!riverStreaming(s)||s.time<(state.riverAt??0))return;
 state.riverAt=s.time+.62;
 if(s.waterFlowPace===2){
  const goal=riverChartTarget(s);
  // Repair existing saves near the player first, then visit older charted
  // chunks with the same bounded budget whether or not they are rendered.
  const chart=s.riverChart??={};
  for(const role of active.slice(0,4)){
   const p=s.players?.[role];
   if(!p||p.offline||p.hp<=0)continue;
   const [cx,cy]=chunkAt(p.x,p.y);
   const step=(state.riverNearCursor??0)%9;
   state.riverNearCursor=step+1;
   const offset=[0,-1,1];
   const x=cx+offset[step%3],y=cy+offset[Math.floor(step/3)];
   if(chart[cellKey(x,y)]&&chart[cellKey(x,y)]<goal){prepareRiverChunk(s,x,y);break;}
  }
  const keys=Object.keys(chart);
  if(keys.length){
   const cursor=(state.riverRepairCursor??0)%keys.length;
   for(let i=0;i<Math.min(12,keys.length);i++){
    const index=(cursor+i)%keys.length,id=keys[index];
    state.riverRepairCursor=index+1;
    if(chart[id]>=goal)continue;
    prepareRiverChunk(s,...id.split(',').map(Number));break;
   }
  }
 }
 const towns=Object.values(s.director?.towns??{}).filter(t=>!t.lost&&Number.isFinite(t.x+t.y));
 // Simulate distant materialized towns as well, but exploration itself
 // stocks its chunks before it publishes any new sight bits.
 if(towns.length){
  const i=(state.riverCursor??0)%towns.length,t=towns[i];
  state.riverCursor=(i+1)%towns.length;
  prepareRiverChunk(s,...chunkAt(t.x,t.y));
 }
}
const hydroAt=(x,y)=>[Math.floor((x+8)/HYDRO_SIDE),Math.floor((y+8)/HYDRO_SIDE)];

export function enableOceanCycle(s){
 if(s.waterCycle?.version===2)return false;
 const state=s.waterCycle??={version:2,taken:0,returned:0,precipitated:0,imported:0,tick:0,next:s.time,regions:{},cursor:0};
 state.version=2;
 for(const r of Object.values(state.regions)){
  r.vapor??=[];delete r.feeds;
  // The old survey skipped snow on already scanned tiles in some annexes.
  r.scan=0;
 }
 s.waterFeeds??={};s.snowWater??={};
 markWaterChanged(s);return true;
}
function hydroCoast(s,x,y){
 const wet=(a,b)=>terrain(s,a,b)==='ocean'&&marineWaterAt(s,a,b,'ocean');
 if(wet(x,y))return {x,y};
 const spin=Math.floor(hash(s.seed,x,y,531)*hydroBearing.length);
 for(const radius of (s.settlementGen>=5?hydroFarRadii:hydroNearRadii))for(let i=0;i<hydroBearing.length;i++){
  const [u,v]=hydroBearing[(spin+i)%hydroBearing.length],a=x+Math.round(radius*u),b=y+Math.round(radius*v);
  if(wet(a,b))return {x:a,y:b};
 }
 return null;
}
function hydroInTransit(region){return (region.vapor??[]).reduce((n,v)=>n+v.units,0);}
function hydroRegion(s,state,x,y){
 const [cx,cy]=hydroAt(x,y),id=cellKey(cx,cy);
 let r=state.regions[id];if(r){r.seen=state.tick;return r;}
 const keys=Object.keys(state.regions);
 if(keys.length>=HYDRO_MAX_REGIONS){
  // Prefer to retire quiet, distant basins. Stored snow and liquid are
  // not erased, and will resume when that region is visited again.
  const old=keys.sort((a,b)=>{
   const ra=state.regions[a],rb=state.regions[b];
   return Number(!!(ra.cloud||ra.snow.length||hydroInTransit(ra)))-Number(!!(rb.cloud||rb.snow.length||hydroInTransit(rb)))||ra.seen-rb.seen;
  })[0];
  const vanishing=state.regions[old];
  returnOceanWater(s,vanishing.cloud+hydroInTransit(vanishing));
  delete state.regions[old];
 }
 const west=cx*HYDRO_SIDE-8,north=cy*HYDRO_SIDE-8,ocean=hydroCoast(s,west+8,north+8);
 r={id,west,north,ocean,seen:state.tick,scan:0,cloud:0,vapor:[],wetCarry:0,snow:[],snowCursor:0};
 state.regions[id]=r;return r;
}
function hydroProtected(s,x,y){
 const wide=riverChartTarget(s)>=5;
 if(wallBlocks(s,x+.5,y+.5,.64))return true;
 for(const b of Object.values(s.buildings??{}))
  if(b.hp>0&&(wide||b.type!=='flag')&&(b.x-x-.5)**2+(b.y-y-.5)**2<b.radius*b.radius)return true;
 return false;
}
function hydroSurvey(s,r,limit){
 const end=Math.min(hydroOffsets.length,r.scan+limit);
 for(;r.scan<end;r.scan++){
  const [dx,dy]=hydroOffsets[r.scan],id=cellKey(r.west+dx,r.north+dy);
  if(s.snowWater[id]>0&&!r.snow.includes(id))r.snow.push(id);
 }
 // Weather surveying does not add water. River stocking is a separate finite transfer.
}
function hydroDeliver(s,r){
 const pending=[];
 for(const parcel of r.vapor??[]){
  if(parcel.arrives<=s.time)r.cloud+=parcel.units;
  else pending.push(parcel);
 }
 r.vapor=pending;
}
function hydroEvaporate(s,r,wanted){
 const active=hydroInTransit(r)+r.cloud;
 const count=Math.max(0,Math.min(12-active,wanted,oceanWaterAvailable(s)));
 if(!count)return;
 const x=r.west+8,y=r.north+8;
 if(!r.ocean||!marineWaterAt(s,r.ocean.x,r.ocean.y)){
  if(s.time<(r.nextCoast??0))return;
  r.nextCoast=s.time+25;r.ocean=hydroCoast(s,x,y);
 }
 if(!r.ocean||!drawOceanWater(s,count))return;
 const tiles=Math.hypot(r.ocean.x-x,r.ocean.y-y);
 // Moisture travels inland before any raindrop is allowed to hit the ground.
 r.vapor.push({units:count,arrives:s.time+Math.max(HYDRO_STEP,Math.min(32,2.8+tiles*.065)),from:{...r.ocean}});
}
function hydroUpland(s,r,tick){
 const sample=[];
 for(let i=0;i<18;i++){
  const x=r.west+Math.floor(hash(s.seed,tick+i,r.west,602)*HYDRO_SIDE),y=r.north+Math.floor(hash(s.seed,tick-i,r.north,603)*HYDRO_SIDE);
  if(marineWaterAt(s,x,y)||hydroProtected(s,x,y)||looseWaterAt(s,x,y)>=7)continue;
  sample.push({x,y,h:groundHeight(s,x+.5,y+.5)});
 }
 sample.sort((a,b)=>b.h-a.h);
 // Bias toward the upper catchment without dropping every event on one summit.
 return sample.length?sample[Math.floor(hash(s.seed,tick,r.west^r.north,604)*Math.min(6,sample.length))]:null;
}
function hydroSnow(s,r,x,y,count){
 const key=cellKey(x,y),prior=s.snowWater[key]??0;
 if(prior+count>22||!prior&&Object.keys(s.snowWater).length>=HYDRO_MAX_SNOW)return false;
 if(!prior)r.snow.push(key);
 s.snowWater[key]=prior+count;markWaterChanged(s);return true;
}
function hydroMelt(s,r,temperature){
 if(temperature<=1||!r.snow.length)return;
 const i=r.snowCursor%r.snow.length,key=r.snow[i],[x,y]=key.split(',').map(Number),old=s.snowWater[key]??0,n=Math.min(old,temperature>10?2:1);
 if(!n||placeLooseWater(s,x,y,n)){
  if(old>n)s.snowWater[key]=old-n;
  else{delete s.snowWater[key];r.snow.splice(i,1);}
  r.snowCursor=i+(old>n?1:0);if(n)markWaterChanged(s);
 }
}
export function advanceOceanCycle(s,active,c){
 const state=s.waterCycle;if(!state)return;
 hydroStockRivers(s,state,active);
 if(s.time+hydroEps<state.next)return;
 state.next=s.time+HYDRO_STEP;state.tick++;
 const fresh=new Set();
 for(const role of active){
  const p=s.players?.[role];if(!p||p.hp<=0||p.offline)continue;
  const r=hydroRegion(s,state,p.x,p.y);if(r)fresh.add(r.id);
 }
 // A materialized town participates in a forecast even when its
 // region is off-screen. Add at most one catchment per rotation and
 // never enumerate the procedural atlas or manufacture inland water.
 if(state.tick%8===0&&((c.rain??0)+(c.snow??0)+(c.hail??0)>.025)){
  const towns=Object.values(s.director?.towns??{}).filter(q=>!q.lost&&Number.isFinite(q.x+q.y));
  if(towns.length){
   const start=(state.townCursor??0)%towns.length;
   for(let i=0;i<Math.min(8,towns.length);i++){
    const n=(start+i)%towns.length,t=towns[n],key=cellKey(...hydroAt(t.x,t.y));
    state.townCursor=(n+1)%towns.length;
    if(!state.regions[key]){hydroRegion(s,state,t.x,t.y);break;}
   }
  }
 }
 const keys=Object.keys(state.regions);
 const work=new Set([...fresh].slice(0,5));
 for(let i=0;i<Math.min(3,keys.length);i++)work.add(keys[(state.cursor+i)%keys.length]);
 state.cursor=(state.cursor+3)%Math.max(1,keys.length);
 for(const id of work){
  const r=state.regions[id];if(!r)continue;
  if(r.scan<hydroOffsets.length)hydroSurvey(s,r,r.scan?36:72);
  hydroMelt(s,r,c.temperature);
  hydroDeliver(s,r);
  const rain=Math.max(0,c.rain??0),snow=Math.max(0,c.snow??0),hail=Math.max(0,c.hail??0);
  const amount=rain+snow+hail;
  const chance=amount>.025?amount*realmOption(s,'rainfall'):0;
  if(chance<=0){
   if(r.cloud)returnOceanWater(s,r.cloud);
   r.cloud=0;r.wetCarry=0;continue;
  }
  r.wetCarry=Math.min(4,r.wetCarry+chance*1.65);
  const quota=Math.floor(r.wetCarry);
  if(!quota)continue;
  for(let i=0;i<quota&&r.cloud;i++){
   const serial=state.tick*19+i,rainOnSnow=hash(s.seed,r.west,r.north,serial+907)<snow/amount;
   const target=hydroUpland(s,r,serial);
   const done=target&&(rainOnSnow?hydroSnow(s,r,target.x,target.y,1):placeLooseWater(s,target.x,target.y,1));
   if(done){r.cloud--;r.wetCarry--;state.precipitated++;}
  }
  // No direct groundwater or channel refill: every new terrestrial unit
  // has to arrive as precipitation and then follow the physical terrain.
  hydroEvaporate(s,r,quota+2);
 }
}
