import {oceanWaveAt} from './ocean-swell.mjs';
import {tickWaterDetail} from './detail-water.mjs';
import {cellKey,hash,terrain,groundHeight,groundCornerHeight,waterSurfaceLevel,marineWaterAt,looseWaterAt,tideLevel,realmOption,drawOceanWater,returnOceanWater,VOXEL_HEIGHT,MOBILE_WATER_LIMIT,sameRealmLand,wallBlocks} from './world.mjs';

const WAVE_STEP=.18,WAVE_MAX_CELLS=384,WAVE_MAX_SPEED=.38,WAVE_MAX_CREST=.47,WAVE_EPS=1e-7;
const waveEdges=[[1,0],[0,1]];
const waveAxes=[[0,-1],[-1,0],[1,0],[0,1]];
const waveLook=[[0,0],[2,0],[-2,0],[0,2],[0,-2],[4,0],[-4,0],[0,4],[0,-4],[3,3],[-3,3],[-3,-3],[3,-3],[7,1],[-7,-1],[1,-7],[-1,7],[9,0],[-9,0],[0,9],[0,-9],[13,0],[-13,0],[0,13],[0,-13],[11,11],[-11,11],[11,-11],[-11,-11],[18,0],[-18,0],[0,18],[0,-18]];
const waveClamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const waveRound=(v,step)=>Math.round(v/step)*step;
function waveState(s){
 if(!s.waterCycle)return null;
 return s.waterWaves??={next:s.time+WAVE_STEP,publishAt:0,windAt:0,tick:0,cells:{},momentum:{},runup:{}};
}
const waveCounts=new WeakMap();
function waveCount(w){
 let n=waveCounts.get(w.cells);
 if(n===undefined){n=Object.keys(w.cells).length;waveCounts.set(w.cells,n);}
 return n;
}
function waveForget(w,id){
 if(!w.cells[id])return;
 const n=waveCount(w);
 delete w.cells[id];waveCounts.set(w.cells,n-1);
}
function waveCell(w,x,y){
 const k=cellKey(x,y);let q=w.cells[k];
 if(!q&&waveCount(w)<WAVE_MAX_CELLS){
  q=w.cells[k]={x,y,h:0,v:0,foam:0,dx:0,dy:0};
  waveCounts.set(w.cells,waveCount(w)+1);
 }
 return q;
}
function wavePush(w,x,y,v,dx=0,dy=0,foam=0){
 const cell=waveCell(w,x,y);if(!cell)return;
 cell.v=waveClamp(cell.v+v,-WAVE_MAX_SPEED,WAVE_MAX_SPEED);
 if(dx||dy){cell.dx=dx;cell.dy=dy;}
 if(foam)cell.foam=Math.max(cell.foam,foam);
}
export function waveDisplacement(s,x,y){return s.waterWaves?.cells?.[cellKey(x,y)]?.h??0;}
export function waveBackwashReady(s,x,y){
 const id=cellKey(x,y),w=s.waterWaves;
 return !w?.surfHeld?.[id]&&(w?.runup?.[id]??0)<=s.time;
}
export function waterKineticHead(s,x,y,dx,dy){
 const v=s.waterWaves?.momentum?.[cellKey(x,y)];
 return v&&(dx*v.dx+dy*v.dy)>0?v.energy:0;
}
export function waterReflectFlow(s,x,y){
 const v=s.waterWaves?.momentum?.[cellKey(x,y)];
 if(v){v.dx=-v.dx;v.dy=-v.dy;}
}
function wavePartner(s,x,y){
 const a={x,y},head=waterSurfaceLevel(s,x,y);
 if(head===null)return null;
 for(const [dx,dy] of waveAxes){
  const b={x:x+dx,y:y+dy};
  if(wallBlocks(s,(x+b.x)/2+.5,(y+b.y)/2+.5)||!sameRealmLand(s,{x:x+.5,y:y+.5},{x:b.x+.5,y:b.y+.5}))continue;
  const h=waterSurfaceLevel(s,b.x,b.y);
  if(h!==null&&Math.max(head,h)>shoreSill(s,a,b)+.003)return b;
 }
 return null;
}
export function splashWave(s,x,y,units=1){
 const w=waveState(s);if(!w)return;
 const b=wavePartner(s,x,y);
 if(b){
  const i=Math.min(.045,.014*units);
  wavePush(w,x,y,i);wavePush(w,b.x,b.y,-i);
 }
}
export function carryWaterFlow(s,x,y,u,v,drop,toSea){
 const w=waveState(s);if(!w)return;
 const a=cellKey(x,y),b=cellKey(u,v),dx=u-x,dy=v-y,incident=w.momentum[a];
 const energy=waveClamp((incident?.energy??0)+Math.max(0,drop)*.37-Math.max(0,-drop)*.88,0,.13);
 if(Object.hasOwn(w.momentum,b)||Object.keys(w.momentum).length<WAVE_MAX_CELLS)w.momentum[b]={dx,dy,energy};
 if(!looseWaterAt(s,x,y))delete w.momentum[a];
 const breaking=toSea?.58:drop>.24?Math.min(.82,drop*1.20):0;
 const partner=waterSurfaceLevel(s,x,y)!==null?{x,y}:wavePartner(s,u,v);
 const strength=toSea?.093:.028;
 if(partner)wavePush(w,partner.x,partner.y,-strength,dx,dy,breaking*.33);
 // A transfer drives a balanced pressure dipole, not a rising mean water
 // level. Backwash returns a larger impulse into the connected sea.
 wavePush(w,u,v,partner?strength:0,dx,dy,breaking);
}
function windImpulse(s,w,active,c,bedAt,closed){
 if(s.time+WAVE_EPS<w.windAt)return;
 w.windAt=s.time+1.65;
 const wind=Math.max(0,c?.wind??0),tide=realmOption(s,'tideStrength');
 for(const role of active.slice(0,4)){
  const p=s.players?.[role];if(!p||p.hp<=0||p.offline)continue;
  const px=Math.floor(p.x),py=Math.floor(p.y),wet=[];
  const start=Math.floor(hash(s.seed,Math.floor(s.time/1.65),role,691)*waveLook.length);
  for(let i=0;i<waveLook.length;i++){
   const [ox,oy]=waveLook[(start+i)%waveLook.length],a=bedAt(px+ox,py+oy);
   if(a.sea&&!closed(a.x,a.y))wet.push(a);
  }
  let hit=null,peer=null,nearShore=null;
  for(const a of wet){
   const neighbors=waveAxes.map(([dx,dy])=>bedAt(a.x+dx,a.y+dy)).filter(b=>!closed(b.x,b.y,a));
   const other=neighbors.find(b=>b.sea);
   if(!other)continue;
   const shore=neighbors.find(b=>!b.sea&&b.floor<tideLevel(s)+.33&&b.floor>=tideLevel(s)-.04);
   if(!hit||shore){hit=a;peer=other;nearShore=shore;}
   if(shore){
    const probes=w.shoreProbes??={};
    if(!probes[a.id]&&Object.keys(probes).length>=24)delete probes[Object.keys(probes)[0]];
    probes[a.id]={x:a.x,y:a.y,until:s.time+12};
    break;
   }
  }
  if(!hit||!peer||wind<.01&&tide<=0)continue;
  const power=waveClamp(.111+wind*.105+tide*.012,.105,.28);
  const dx=nearShore?nearShore.x-hit.x:hit.x-peer.x,dy=nearShore?nearShore.y-hit.y:hit.y-peer.y;
  wavePush(w,hit.x,hit.y,power,dx,dy);
  wavePush(w,peer.x,peer.y,-power,dx,dy);
 }
}
function shoreSill(s,a,b){
 const dx=b.x-a.x,dy=b.y-a.y,x=a.x+(dx>0?1:0),y=a.y+(dy>0?1:0);
 return Math.min(groundCornerHeight(s,x,y),groundCornerHeight(s,x+Math.abs(dy),y+Math.abs(dx)));
}
const waveTerrainCache=new WeakMap();
function waveGeometryFor(s){
 let prior=waveTerrainCache.get(s);
 const rev=s.mapRevision??0;
 if(prior?.rev===rev&&prior.tiles.size<8192)return prior;
 const tiles=new Map(),corners=new Map(),sills=new Map();
 const tile=(x,y)=>{
  const id=cellKey(x,y);let v=tiles.get(id);
  if(!v){v={kind:terrain(s,x,y),floor:groundHeight(s,x+.5,y+.5)};tiles.set(id,v);}
  return v;
 };
 const corner=(x,y)=>{
  const id=cellKey(x,y);let n=corners.get(id);
  if(n===undefined){n=(tile(x-1,y-1).floor+tile(x,y-1).floor+tile(x-1,y).floor+tile(x,y).floor)*.25;corners.set(id,n);}
  return n;
 };
 const sill=(a,b)=>{
  const dx=b.x-a.x,dy=b.y-a.y,x=Math.max(a.x,b.x),y=Math.max(a.y,b.y);
  const id=(dx?'v':'h')+cellKey(x,y);let n=sills.get(id);
  if(n===undefined){n=Math.min(corner(x,y),corner(x+Math.abs(dy),y+Math.abs(dx)));sills.set(id,n);}
  return n;
 };
 prior={rev,tile,sill,tiles};waveTerrainCache.set(s,prior);return prior;
}
// The offshore spectrum is the driving boundary. At a connected shore a
// breaker moves finite water out of that same ocean reserve and back again.
// A breaker is a contiguous band of short swash routes. Each column keeps
// its own return path, so an ebb cannot refund water through a new barrier.
const SURF_MAX_LANES=24,SURF_MAX_REACH=3,SURF_MAX_BREAKS=3,SURF_HALF_WIDTH=3;
const surfFloor=(a,b,sill)=>Math.max(a.floor,b.floor,sill(a,b));
const surfLink=(a,b,closed)=>!closed(a.x,a.y)&&!closed(b.x,b.y)&&!closed(b.x,b.y,a);
function surfRemove(w,id){delete w.surfHeld[id];}
function surfRelease(w,lanes,id,chain){
 for(const c of chain)surfRemove(w,c.id);
 delete lanes[id];
}
function surfBreakers(s,w,bedAt,closed,sill,writeWater,wind){
 const shoaling=new Map();
 const runup=a=>{
  let height=shoaling.get(a.id);
  if(height===undefined){height=2.05*oceanWaveAt(s.seed,a.x+.5,a.y+.5,s.time,Math.max(.28,a.head-a.floor),wind).height;shoaling.set(a.id,height);}
  return height;
 };
 if(typeof writeWater!=='function')return 0;
 const lanes=w.surf??={},held=w.surfHeld??={};
 let moved=0;
 for(const [id,line] of Object.entries(lanes)){
  const sea=bedAt(line.x,line.y),q=w.cells[id],local=sea.boundary+(q?.h??0);
  const driver=line.driver&&w.cells[line.driver];
  const driven=driver?sea.boundary+driver.h-(line.loss??0):-Infinity;
  const origin=line.natural&&line.origin?bedAt(line.origin.x,line.origin.y):null;
  const swell=line.natural?(origin?.sea ? runup(origin)*.68+runup(sea)*.32-(line.loss??0):runup(sea)):-Infinity;
  const crest=sea.sea?sea.head+Math.max(local,driven,swell):-Infinity;
  const chain=line.chain;
  // A scoop or another legitimate consumer can remove tracked water.
  // Never return that unit to the sea a second time or pull some other
  // water in to replace it.
  for(const c of chain){
   c.n=Math.min(c.n,looseWaterAt(s,c.x,c.y));
   if(!c.n)surfRemove(w,c.id);
  }
  if(!chain.some(c=>c.n)){delete lanes[id];continue;}
  const tip=chain.at(-1),front=bedAt(tip.x,tip.y);
  if(!line.ebbing&&(s.time>=line.ends||crest<front.floor+.018||(!line.natural&&((driver??q)?.v??0)<-.045)||!chain.every(c=>c.n)))line.ebbing=true;
  if(!line.ebbing&&chain.length<SURF_MAX_REACH&&s.time>=line.step&&tip.n){
   // Continue in a real connected strip, not into a low inland bowl
   // just because it lies beyond the beach. Overtopped bulk runoff
   // remains a separate gravity-driven process.
   const b=bedAt(front.x+line.dx,front.y+line.dy);
   if(!b.sea&&!held[b.id]&&b.floor>=front.floor-.018&&
      crest>=surfFloor(front,b,sill)+.065&&
      front.floor+looseWaterAt(s,front.x,front.y)*VOXEL_HEIGHT>=sill(front,b)-.012&&
      surfLink(front,b,closed)&&looseWaterAt(s,b.x,b.y)<MOBILE_WATER_LIMIT&&drawOceanWater(s,1)){
    if(writeWater(s,b.x,b.y,1,false)){
     chain.push({id:b.id,x:b.x,y:b.y,n:1});held[b.id]=true;
     wavePush(w,b.x,b.y,0,line.dx,line.dy,.56);
     line.step=s.time+.17;moved++;
    }else returnOceanWater(s,1);
   }
   continue;
  }
  if(!line.ebbing||s.time<line.step)continue;
  // Ebb takes the outer edge back along its actual route. It cannot
  // jump over a wall, an emptied intermediate tile or a newly-raised
  // dune to refund the reservoir or make inland water disappear.
  if(!tip.n){chain.pop();if(!chain.length)delete lanes[id];continue;}
  const parent=chain.at(-2),back=parent?bedAt(parent.x,parent.y):sea;
  const head=front.floor+looseWaterAt(s,tip.x,tip.y)*VOXEL_HEIGHT;
  const limit=parent?Math.max(back.floor,sill(front,back)):(sea.sea?Math.max(sea.head,sill(front,back)):Infinity);
  if(!surfLink(front,back,closed)||head<=limit+.002||parent&&!parent.n){
   // A blocked, disconnected, or below-tide tail keeps its mass,
   // becoming ordinary stored water once its return path is lost.
   // Keep an open coastal tail across changing tide levels briefly.
   if(s.time-line.ends<1.4)continue;
   surfRelease(w,lanes,id,chain);continue;
  }
  if(parent&&!writeWater(s,parent.x,parent.y,tip.n,false)){
   if(s.time-line.ends>=1.4)surfRelease(w,lanes,id,chain);
   continue;
  }
  if(!writeWater(s,tip.x,tip.y,-tip.n,false)){
   if(parent)writeWater(s,parent.x,parent.y,-tip.n,false);
   continue;
  }
  if(parent){parent.n+=tip.n;held[parent.id]=true;}
  else returnOceanWater(s,tip.n);
  surfRemove(w,tip.id);chain.pop();line.step=s.time+.16;moved+=tip.n;
  wavePush(w,back.x,back.y,0,-line.dx,-line.dy,.42);
  if(!chain.length){
   delete lanes[id];q&&(q.surfAt=s.time+.50);
  }
 }
 let openings=Object.keys(lanes).length,started=0;
 if(openings>=SURF_MAX_LANES)return moved;
 const probes=w.shoreProbes??{};
 const canLand=(a,b,crest)=>!b.sea&&!held[b.id]&&b.floor>=a.head-.025&&b.floor<a.head+.34&&
  crest>=surfFloor(a,b,sill)+.064&&surfLink(a,b,closed)&&
  (!b.head||crest>=b.head+.032)&&looseWaterAt(s,b.x,b.y)<MOBILE_WATER_LIMIT;
 const land=(a,b,dx,dy,natural,origin=null,loss=0)=>{
  if(!drawOceanWater(s,1))return false;
  if(!writeWater(s,b.x,b.y,1,false)){returnOceanWater(s,1);return false;}
  held[b.id]=true;
  lanes[a.id]={x:a.x,y:a.y,dx,dy,chain:[{id:b.id,x:b.x,y:b.y,n:1}],step:s.time+.17,ends:s.time+.82,
   ebbing:false,natural,...(origin?(natural?{origin:{x:origin.x,y:origin.y},loss}:{driver:origin.id,loss}):{})};
  if(probes[a.id])probes[a.id].surfAt=s.time+1.18;
  wavePush(w,b.x,b.y,0,dx,dy,.72-loss*4);
  openings++;moved++;
  return true;
 };
 for(const [id,p] of Object.entries(probes))if(p.until<s.time)delete probes[id];
 const candidates=new Set([...Object.keys(probes),...Object.keys(w.cells)]);
 for(const id of candidates){
  if(openings>=SURF_MAX_LANES||started>=SURF_MAX_BREAKS)break;
  const q=w.cells[id],p=probes[id]??q,a=bedAt(p.x,p.y);
  if(!a.sea||closed(a.x,a.y)||lanes[a.id]||q?.surfAt>s.time||p.surfAt>s.time)continue;
  // Sample the same offshore phase that is rendered. Shoaling near the
  // bank increases run-up; an explicitly traveling local wave can also
  // drive it, but a falling crest alone never injects water.
  const natural=probes[id]?runup(a):-Infinity;
  const prior=probes[id]?2.05*oceanWaveAt(s.seed,a.x+.5,a.y+.5,s.time-.11,Math.max(.28,a.head-a.floor),wind).height:0;
  const local=(q?.v??0)>.024?a.boundary+q.h:-Infinity;
  const swell=natural>prior+.004?natural:-Infinity;
  const crest=a.head+Math.max(0,local,swell);
  if(crest<a.head+.073)continue;
  const target=waveAxes.map(([dx,dy])=>bedAt(a.x+dx,a.y+dy)).find(b=>canLand(a,b,crest));
  if(!target)continue;
  const dx=target.x-a.x,dy=target.y-a.y,risingNaturally=swell>=local;
  if(!land(a,target,dx,dy,risingNaturally))continue;
  started++;
  // Walk along the connected shore on both sides of the landing. A
  // neighboring column is funded only if the arriving crest overtops
  // its own sill and reaches it across open sea and open beach edges.
  const rims=[{sign:-1,sea:a,land:target},{sign:1,sea:a,land:target}];
  for(let width=1;width<=SURF_HALF_WIDTH; width++)for(const edge of rims){
   if(!edge.sea||openings>=SURF_MAX_LANES)continue;
   const tx=-dy*edge.sign,ty=dx*edge.sign;
   const sea=bedAt(edge.sea.x+tx,edge.sea.y+ty),b=bedAt(edge.land.x+tx,edge.land.y+ty);
   if(!sea.sea||lanes[sea.id]||w.cells[sea.id]?.surfAt>s.time||probes[sea.id]?.surfAt>s.time){edge.sea=null;continue;}
   const loss=width*.010;
   // The breaker shares head sideways, while the local swell still
   // determines where the edges lag or break up.
   const near=risingNaturally ? .68*swell+.32*runup(sea):local+(sea.boundary-a.boundary);
   const shoulder=Math.min(crest,sea.head+near)-loss;
   if(!surfLink(edge.sea,sea,closed)||
      Math.min(edge.sea.head,sea.head)<=sill(edge.sea,sea)+.002||
      !surfLink(edge.land,b,closed)||shoulder<surfFloor(edge.land,b,sill)+.028||
      !canLand(sea,b,shoulder)||!land(sea,b,dx,dy,risingNaturally,a,loss)){
    edge.sea=null;continue;
   }
   edge.sea=sea;edge.land=b;
  }
  // The breaker expends its impulse once, while the sheet's actual
  // depth and foam come from the finite volume transferred above.
  if(q){q.h=Math.max(0,q.h-.045);q.v*=.72;q.dx=dx;q.dy=dy;q.foam=Math.max(q.foam,.54);}
 }
 return moved;
}
// Move foam concentration along wet edges after the pressure/volume step.
// Direction is carried with the foam; where a bank blocks the incoming
// direction, the concentration fans out along the open flanks instead.
export function advectWaveFoam(w,bedAt,linked){
 const incoming=new Map(),add=(id,n,x,y)=>{
  const p=incoming.get(id)??[0,0,0];p[0]+=n;p[1]+=n*x;p[2]+=n*y;incoming.set(id,p);
 };
 const sources=Object.values(w.cells);
 for(const q of sources){
  const amount=q.foam*.91,a=bedAt(q.x,q.y);
  if(amount<.017||a.head===null)continue;
  const carry=w.momentum?.[a.id],dx=carry?.energy>.015?carry.dx:q.dx,dy=carry?.energy>.015?carry.dy:q.dy;
  const len=Math.hypot(dx,dy),targets=[];
  if(len>.01)for(const [x,y] of waveAxes){
   const b=bedAt(q.x+x,q.y+y);if(!linked(a,b))continue;
   const axis=(x*dx+y*dy)/len,peer=w.cells[b.id];
   // Do not move the wake opposite the current; turns follow wet flanks.
   const pressure=q.h-(peer?.h??0)+.25*(a.boundary-b.boundary);
   if(axis<-.2)continue;
   targets.push({b,x,y,score:Math.max(.04,.17+axis*.65+pressure)});
  }
  const total=targets.reduce((n,z)=>n+z.score,0);
  let moved=0;
  if(total>0)for(const z of targets){
   if(!waveCell(w,z.b.x,z.b.y))continue;
   const part=amount*.46*z.score/total;
   add(z.b.id,part,z.x,z.y);moved+=part;
  }
  add(a.id,amount-moved,dx||0,dy||0);
 }
 for(const [id,q] of Object.entries(w.cells)){
  const p=incoming.get(id);q.foam=p?Math.min(.96,p[0]):0;
  if(p&&Math.hypot(p[1],p[2])>p[0]*.12){
   const norm=Math.hypot(p[1],p[2]);q.dx=waveRound(p[1]/norm,.05);q.dy=waveRound(p[2]/norm,.05);
  }
 }
}
function publishWaves(s,w,detail){
 const out={},prior=s.waterMotion??{};
 for(const [id,q] of Object.entries(w.cells)){
  const m=detail[id],swash=w.surfHeld?.[id],crest=swash?0:waveRound(q.h,.015),foam=waveRound(q.foam+(m?.froth??0),.06);
  const lift=swash?0:m?.lift;
  if(!crest&&foam<.06&&!lift)continue;
  out[id]={crest:Number(crest.toFixed(3)),foam:Number(Math.min(1,foam).toFixed(2)),x:q.dx,y:q.dy,...(lift?{lift}:{})};
 }
 const older=Object.keys(prior),now=Object.keys(out);
 if(older.length!==now.length||now.some(id=>{
  const a=prior[id],b=out[id];return !a||a.crest!==b.crest||a.foam!==b.foam||a.x!==b.x||a.y!==b.y||a.lift!==b.lift;
 })){s.waterMotion=out;s.waterMotionRevision=(s.waterMotionRevision??0)+1;}
}
// Fixed-step shallow pressure lattice. Pairwise pressure gradients exchange
// momentum. There is no drag term in the wave equation; foam alone decays.
export function tickWaterWaves(s,active,climate,{blocked,writeWater}){
 if(!s.waterCycle)return 0;
 const w=waveState(s);
 if(!realmOption(s,'voxelDynamics')){
  if(Object.keys(s.waterMotion??{}).length){s.waterMotion={};s.waterMotionRevision=(s.waterMotionRevision??0)+1;}
  if(s.waterDetail)delete s.waterDetail;
  w.next=s.time+.60;return 0;
 }if(s.time+WAVE_EPS<w.next)return 0;
 w.next=Math.max(w.next+WAVE_STEP,s.time-WAVE_STEP);w.tick++;
 // Reuse static height and shore geometry across pulses. Topology itself
 // is checked against today's wet cells, tide and walls every step, so a
 // new inlet links immediately and a drained sill separates the two sides.
 const geometry=waveGeometryFor(s),cache=new Map(),openCache=new Map();
 const bedAt=(x,y)=>{
  const id=cellKey(x,y);let v=cache.get(id);if(v)return v;
  const {floor,kind}=geometry.tile(x,y),sea=marineWaterAt(s,x,y,kind,floor);
  const head=waterSurfaceLevel(s,x,y,floor,kind,sea);
  const boundary=sea&&head!==null?oceanWaveAt(s.seed,x+.5,y+.5,s.time,head-floor,climate?.wind??0).height:0;
  v={x,y,id,floor,head,sea,boundary};cache.set(id,v);return v;
 };
 const closed=(x,y,from)=>{
  const id=cellKey(x,y)+(from?'>'+cellKey(from.x,from.y):'');
  if(!openCache.has(id))openCache.set(id,blocked(x,y,from));
  return openCache.get(id);
 };
 windImpulse(s,w,active,climate,bedAt,closed);
 // Connected tiles use the same signed edge flux, regardless of map
 // chunks, render batches, the order they were awakened or hero distance.
 // Weak samples leave before a saturated domain can freeze the front.
 const crowded=waveCount(w)>=WAVE_MAX_CELLS*.86;
 for(const q of Object.values(w.cells)){
  const a=bedAt(q.x,q.y),quiet=Math.abs(q.h)+Math.abs(q.v);
  if(a.head===null||closed(q.x,q.y)||quiet<.0004&&!q.foam){waveForget(w,a.id);continue;}
  // Leave gentle motion inside the connected mesh, free the farthest
  // quiet margins when pressured (never discard a real water voxel).
  if(crowded&&quiet<.012&&q.foam<.04&&w.tick%3===0)waveForget(w,a.id);
 }
 const linked=(a,b)=>b.head!==null&&a.head!==null&&
  Math.min(a.head,b.head)>geometry.sill(a,b)+.002&&!closed(b.x,b.y,a)&&!closed(a.x,a.y);
 const expansion=Object.values(w.cells).filter(q=>Math.abs(q.h)+Math.abs(q.v)>.005)
  .sort((a,b)=>Math.abs(b.h)+Math.abs(b.v)-Math.abs(a.h)-Math.abs(a.v)||a.y-b.y||a.x-b.x);
 for(const q of expansion){
  const a=bedAt(q.x,q.y);
  if(waveCount(w)>=WAVE_MAX_CELLS)break;
  for(const [dx,dy] of waveAxes){
   const b=bedAt(q.x+dx,q.y+dy);
   if(!w.cells[b.id]&&linked(a,b))waveCell(w,b.x,b.y);
  }
 }
 const force={},step=Object.values(w.cells);
 for(const q of step){
  const a=bedAt(q.x,q.y);
  for(const [dx,dy] of waveEdges){
   const id=cellKey(q.x+dx,q.y+dy),n=w.cells[id];if(!n)continue;
   const b=bedAt(n.x,n.y);if(!linked(a,b))continue;
   const depth=Math.min(a.head-a.floor,b.head-b.floor);
   const pressure=(n.h-q.h+.14*(b.boundary-a.boundary))*(.10+Math.min(.10,Math.max(0,depth)*.15));
   force[a.id]=(force[a.id]??0)+pressure;force[b.id]=(force[b.id]??0)-pressure;
  }
 }
 for(const q of step){
  const a=bedAt(q.x,q.y);
  const velocity=waveClamp(q.v+(force[a.id]??0),-WAVE_MAX_SPEED,WAVE_MAX_SPEED);
  const level=waveClamp(q.h+velocity,-Math.min(.31,(a.head-a.floor)*.78),WAVE_MAX_CREST);
  q.v=level===q.h+velocity?velocity:0;q.h=level;
  if(a.sea&&a.head-a.floor<.31&&level>.045&&q.v>.046){
   const landing=waveAxes.map(([dx,dy])=>bedAt(q.x+dx,q.y+dy))
    .find(b=>!closed(b.x,b.y,a)&&(!b.sea||b.head-b.floor<.13)&&b.floor<=a.head+.25);
   if(landing){
    q.foam=Math.max(q.foam,Math.min(.75,.17+q.v*1.8));
    q.dx=landing.x-q.x;q.dy=landing.y-q.y;
   }
  }
  if(Math.abs(q.h)+Math.abs(q.v)<.0004&&!q.foam)waveForget(w,a.id);
 }
 const surfMoved=surfBreakers(s,w,bedAt,closed,geometry.sill,writeWater,climate?.wind??0);
 if(surfMoved)cache.clear(); // Swash just changed which tiles are wet.
 if(Object.values(w.cells).some(q=>q.foam>.015))advectWaveFoam(w,bedAt,linked);
 for(const [id,e] of Object.entries(w.beach??{}))if(e.until<s.time||!s.voxelWater?.[id])delete w.beach[id];
 const detail=active.length?tickWaterDetail(s,w,active,bedAt,closed):{};
 if(!active.length&&s.waterDetail)delete s.waterDetail;
 for(const k of Object.keys(w.runup))if(w.runup[k]+1<s.time)delete w.runup[k];
 if(w.tick%5===0)for(const id of Object.keys(w.momentum))if(!(s.voxelWater?.[id]>0))delete w.momentum[id];
 if(s.time+WAVE_EPS>=w.publishAt){w.publishAt=s.time+.36;publishWaves(s,w,detail);}
 return surfMoved;
}
