import {SIDE,cellKey,hash,terrain,groundHeight,groundCornerHeight,waterSurfaceLevel,marineWaterAt,looseWaterAt,realmOption,drawOceanWater,returnOceanWater,waterUnitHeight,MOBILE_WATER_LIMIT,sameRealmLand,wallBlocks} from './world.mjs';

const WAVE_STEP=.18,WAVE_MAX_CELLS=384,WAVE_MAX_SPEED=.22,WAVE_MAX_CREST=.43,WAVE_EPS=1e-7;
const waveEdges=[[1,0],[0,1]];
const waveAxes=[[0,-1],[-1,0],[1,0],[0,1]];
const waveLook=[[0,0],[2,0],[-2,0],[0,2],[0,-2],[4,0],[-4,0],[0,4],[0,-4],[3,3],[-3,3],[-3,-3],[3,-3],[7,1],[-7,-1],[1,-7],[-1,7],[9,0],[-9,0],[0,9],[0,-9],[13,0],[-13,0],[0,13],[0,-13],[11,11],[-11,11],[11,-11],[-11,-11],[18,0],[-18,0],[0,18],[0,-18]];
const waveInterval=s=>s.waterFlowPace===2?WAVE_STEP/2:WAVE_STEP;
const waveClamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const waveRound=(v,step)=>Math.round(v/step)*step;
function waveState(s){
 if(!s.waterCycle)return null;
 if(s.waterWaves?.volumeModel!==1){
  // Old crests were display offsets. They cannot be interpreted as mass.
  // Previously funded swash stays in the saved loose-water ledger.
  const old=s.waterWaves,beach={...(old?.beach??{})};
  for(const line of Object.values(old?.surf??{})){
   const tip=line.chain?.[0];
   if(tip&&looseWaterAt(s,tip.x,tip.y)>0)beach[tip.id]={x:line.x,y:line.y,until:s.time+5};
  }
  s.waterWaves={volumeModel:1,next:s.time+waveInterval(s),publishAt:0,windAt:0,tick:0,cells:{},faces:{},momentum:old?.momentum??{},beach,retired:0};
  delete s.waterDetail;
  if(s.waterMotion){s.waterMotion={};s.waterMotionRevision=(s.waterMotionRevision??0)+1;}
 }
 return s.waterWaves;
}
const waveCounts=new WeakMap();
const WAVE_CURRENT_CELLS=224,WAVE_CURRENT_DURATION=3.8;
function waveCount(w){
 let n=waveCounts.get(w.cells);
 if(n===undefined){n=Object.keys(w.cells).length;waveCounts.set(w.cells,n);}
 return n;
}
function waveForget(w,id){
 const q=w.cells[id];if(!q)return;
 // Keep the net signed residue when a cell leaves the resolved surface.
 // This is not a source: the reference volume stays in the world ledger.
 w.retired+=q.h;
 const n=waveCount(w);delete w.cells[id];waveCounts.set(w.cells,n-1);
}
function waveCell(w,x,y){
 const k=cellKey(x,y);let q=w.cells[k];
 if(!q&&waveCount(w)<WAVE_MAX_CELLS){
  q=w.cells[k]={x,y,h:0,v:0,foam:0,dx:0,dy:0};
  waveCounts.set(w.cells,waveCount(w)+1);
 }
 return q;
}
function faceKey(a,b){
 const first=a.y===b.y?a.x<b.x:a.y<b.y;
 return {id:cellKey(first?a.x:b.x,first?a.y:b.y)+(a.y===b.y?':e':':s'),sign:first?1:-1};
}
function foamAt(w,a,dx,dy,foam){
 const q=waveCell(w,a.x,a.y);if(!q)return;
 if(dx||dy){q.dx=dx;q.dy=dy;}
 if(foam)q.foam=Math.max(q.foam,foam);
}
function kickFace(w,a,b,amount){
 if(Math.abs(a.x-b.x)+Math.abs(a.y-b.y)!==1)return;
 if(!waveCell(w,a.x,a.y)||!waveCell(w,b.x,b.y))return;
 const {id,sign}=faceKey(a,b);
 w.faces[id]=waveClamp((w.faces[id]??0)+amount*sign,-WAVE_MAX_SPEED,WAVE_MAX_SPEED);
}
export function waveDisplacement(s,x,y){return s.waterWaves?.volumeModel===1?(s.waterWaves.cells[cellKey(x,y)]?.h??0):0;}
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
 if(b)kickFace(w,b,{x,y},Math.min(.045,.014*units));
}
// Relax neighbouring velocity gradients and damp bed-adjacent motion;
 // deep ocean waves retain momentum much longer than a shallow film.
export function waterMomentumRetention(depth,river,sea=false){
  if(sea)return .992;
  const drag=(river?.037:.019)/(1+Math.max(0,depth)*5);
  return .992-drag;
 }
 function registerRiverCurrent(s,w,id,dx,dy,drop,units){
  const list=w.currents??={};const prior=list[id];
  if(!prior&&Object.keys(list).length>=WAVE_CURRENT_CELLS)return;
  const d=Math.hypot(dx,dy)||1,rate=Math.min(1,.17+Math.max(0,drop)*1.22+units*.105);
  const hold=prior&&s.time-prior.at<1.6?.40:0;
  const u=dx/d*(1-hold)+(prior?.x??0)*hold,v=dy/d*(1-hold)+(prior?.y??0)*hold;
  list[id]={x:u,y:v,speed:rate*(1-hold)+(prior?.speed??0)*hold,at:s.time};
 }
export function carryWaterFlow(s,x,y,u,v,drop,toSea,river=false,units=1){
 const w=waveState(s);if(!w)return;
 const a=cellKey(x,y),b=cellKey(u,v),dx=u-x,dy=v-y,incident=w.momentum[a];
 if(river){registerRiverCurrent(s,w,a,dx,dy,drop,units);if(!toSea&&!w.currents?.[b])registerRiverCurrent(s,w,b,dx,dy,drop,units);}
 const energy=waveClamp((incident?.energy??0)+Math.max(0,drop)*.37-Math.max(0,-drop)*.88,0,.13);
 if(Object.hasOwn(w.momentum,b)||Object.keys(w.momentum).length<WAVE_MAX_CELLS)w.momentum[b]={dx,dy,energy};
 if(!looseWaterAt(s,x,y))delete w.momentum[a];
 const breaking=toSea?.58:drop>.24?Math.min(.82,drop*1.20):0;
 const adjacent=Math.abs(dx)+Math.abs(dy)===1;
 const partner=adjacent&&waterSurfaceLevel(s,x,y)!==null?{x,y}:wavePartner(s,u,v);
 if(partner){kickFace(w,partner,{x:u,y:v},toSea?.088:.036);foamAt(w,partner,dx,dy,breaking*.33);}
 foamAt(w,{x:u,y:v},dx,dy,breaking);
}
function windImpulse(s,w,active,c,bedAt,linked){
 if(s.time+WAVE_EPS<w.windAt)return;
 w.windAt=s.time+1.4;
 const wind=Math.max(0,c?.wind??0);if(wind<.025)return;
 const pulse=Math.floor((s.time+WAVE_EPS)/1.4),seeded=new Set();
 // Set energy on wet cell faces only. Both the near band and the band
 // in a surveyed chunk enter the same conservative physical solver.
 const front=c?.front?.wind,weatherDirection=front&&Number.isFinite(front.x+front.y)?
  Math.abs(front.x)>=Math.abs(front.y)?[Math.sign(front.x)||1,0]:[0,Math.sign(front.y)||1]:null;
 function band(x,y,dx,dy){
  const a=bedAt(x,y),b=bedAt(x+dx,y+dy);
  if(a.sea!==b.sea||!linked(a,b)||seeded.has(a.id)||seeded.has(b.id))return false;
  const limit=a.sea?2:1;
  let moved=false;
  for(let j=-limit;j<=limit;j++){
   const u=bedAt(x-dy*j,y+dx*j),v=bedAt(x+dx-dy*j,y+dy+dx*j);
   if(u.sea!==a.sea||v.sea!==a.sea||!linked(u,v)||seeded.has(u.id)||seeded.has(v.id))continue;
   const depth=Math.min(u.head-u.floor,v.head-v.floor);
   if(depth<.045)continue;
   const gust=Math.min(.105,.024+wind*.06)*(a.sea?1:Math.min(.78,depth*4));
   kickFace(w,u,v,gust*(1-Math.abs(j)*.24));seeded.add(u.id);seeded.add(v.id);moved=true;
  }
  return moved;
 }
 for(const role of active.slice(0,4)){
  const p=s.players?.[role];if(!p||p.hp<=0||p.offline)continue;
  const px=Math.floor(p.x),py=Math.floor(p.y);
  const start=Math.floor(hash(s.seed,pulse,role,691)*waveLook.length);
  const [dx,dy]=weatherDirection??waveAxes[Math.floor(hash(s.seed,Math.floor(s.time/14),role,692)*4)];
  for(let i=0;i<waveLook.length;i++){
   const [ox,oy]=waveLook[(start+i)%waveLook.length];
   if(band(px+ox,py+oy,dx,dy))break;
  }
  // Previously, standing inland or panning over a surveyed shore meant
  // no wind could enter that body at all. Rotate a bounded set of charted
  // chunks independently of the camera and the player’s line of sight.
  const vision=p.vision??{},chunks=Object.keys(vision);
  let visited=0;
  for(let offset=0;offset<Math.min(6,chunks.length);offset++){
   const key=chunks[(pulse*3+offset+role)%chunks.length],rows=vision[key];
   if(!rows)continue;
   const [cx,cy]=key.split(',').map(Number);
   if(!Number.isInteger(cx)||!Number.isInteger(cy)||Math.max(Math.abs((cx+.5)*SIDE-px),Math.abs((cy+.5)*SIDE-py))<=SIDE)continue;
   const shift=Math.floor(hash(s.seed,pulse,cx^cy,693)*64);
   // Sweep samples across the charted area, not solely the center. Try
   // sideways if a narrow river lies perpendicular to today's wind.
   let found=false;
   for(let i=0;i<64;i++){
    const j=(shift+i*21)%64,u=j%8*2+((pulse+cx)&1),v=Math.floor(j/8)*2+((pulse+cy)&1);
    if(!(rows[v]&(1<<u)))continue;
    const x=cx*SIDE+u,y=cy*SIDE+v;
    if(band(x,y,dx,dy)||band(x,y,-dy,dx)){found=true;break;}
   }
   if(found&&++visited>=1)break;
  }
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
   const pressure=q.h-(peer?.h??0);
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
function publishWaves(s,w){
 const out={},prior=s.waterMotion??{};
 for(const [id,q] of Object.entries(w.cells)){
  const crest=waveRound(q.h,.008),foam=waveRound(q.foam,.04);
  if(!crest&&foam<.04)continue;
  out[id]={crest:Number(crest.toFixed(3)),foam:Number(Math.min(1,foam).toFixed(2)),x:q.dx,y:q.dy};
 }
 for(const [id,c] of Object.entries(w.currents??{})){
  const age=s.time-c.at;
  if(age>WAVE_CURRENT_DURATION){delete w.currents[id];continue;}
  const d=Math.hypot(c.x,c.y);if(d<.15)continue;
  const flow=waveRound(c.speed*Math.min(1,(WAVE_CURRENT_DURATION-age)/1.1),.08);
  if(flow<.08)continue;
  // Bulk direction, from measured transfers, is independent of
  // reflected short waves. Both clients consume the same sparse rows.
  const row=out[id]??={crest:0,foam:0,x:0,y:0};
  Object.assign(row,{x:waveRound(c.x/d,.05),y:waveRound(c.y/d,.05),flow});
 }
 const older=Object.keys(prior),now=Object.keys(out);
 if(older.length!==now.length||now.some(id=>{
  const a=prior[id],b=out[id];return !a||a.crest!==b.crest||a.foam!==b.foam||a.x!==b.x||a.y!==b.y||a.flow!==b.flow||a.lift!==undefined;
 })){s.waterMotion=out;s.waterMotionRevision=(s.waterMotionRevision??0)+1;}
}
export function tickWaterWaves(s,active,climate,{blocked,writeWater}){
 const unit=waterUnitHeight(s);
 if(!s.waterCycle)return 0;
 const w=waveState(s);
 if(!realmOption(s,'voxelDynamics')){
  if(Object.keys(s.waterMotion??{}).length){s.waterMotion={};s.waterMotionRevision=(s.waterMotionRevision??0)+1;}
  if(s.waterDetail)delete s.waterDetail;
  w.next=s.time+.60;return 0;
 }if(s.time+WAVE_EPS<w.next)return 0;
 const interval=waveInterval(s);
 w.next=Math.max(w.next+interval,s.time-interval);w.tick++;
 // Reuse static height and shore geometry across pulses. Topology itself
 // is checked against today's wet cells, tide and walls every step, so a
 // new inlet links immediately and a drained sill separates the two sides.
 const geometry=waveGeometryFor(s),cache=new Map(),openCache=new Map();
 const bedAt=(x,y)=>{
  const id=cellKey(x,y);let v=cache.get(id);if(v)return v;
  const {floor,kind}=geometry.tile(x,y),sea=marineWaterAt(s,x,y,kind,floor);
  const head=waterSurfaceLevel(s,x,y,floor,kind,sea);
  v={x,y,id,floor,head,sea,river:kind==='river'};cache.set(id,v);return v;
 };
 const closed=(x,y,from)=>{
  const id=cellKey(x,y)+(from?'>'+cellKey(from.x,from.y):'');
  if(!openCache.has(id))openCache.set(id,blocked(x,y,from));
  return openCache.get(id);
 };
 const linked=(a,b)=>a.head!==null&&b.head!==null&&
  Math.min(a.head,b.head)>geometry.sill(a,b)+.002&&!closed(b.x,b.y,a)&&!closed(a.x,a.y);
 windImpulse(s,w,active,climate,bedAt,linked);
 const crowded=waveCount(w)>=WAVE_MAX_CELLS*.86;
 const expansion=[];
 for(const q of Object.values(w.cells)){
  const a=bedAt(q.x,q.y);
  if(a.head===null||closed(q.x,q.y)){waveForget(w,a.id);continue;}
  const moving=Math.abs(q.h)+Math.abs(q.v),linkedKick=waveEdges.some(([dx,dy])=>
   Math.abs(w.faces[faceKey(a,bedAt(a.x+dx,a.y+dy)).id]??0)>.000015||
   Math.abs(w.faces[faceKey(a,bedAt(a.x-dx,a.y-dy)).id]??0)>.000015);
  if((moving<.00012||crowded&&moving<.009&&w.tick%3===0)&&q.foam<.03&&!linkedKick){waveForget(w,a.id);continue;}
  if(moving>.00035||linkedKick)expansion.push(q);
 }
 expansion.sort((a,b)=>Math.abs(b.h)+Math.abs(b.v)-Math.abs(a.h)-Math.abs(a.v)||a.y-b.y||a.x-b.x);
 for(const q of expansion){
  if(waveCount(w)>=WAVE_MAX_CELLS)break;
  const a=bedAt(q.x,q.y);
  for(const [dx,dy] of waveAxes){
   const b=bedAt(q.x+dx,q.y+dy);if(linked(a,b))waveCell(w,b.x,b.y);
  }
 }
 // Each wet face owns one momentum and one signed transfer. Crest and
 // trough are the volume entering and leaving cells, in equal amounts.
 // Use a common surface snapshot for pressure, and reserve available
 // depth centrally so simultaneous outflows never overdraw a tile.
 const faces={},before={},next={},travel={},cells=Object.values(w.cells);
 for(const q of cells){const id=cellKey(q.x,q.y);before[id]=next[id]=q.h;}
 const carry=(id,dx,dy,n)=>{
  const d=travel[id]??=[0,0,0];d[0]+=dx*n;d[1]+=dy*n;d[2]+=Math.abs(n);
 };
 for(const q of cells){
  const a=bedAt(q.x,q.y);
  for(const [dx,dy] of waveEdges){
   const b=bedAt(q.x+dx,q.y+dy),n=w.cells[b.id];if(!n||!linked(a,b))continue;
   const id=faceKey(a,b).id,da=a.head-a.floor,db=b.head-b.floor;
   const depth=Math.min(da,db);
   const river=a.river||b.river,sea=a.sea&&b.sea,last=w.faces[id]??0;
   const retain=waterMomentumRetention(depth,river,sea);
   let shear=0;
   // Explicit, small lateral momentum diffusion on already moving wet
   // faces. Bed drag dissipates motion; this term evens velocity shear.
   if(!sea&&last)for(const side of [-1,1]){
    const neighbor=w.faces[cellKey(a.x+side*dy,a.y+side*dx)+(dx?':e':':s')];
    if(neighbor) shear+=(neighbor-last)*(river?.019:.011);
   }
   const crestPressure=(before[a.id]-before[b.id]);
   const rate=waveClamp(last*retain+shear+crestPressure*(.10+Math.min(.11,depth*.13)),-WAVE_MAX_SPEED,WAVE_MAX_SPEED);
   const amount=rate>=0?Math.min(rate,Math.max(0,da*.84+next[a.id]),Math.max(0,WAVE_MAX_CREST-next[b.id])):
    -Math.min(-rate,Math.max(0,db*.84+next[b.id]),Math.max(0,WAVE_MAX_CREST-next[a.id]));
   if(Math.abs(amount)<.000006)continue;
   next[a.id]-=amount;next[b.id]+=amount;faces[id]=amount;
   carry(a.id,dx,dy,amount);carry(b.id,dx,dy,amount);
  }
 }
 w.faces=faces;
 for(const q of cells){
  const a=bedAt(q.x,q.y),flow=travel[a.id];
  q.v=next[a.id]-before[a.id];q.h=next[a.id];
  if(flow&&Math.hypot(flow[0],flow[1])>.003){
   const m=Math.hypot(flow[0],flow[1]);
   q.dx=waveRound(flow[0]/m,.05);q.dy=waveRound(flow[1]/m,.05);
   if(a.head-a.floor<.34&&flow[2]>.092&&q.v>.025)q.foam=Math.max(q.foam,Math.min(.75,(flow[2]-.045)*4.2));
  }
 }
 let moved=0;
 if(typeof writeWater==='function')for(const q of cells){
  if(q.h<unit+.008||moved>=3)continue;
  const a=bedAt(q.x,q.y);if(!a.sea)continue;
  // Unlike old scripted run-up, even a crest cannot put bulk water
  // on an uphill bed. It can enter a real lower outlet or basin.
  const toward=waveAxes.map(([dx,dy])=>bedAt(a.x+dx,a.y+dy)).filter(b=>
   !b.sea&&b.floor<=a.floor+WAVE_EPS&&!closed(b.x,b.y,a)&&
   a.head+q.h>Math.max(geometry.sill(a,b),b.head??b.floor)+unit+WAVE_EPS&&
   looseWaterAt(s,b.x,b.y)<MOBILE_WATER_LIMIT).sort((b,c)=>(b.head??b.floor)-(c.head??c.floor))[0];
  if(!toward||!drawOceanWater(s,1))continue;
  if(!writeWater(s,toward.x,toward.y,1,false,a)){returnOceanWater(s,1);continue;}
  q.h-=unit;w.retired+=unit;cache.delete(toward.id);
  foamAt(w,toward,toward.x-a.x,toward.y-a.y,.56);moved++;
 }
 if(Object.values(w.cells).some(q=>q.foam>.015))advectWaveFoam(w,bedAt,linked);
 for(const [id,e] of Object.entries(w.beach??{}))if(e.until<s.time||!s.voxelWater?.[id])delete w.beach[id];
 if(w.tick%5===0)for(const id of Object.keys(w.momentum))if(!(s.voxelWater?.[id]>0))delete w.momentum[id];
 if(s.time+WAVE_EPS>=w.publishAt){w.publishAt=s.time+interval*2;publishWaves(s,w);}
 return moved;
}
