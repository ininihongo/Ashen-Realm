import {cellKey,hash,terrain,groundHeight,tideLevel,waterCapacity,tidalCell,realmOption,markWaterChanged,looseWaterAt,wallBlocks} from './world.mjs';
import {placeLooseWater,wakeVoxel} from './voxels.mjs';

const HYDRO_SIDE=16,HYDRO_MAX_REGIONS=24,HYDRO_MAX_FEEDS=16000,HYDRO_MAX_SNOW=4096,HYDRO_STEP=2.8;
const hydroOffsets=Array.from({length:HYDRO_SIDE*HYDRO_SIDE},(_,i)=>[i%HYDRO_SIDE,Math.floor(i/HYDRO_SIDE)])
 .sort((a,b)=>Math.hypot(a[0]-7.5,a[1]-7.5)-Math.hypot(b[0]-7.5,b[1]-7.5)||a[1]-b[1]||a[0]-b[0]);
const hydroBearing=Array.from({length:16},(_,i)=>[Math.cos(i*Math.PI/8),Math.sin(i*Math.PI/8)]);
const hydroNearRadii=[8,16,24,36,52,76,108,150,210,300,420,600,850,1200,1700,2400];
const hydroEps=1e-7;
const hydroAt=(x,y)=>[Math.floor((x+8)/HYDRO_SIDE),Math.floor((y+8)/HYDRO_SIDE)];

export function enableOceanCycle(s){
 if(s.waterCycle?.version===1)return false;
 s.waterCycle={version:1,taken:0,returned:0,precipitated:0,imported:0,tick:0,next:s.time,regions:{},cursor:0};
 s.waterFeeds??={};s.snowWater??={};
 markWaterChanged(s);return true;
}
function hydroCoast(s,x,y){
 const wet=(a,b)=>terrain(s,a,b)==='ocean'&&groundHeight(s,a+.5,b+.5)<tideLevel(s);
 if(wet(x,y))return {x,y};
 const spin=Math.floor(hash(s.seed,x,y,531)*hydroBearing.length);
 for(const radius of hydroNearRadii)for(let i=0;i<hydroBearing.length;i++){
  const [u,v]=hydroBearing[(spin+i)%hydroBearing.length],a=x+Math.round(radius*u),b=y+Math.round(radius*v);
  if(wet(a,b))return {x:a,y:b};
 }
 return null;
}
function hydroRegion(s,state,x,y){
 const [cx,cy]=hydroAt(x,y),id=cellKey(cx,cy);
 let r=state.regions[id];if(r){r.seen=state.tick;return r;}
 const keys=Object.keys(state.regions);
 if(keys.length>=HYDRO_MAX_REGIONS){
  // Prefer to retire quiet, distant basins. Stored snow and liquid are
  // not erased, and will resume when that region is visited again.
  const old=keys.sort((a,b)=>{
   const ra=state.regions[a],rb=state.regions[b];
   return Number(!!(ra.cloud||ra.snow.length))-Number(!!(rb.cloud||rb.snow.length))||ra.seen-rb.seen;
  })[0];
  state.returned+=state.regions[old].cloud;
  delete state.regions[old];
 }
 const west=cx*HYDRO_SIDE-8,north=cy*HYDRO_SIDE-8,ocean=hydroCoast(s,west+8,north+8);
 r={id,west,north,ocean,seen:state.tick,scan:0,cloud:0,wetCarry:0,feeds:[],snow:[],snowCursor:0};
 state.regions[id]=r;return r;
}
function hydroProtected(s,x,y){
 if(wallBlocks(s,x+.5,y+.5,.64))return true;
 for(const b of Object.values(s.buildings??{}))
  if(b.hp>0&&b.type!=='flag'&&(b.x-x-.5)**2+(b.y-y-.5)**2<b.radius*b.radius)return true;
 return false;
}
function hydroSurvey(s,state,r,limit){
 const end=Math.min(hydroOffsets.length,r.scan+limit);let size=Object.keys(s.waterFeeds).length;
 for(;r.scan<end;r.scan++){
  const [dx,dy]=hydroOffsets[r.scan],x=r.west+dx,y=r.north+dy,kind=terrain(s,x,y),id=cellKey(x,y);
  if(s.snowWater[id]>0&&!r.snow.includes(id))r.snow.push(id);
  if(tidalCell(s,x,y,kind))continue;
  const cap=waterCapacity(s,x,y);
  if(cap<=0)continue;
  if(r.feeds.length<96)r.feeds.push(id);
  if(Object.hasOwn(s.waterFeeds,id)||size>=HYDRO_MAX_FEEDS)continue;
  // Existing natural stocks are the result of pre-game precipitation. Credit
  // that water explicitly to this surveyed ocean. Legacy extraction stays extracted.
  const quantity=r.ocean?Math.max(0,cap-(s.waters?.[id]?.used??0)):0;
  s.waterFeeds[id]=quantity;size++;
  if(quantity){state.taken+=quantity;markWaterChanged(s);wakeVoxel(s,x,y);}
 }
}
function hydroUpland(s,r,tick){
 const sample=[];
 for(let i=0;i<18;i++){
  const x=r.west+Math.floor(hash(s.seed,tick+i,r.west,602)*HYDRO_SIDE),y=r.north+Math.floor(hash(s.seed,tick-i,r.north,603)*HYDRO_SIDE);
  if(tidalCell(s,x,y)||hydroProtected(s,x,y)||looseWaterAt(s,x,y)>=7)continue;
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
 const state=s.waterCycle;if(!state||s.time+hydroEps<state.next)return;
 state.next=s.time+HYDRO_STEP;state.tick++;
 const fresh=new Set();
 for(const role of active){
  const p=s.players?.[role];if(!p||p.hp<=0||p.offline)continue;
  const r=hydroRegion(s,state,p.x,p.y);if(r)fresh.add(r.id);
 }
 const keys=Object.keys(state.regions);
 const work=new Set([...fresh].slice(0,5));
 for(let i=0;i<Math.min(3,keys.length);i++)work.add(keys[(state.cursor+i)%keys.length]);
 state.cursor=(state.cursor+3)%Math.max(1,keys.length);
 for(const id of work){
  const r=state.regions[id];if(!r)continue;
  if(r.scan<hydroOffsets.length)hydroSurvey(s,state,r,r.scan?36:72);
  hydroMelt(s,r,c.temperature);
  const rain=Math.max(0,c.rain??0),snow=Math.max(0,c.snow??0),chance=Math.max(rain,snow)*realmOption(s,'rainfall');
  if(!r.ocean||chance<=0){state.returned+=r.cloud;r.cloud=0;continue;}
  r.wetCarry=Math.min(4,r.wetCarry+chance*1.65);
  const quota=Math.floor(r.wetCarry);
  if(!quota)continue;
  // Every cloud parcel is withdrawn from a real marine cell. Precipitation
  // spends it once; blocked drops remain vapor for another pulse.
  const vapor=Math.max(0,Math.min(12-r.cloud,quota+2));
  r.cloud+=vapor;state.taken+=vapor;
  for(let i=0;i<quota&&r.cloud;i++){
   const serial=state.tick*19+i,rainOnSnow=snow>rain||c.temperature<0&&snow>=.20;
   let done=false;
   if(!rainOnSnow&&r.feeds.length&&hash(s.seed,serial,r.west,605)<.28){
    const key=r.feeds[Math.floor(hash(s.seed,serial,r.north,606)*r.feeds.length)];
    const [x,y]=key.split(',').map(Number),cap=waterCapacity(s,x,y);
    if(Object.hasOwn(s.waterFeeds,key)&&s.waterFeeds[key]<cap){
     s.waterFeeds[key]++;markWaterChanged(s);wakeVoxel(s,x,y);done=true;
    }
   }
   if(!done){
    const target=hydroUpland(s,r,serial);
    if(target)done=rainOnSnow?hydroSnow(s,r,target.x,target.y,1):placeLooseWater(s,target.x,target.y,1);
   }
   if(done){r.cloud--;r.wetCarry--;state.precipitated++;}
  }
 }
}
