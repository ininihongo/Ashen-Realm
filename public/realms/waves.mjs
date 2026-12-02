import {tickWaterDetail} from './detail-water.mjs';
import {cellKey,hash,terrain,groundHeight,groundCornerHeight,waterSurfaceLevel,marineWaterAt,looseWaterAt,tideLevel,realmOption,drawOceanWater,returnOceanWater,VOXEL_HEIGHT,MOBILE_WATER_LIMIT,sameRealmLand,wallBlocks} from './world.mjs';

const WAVE_STEP=.18,WAVE_MAX_CELLS=240,WAVE_MAX_SPEED=.38,WAVE_MAX_CREST=.47,WAVE_EPS=1e-7;
const waveAxes=[[0,-1],[-1,0],[1,0],[0,1]];
const waveLook=[[0,0],[2,0],[-2,0],[0,2],[0,-2],[4,0],[-4,0],[0,4],[0,-4],[3,3],[-3,3],[-3,-3],[3,-3],[7,1],[-7,-1],[1,-7],[-1,7],[9,0],[-9,0],[0,9],[0,-9],[13,0],[-13,0],[0,13],[0,-13],[11,11],[-11,11],[11,-11],[-11,-11],[18,0],[-18,0],[0,18],[0,-18]];
const waveClamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const waveRound=(v,step)=>Math.round(v/step)*step;
function waveState(s){
 if(!s.waterCycle)return null;
 return s.waterWaves??={next:s.time+WAVE_STEP,publishAt:0,windAt:0,tick:0,cells:{},momentum:{},runup:{}};
}
function waveCell(w,x,y){
 const k=cellKey(x,y);let q=w.cells[k];
 if(!q&&Object.keys(w.cells).length<WAVE_MAX_CELLS)q=w.cells[k]={x,y,h:0,v:0,foam:0,dx:0,dy:0};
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
 return (s.waterWaves?.runup?.[cellKey(x,y)]??0)<=s.time;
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
 if(wind<.01&&tide<=0)return;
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
   if(shore)break;
  }
  if(!hit||!peer)continue;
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
function waveRunup(s,w,bedAt,closed,writeWater){
 const candidates=Object.values(w.cells).filter(q=>q.h>.068&&q.v>0&&bedAt(q.x,q.y).sea)
  .sort((a,b)=>b.h-a.h);
 let count=0;
 for(const q of candidates){
  if(count>=2)break;
  const a=bedAt(q.x,q.y),top=a.head+q.h;
  let beach=null;
  for(const [dx,dy] of waveAxes){
   const b=bedAt(a.x+dx,a.y+dy),key=cellKey(b.x,b.y);
   // A crest runs over water already on the beach as well as bare
   // sand. The existing column contributes to the opposing water head.
   const head=b.head??b.floor,clearance=b.head===null?.022:VOXEL_HEIGHT*.68;
   if(b.sea||w.beach?.[key]||(b.head===null&&b.floor<a.head-.045)||head>top-clearance||looseWaterAt(s,b.x,b.y)>=MOBILE_WATER_LIMIT||
      w.runup[key]||closed(b.x,b.y,a)||top<=shoreSill(s,a,b))continue;
   if(!beach||head<(beach.head??beach.floor))beach=b;
  }
  if(!beach||!drawOceanWater(s,1))continue;
  if(!writeWater(s,beach.x,beach.y,1,false)){returnOceanWater(s,1);continue;}
  const dx=beach.x-a.x,dy=beach.y-a.y,key=cellKey(beach.x,beach.y);
  w.runup[key]=s.time+.72;
  (w.beach??={})[key]={x:a.x,y:a.y,until:s.time+5};
  // Run-up spends part of the crest; the remaining impulse reflects.
  q.v=-Math.abs(q.v)*.78;q.h-=.048;q.foam=Math.max(q.foam,.58);q.dx=dx;q.dy=dy;
  wavePush(w,beach.x,beach.y,.026,dx,dy,.78);
  if(Object.hasOwn(w.momentum,key)||Object.keys(w.momentum).length<WAVE_MAX_CELLS)w.momentum[key]={dx:-dx,dy:-dy,energy:.08};
  count++;
 }
 return count;
}
function publishWaves(s,w,detail){
 const out={},prior=s.waterMotion??{};
 for(const [id,q] of Object.entries(w.cells)){
  const m=detail[id],crest=waveRound(q.h,.015),foam=waveRound(q.foam+(m?.froth??0),.06);
  if(!crest&&foam<.06&&!m?.lift)continue;
  out[id]={crest:Number(crest.toFixed(3)),foam:Number(Math.min(1,foam).toFixed(2)),x:q.dx,y:q.dy,...(m?.lift?{lift:m.lift}:{})};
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
 w.next=s.time+WAVE_STEP;w.tick++;
 if(w.tick%5===0&&active.length){
  const heroes=active.map(id=>s.players?.[id]).filter(p=>p?.hp>0&&!p.offline);
  if(heroes.length)for(const [id,q] of Object.entries(w.cells))
   if(heroes.every(p=>Math.abs(p.x-q.x)>40||Math.abs(p.y-q.y)>40))delete w.cells[id];
 }
 const cache=new Map();
 const bedAt=(x,y)=>{
  const id=cellKey(x,y);let v=cache.get(id);if(v)return v;
  const floor=groundHeight(s,x+.5,y+.5),kind=terrain(s,x,y),sea=marineWaterAt(s,x,y,kind,floor);
  const head=waterSurfaceLevel(s,x,y,floor,kind);
  v={x,y,id,floor,head,sea};cache.set(id,v);return v;
 };
 windImpulse(s,w,active,climate,bedAt,blocked);
 // A dry neighbor reflects pressure unless a real run-up unit wets it.
 const connected=(a,b)=>b.head!==null&&!blocked(b.x,b.y,a)&&Math.max(a.head,b.head)>shoreSill(s,a,b)+.003;
 for(const q of Object.values(w.cells)){
  const a=bedAt(q.x,q.y);
  if(a.head===null||blocked(q.x,q.y)){delete w.cells[a.id];continue;}
  if(Math.abs(q.h)+Math.abs(q.v)<=.003)continue;
  for(const [dx,dy] of waveAxes){
   const b=bedAt(q.x+dx,q.y+dy);
   if(!w.cells[b.id]&&connected(a,b))waveCell(w,b.x,b.y);
  }
 }
 const force={},step=Object.values(w.cells);
 for(const q of step){
  const a=bedAt(q.x,q.y);
  // Evaluate each shared edge once and apply opposite pressures. Cells
  // created at this step participate immediately, with no source term.
  for(const [dx,dy] of [[1,0],[0,1]]){
   const b=bedAt(q.x+dx,q.y+dy),n=w.cells[b.id];
   if(!n||!connected(a,b))continue;
   const depth=Math.min(a.head-a.floor,b.head-b.floor);
   const pressure=(n.h-q.h)*(.10+Math.min(.10,Math.max(0,depth)*.15));
   force[a.id]=(force[a.id]??0)+pressure;force[b.id]=(force[b.id]??0)-pressure;
  }
 }
 for(const q of step){
  const a=bedAt(q.x,q.y);
  const velocity=waveClamp(q.v+(force[a.id]??0),-WAVE_MAX_SPEED,WAVE_MAX_SPEED);
  const level=waveClamp(q.h+velocity,-Math.min(.31,(a.head-a.floor)*.78),WAVE_MAX_CREST);
  q.v=level===q.h+velocity?velocity:0;q.h=level;q.foam=Math.max(0,q.foam-.064);
  if(a.sea&&a.head-a.floor<.31&&level>.045&&q.v>.046){
   const landing=waveAxes.map(([dx,dy])=>bedAt(q.x+dx,q.y+dy))
    .find(b=>!blocked(b.x,b.y,a)&&(!b.sea||b.head-b.floor<.13)&&b.floor<=a.head+.25);
   if(landing){
    q.foam=Math.max(q.foam,Math.min(.75,.17+q.v*1.8));
    q.dx=landing.x-q.x;q.dy=landing.y-q.y;
   }
  }
  if(Math.abs(q.h)+Math.abs(q.v)<.0004&&!q.foam)delete w.cells[a.id];
 }
 const runup=waveRunup(s,w,bedAt,blocked,writeWater);
 for(const [id,e] of Object.entries(w.beach??{}))if(e.until<s.time||!s.voxelWater?.[id])delete w.beach[id];
 const detail=active.length?tickWaterDetail(s,w,active,bedAt,blocked):{};
 if(!active.length&&s.waterDetail)delete s.waterDetail;
 for(const k of Object.keys(w.runup))if(w.runup[k]+1<s.time)delete w.runup[k];
 if(w.tick%5===0)for(const id of Object.keys(w.momentum))if(!(s.voxelWater?.[id]>0))delete w.momentum[id];
 if(s.time+WAVE_EPS>=w.publishAt){w.publishAt=s.time+.36;publishWaves(s,w,detail);}
 return runup;
}
