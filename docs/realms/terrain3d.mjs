import {groundHeight,cellKey,SIDE,terrain,hash,waterSurfaceLevel,roadBridgeAt,roadSurfaceHeight,roadTier,STREET_WIDTH,bridgeLaneWidth} from './world.mjs';

export const CUBE_HEIGHT=1,ROOM_HEIGHT=2,QUAD_TILT=.72,RELIEF_VERTICAL=2;
export const reliefVertical=s=>s.geology?.version===1?3.55:RELIEF_VERTICAL;
const COS=Math.SQRT1_2,SIN=Math.SQRT1_2,RISE=Math.sqrt(1-QUAD_TILT**2);
export const projectedAxes=[COS,-SIN,SIN*QUAD_TILT,COS*QUAD_TILT,-RISE];
const centers=new WeakMap(),edges=new WeakMap();
function sampleCache(bank,s){
 const signature=[s.seed,s.mapRevision??0,s.atlas?.length??0,s.tileEarth,s.riverBeds,s.footpaths,s.earth,s.sedimentBed,s.geology,s.geology?.revision,s.atlas];
 let value=bank.get(s);
 if(!value||signature.some((v,i)=>v!==value.signature[i])){
  value={signature,map:new Map()};bank.set(s,value);
 }
 if(value.map.size>24000)value.map.clear();
 return value.map;
}
// Map drawing only needs the land and fog in its buffered view. A tree
// falling in another district must not re-upload the visible terrain or water.
const stampCellFields=['nodes','roads','roadTypes','roadLinks','roadBridges','footpaths','grassFlood','tileEarth','riverBeds','voxelStrata','sedimentBed'];
const stampChunkFields=['earth','claims'];
export function regionMapStamp(cache,s,p,l,t,r,b){
 const ox=Math.floor(l)-4,oy=Math.floor(t)-4,ex=Math.ceil(r)+4,ey=Math.ceil(b)+4;
 const bounds=ox+':'+oy+':'+ex+':'+ey;
 if(cache.world===s&&cache.hero===p&&cache.rev===s.mapRevision&&cache.fog===p.fogRevision&&cache.bounds===bounds)return cache.stamp;
 const details=[s.seed,s.settlementGen,bounds];
 const section=(bank,scale)=>{
  for(const k in bank){
   const at=k.indexOf(',');if(at<1)continue;
   const x=Number(k.slice(0,at))*scale,y=Number(k.slice(at+1))*scale;
   if(x>ex||y>ey||x+scale<=ox||y+scale<=oy)continue;
   const v=bank[k];details.push(k,typeof v==='object'?JSON.stringify(v):v);
  }
  details.push(';');
 };
 for(const field of stampCellFields)section(s[field],1);
 for(const field of stampChunkFields)section(s[field],16);
 for(let cy=Math.floor(oy/SIDE);cy<=Math.floor(ey/SIDE);cy++)
  for(let cx=Math.floor(ox/SIDE);cx<=Math.floor(ex/SIDE);cx++){
   const id=cellKey(cx,cy),rows=p.vision[id];
   if(rows)details.push(id,...rows);
  }
 details.push(';');
 const geo=g=>{
  details.push(g?.version??0,g?.drift??0);
  for(const f of g?.faults??[])if(f.x+f.radius+2>=ox&&f.x-f.radius-2<=ex&&f.y+f.radius+2>=oy&&f.y-f.radius-2<=ey)
   details.push(f.x,f.y,f.pose,f.radius,f.nx,f.ny,f.polarity,f.shear);
 };
 for(const a of s.atlas??[])if(a.l<=ex&&a.r>=ox&&a.t<=ey&&a.b>=oy){details.push(a.seed,a.dx,a.dy,a.l,a.t,a.r,a.b);geo(a.geology);}
 geo(s.geology);
 // A revealed natural node may be hidden by a new building's buffer.
 for(const x of Object.values(s.buildings??{}))if(x.x>=ox&&x.x<=ex&&x.y>=oy&&x.y<=ey&&x.hp>0)
  details.push(x.id,x.x,x.y,x.radius,Number.isFinite(x.angle));
 const key=details.join('|');
 const changed=cache.key!==key||cache.world!==s||cache.hero!==p;
 Object.assign(cache,{world:s,hero:p,rev:s.mapRevision,fog:p.fogRevision,bounds,key,stamp:(cache.stamp??0)+(changed?1:0)});
 return cache.stamp;
}
export function tileElevation(s,x,y){
 const map=sampleCache(centers,s),key=cellKey(x,y);
 let h=map.get(key);
 if(h===undefined){h=groundHeight(s,x+.5,y+.5);map.set(key,h);}
 return h;
}
export function joinedCorner(s,x,y){
 const map=sampleCache(edges,s),key=cellKey(x,y);
 let h=map.get(key);
 if(h===undefined){
  const a=tileElevation(s,x-1,y-1),b=tileElevation(s,x,y-1),c=tileElevation(s,x,y),d=tileElevation(s,x-1,y);
  h=(a+b+c+d)*.25;map.set(key,h);
 }
 return h;
}
const mix=(a,b,t)=>a+(b-a)*t;
// Presentation time is independent of simulation time. A new packet
// starts at the currently displayed surface, even if the last one is in flight.
export const waterBlend=(t,start,duration)=>duration>0?Math.max(0,Math.min(1,(t-start)/duration)):1;
export const waterBlendDuration=(t,previous)=>previous===null||t<=previous?0:Math.max(.12,Math.min(.54,(t-previous)*.86));
// Use a crest clock independent of the staggered volume packets. A slight
// overlap leaves no deliberate hold at the end of each normal wave frame.
export function waterTravelDuration(time,previous,estimate,fallback=.43){
 const observed=previous!==null&&Number.isFinite(previous)&&time>previous?time-previous:fallback;
 const clock=Math.max(.095,Math.min(.74,observed));
 const cadence=estimate?mix(estimate,clock,.38):clock;
 return {cadence,duration:Math.max(.13,Math.min(.80,cadence*1.10))};
}
// Fit a concave crest through the real cell sample and its neighbors. The
// vertex can travel within its tile, so the peak doesn't just swap heights
// between stationary tile centers. Never move ground or change stored depth.
export function waterCrestOffset(crest,left,right,above,below){
 if(!(crest>.018))return [0,0];
 const axis=(a,b)=>{
  if(!Number.isFinite(a)||!Number.isFinite(b))return 0;
  const cup=a+b-2*crest;
  if(cup>=-.006)return 0;
  const limit=Math.min(1,-cup/.035);
  return Math.max(-.24,Math.min(.24,.5*(a-b)/cup))*limit;
 };
 return [axis(left,right),axis(above,below)];
}
// Preserve the last drawn fog mask, not a mutable hero reference. Water
// entering the view with land is already wet; only a known dry bed animates.
export function waterSightSnapshot(p,l,t,r,b){
 const rows=new Map();
 for(let cy=Math.floor(t/SIDE);cy<=Math.floor(b/SIDE);cy++)
  for(let cx=Math.floor(l/SIDE);cx<=Math.floor(r/SIDE);cx++){
   const id=cellKey(cx,cy),row=p.vision[id];
   if(row)rows.set(id,row.slice());
  }
 return (x,y)=>{
  if(x<l||x>r||y<t||y>b)return false;
  const a=Math.floor(x/SIDE),c=Math.floor(y/SIDE);
  return !!(rows.get(cellKey(a,c))?.[y-c*SIDE]&(1<<(x-a*SIDE)));
 };
}
export const waterMix=mix;
export function reliefHeight(s,x,y){
 const a=Math.floor(x),b=Math.floor(y),u=x-a,v=y-b;
 const h=tileElevation(s,a,b),dx=u-.5,dy=v-.5;
 const vertical=reliefVertical(s);
 if(Math.abs(dx)+Math.abs(dy)<1e-12)return h*vertical;
 if(Math.abs(dx)>=Math.abs(dy)){
  const q=a+(dx>0?1:0),t=.5+dy/(2*Math.abs(dx));
  return vertical*mix(h,mix(joinedCorner(s,q,b),joinedCorner(s,q,b+1),t),2*Math.abs(dx));
 }
 const q=b+(dy>0?1:0),t=.5+dx/(2*Math.abs(dy));
 return vertical*mix(h,mix(joinedCorner(s,a,q),joinedCorner(s,a+1,q),t),2*Math.abs(dy));
}
export function reliefDiamond(s,x,y,joined=true){
 const h=tileElevation(s,x,y),vertical=reliefVertical(s),corner=(a,b)=>[a,b,(joined?joinedCorner(s,a,b):h)*vertical];
 return [corner(x,y),corner(x+1,y),corner(x+1,y+1),corner(x,y+1),[x+.5,y+.5,h*vertical]];
}
export const VIEW_NEAR=.07,VIEW_FAR=78;
const keypad=['Numpad1','Numpad2','Numpad4','Numpad5','Numpad7','Numpad8'];
export function hiddenPerspectiveKeys(reveal){
 let right=false,step=0,held=null;
 const resetSequence=()=>{step=0;held=null;};
 return {
  reset(){right=false;resetSequence();},
  key(e,down){
   if(e.code==='ControlRight'){
    if(!down||!right)resetSequence();
    right=down;return false;
   }
   if(!right)return false;
   if(!/^Numpad/.test(e.code)){if(down)resetSequence();return false;}
   if(e.repeat)return true;
   if(down){
    if(held||e.code!==keypad[step]){resetSequence();return true;}
    held=e.code;return true;
   }
   if(held!==e.code){resetSequence();return true;}
   held=null;
   if(++step===keypad.length){resetSequence();reveal();}
   return true;
  }
 };
}
export function perspectiveAxes(right,down,yaw){
 const c=Math.cos(yaw),s=Math.sin(yaw),n=Math.max(1,Math.hypot(right,down));
 const snap=v=>Math.round(v*8192)/8192;
 return [snap((-down*c-right*s)/n),snap((-down*s+right*c)/n)];
}
export function perspectiveBasis(cam){
 const {yaw,pitch,fov}=cam.fp;
 return {c:Math.cos(yaw),s:Math.sin(yaw),cp:Math.cos(pitch),sp:Math.sin(pitch),lens:1/Math.tan(fov/2)};
}
export function perspectiveSpace(cam,x,y,z,b=perspectiveBasis(cam)){
 const a=x-cam.x,c=y-cam.y,h=z-(cam.h3??0),forward=a*b.c+c*b.s;
 return {x:-a*b.s+c*b.c,y:h*b.cp-forward*b.sp,z:forward*b.cp+h*b.sp};
}
export function perspectiveRay(cam,px,py){
 const {c,s,cp,sp,lens}=perspectiveBasis(cam);
 const h=(1-2*py/cam.h)/lens,u=(2*px/cam.w-1)*cam.w/cam.h/lens;
 const forward=cp-sp*h,v=sp+cp*h;
 return [c*forward-s*u,s*forward+c*u,v];
}
export function perspectiveGround(s,cam,px,py,plane=null){
 const [dx,dy,dz]=perspectiveRay(cam,px,py);
 const reach=21,cut=(t)=>{
  const x=cam.x+dx*t,y=cam.y+dy*t;
  const h=plane??reliefTravelHeight(s,x,y);
  return cam.h3+dz*t-h;
 };
 let last=.075;
 for(let d=.22;d<=reach;d+=.18){
  if(cut(d)>0){last=d;continue;}
  let lo=last,hi=d;
  for(let i=0;i<8;i++){const m=(lo+hi)/2;if(cut(m)>0)lo=m;else hi=m;}
  return {x:cam.x+dx*hi,y:cam.y+dy*hi,hit:true,forward:hi};
 }
 return {x:cam.x+dx*reach,y:cam.y+dy*reach,hit:false,forward:reach};
}
export function reliefProject(cam,x,y,height){
 if(cam.fp){
  const b=perspectiveBasis(cam),q=perspectiveSpace(cam,x,y,height,b);
  if(q.z<VIEW_NEAR||q.z>VIEW_FAR)return {x:1e6,y:1e6,depth:-q.z,forward:q.z,behind:true};
  const f=cam.h*.5*b.lens/q.z;
  return {x:cam.w*.5+q.x*f,y:cam.h*.5-q.y*f,forward:q.z,depth:-q.z,pixelScale:f};
 }
 const a=x-cam.x,b=y-cam.y,h=height-(cam.h3??0),z=cam.scale;
 return {x:cam.w*.5+(a*COS-b*SIN)*z,y:cam.h*.5+((a*SIN+b*COS)*QUAD_TILT-h*RISE)*z,depth:(a*SIN+b*COS)*RISE+h*QUAD_TILT};
}
// Inverse of the fixed 45-degree yaw, reduced to the integer vectors
// already accepted by the local prediction and multiplayer motion protocol.
export function keyboardWorldAxes(x,y,relief){
 if(!relief)return [x,y];
 return [Math.sign(x+y),Math.sign(y-x)];
}
export function screenShift3d(cam,x,y){
 const u=x/cam.scale,v=y/(cam.scale*QUAD_TILT);
 return {x:u*COS+v*SIN,y:-u*SIN+v*COS};
}
// Use the hero's plane, not a ray into distant hills. The orthographic
// projection of the heading then points to the cursor at any zoom.
export function pointerWorldAim(cam,hero,height,px,py,relief){
 const origin=relief?reliefProject(cam,hero.x,hero.y,height):{
  x:cam.w*.5+(hero.x-cam.x)*cam.scale,y:cam.h*.5+(hero.y-cam.y)*cam.scale
 };
 const dx=px-origin.x,dy=py-origin.y;
 if(Math.hypot(dx,dy)<Math.min(8,Math.max(2,cam.scale*.16)))return null;
 const delta=relief?screenShift3d(cam,dx,dy):{x:dx,y:dy};
 const l=Math.hypot(delta.x,delta.y);
 return [delta.x/l,delta.y/l];
}
export const BRIDGE_TOP_BIAS=.059;
// A common render adapter for flat road surfaces, Classic overhead and
// orthographic picking; both half-spans use the same widths and elevations.
export function bridgeRenderCell(s,x,y,see=null){
 const b=roadBridgeAt(s,x,y);
 if(!b)return null;
 const tier=roadTier(s,x,y),w=b.width,vertical=reliefVertical(s);
 const edges=b.edges.filter(e=>!see||see(x+e.dx,y+e.dy)).map(e=>{
  const peer=roadTier(s,x+e.dx,y+e.dy),width=e.deck?Math.min(w,bridgeLaneWidth(peer)):Math.min(STREET_WIDTH[tier]??.53,STREET_WIDTH[peer]??.53);
  return {x:e.x,y:e.y,height:e.height*vertical,width};
 });
 return {x:b.x,y:b.y,height:b.height*vertical,kind:b.kind,deck:b.deck,width:w,edges};
}
// Only a top surface, shared with pointer picking. The level crossing and
// bank transitions still come from the same travel geometry as before.
export function bridgeSurfaceFaces({x,y,height,width,edges}){
 const center=[x,y,height+BRIDGE_TOP_BIAS],faces=[];
 if(edges.length!==2||Math.abs((edges[0].x-x)*(edges[1].y-y)-(edges[0].y-y)*(edges[1].x-x))>1e-8){
  const r=Math.min(width,...edges.map(e=>e.width))*.5;
  const rim=Array.from({length:12},(_,i)=>[x+r*Math.cos(i*Math.PI/6),y+r*Math.sin(i*Math.PI/6),center[2]]);
  for(let i=0;i<rim.length;i++)faces.push([center,rim[i],rim[(i+1)%rim.length]]);
 }
 for(const edge of edges){
  const dx=edge.x-x,dy=edge.y-y,r=edge.width*.5/Math.hypot(dx,dy);
  if(!Number.isFinite(r))continue;
  const a=[x-dy*r,y+dx*r,center[2]],b=[x+dy*r,y-dx*r,center[2]],
   c=[edge.x+dy*r,edge.y-dx*r,edge.height+BRIDGE_TOP_BIAS],d=[edge.x-dy*r,edge.y+dx*r,c[2]];
  faces.push([a,b,c],[a,c,d]);
 }
 return faces;
}
export function reliefTravelHeight(s,x,y){
 const h=roadSurfaceHeight(s,x,y);
 return h===null||h===undefined?reliefHeight(s,x,y):h*reliefVertical(s)+BRIDGE_TOP_BIAS;
}
export function reliefCenter(s,cam,eye){
 return reliefTravelHeight(s,cam.x,cam.y)+(eye?.inside?(eye.houseHeight??0)*ROOM_HEIGHT:0);
}
export function reliefUnproject(s,cam,screenX,screenY,height=null){
 if(cam.fp)return perspectiveGround(s,cam,screenX,screenY,height);
 const u=(screenX-cam.w*.5)/cam.scale, v=(screenY-cam.h*.5)/cam.scale;
 const at=q=>{
  const rise=q-(cam.h3??0),a=(v+rise*RISE)/QUAD_TILT;
  return {x:cam.x+u*COS+a*SIN,y:cam.y-u*SIN+a*COS};
 };
 if(height!==null)return at(height);
 // Intersect the projected triangles front-to-back along the orthographic
 // ray. Fixed-height sampling could jump over thin exposed banks.
 const tall=reliefVertical(s)>RELIEF_VERTICAL;
 const top=(cam.h3??0)+(tall?58:26),bottom=(cam.h3??0)-(tall?45:26);
 const start=at(top),end=at(bottom),dx=start.x-end.x,dy=start.y-end.y;
 let x=Math.floor(start.x),y=Math.floor(start.y);
 let tx=(start.x-x)/dx,ty=(start.y-y)/dy;
 const stepX=1/dx,stepY=1/dy,depth=top-bottom;
 for(let t=0;t<=1;){
  const next=Math.min(tx,ty,1),pts=reliefDiamond(s,x,y),flat=pts.map(v=>reliefProject(cam,...v));
  let hit=Infinity;
  const triangle=(p,q,k,a,b,c)=>{
   const ux=b.x-a.x,uy=b.y-a.y,vx=c.x-a.x,vy=c.y-a.y,px=screenX-a.x,py=screenY-a.y;
   const det=ux*vy-uy*vx;
   if(Math.abs(det)<1e-8)return;
   const m=(px*vy-py*vx)/det,n=(ux*py-uy*px)/det;
   if(m< -1e-8||n< -1e-8||m+n>1+1e-8)return;
   const z=p[2]+(q[2]-p[2])*m+(k[2]-p[2])*n,d=(top-z)/depth;
   if(d>=t-1e-8&&d<=next+1e-8)hit=Math.min(hit,d);
  };
  for(let i=0;i<4;i++)triangle(pts[i],pts[(i+1)%4],pts[4],flat[i],flat[(i+1)%4],flat[4]);
  const deck=bridgeRenderCell(s,x,y);
  if(deck)for(const points of bridgeSurfaceFaces(deck))triangle(...points,...points.map(v=>reliefProject(cam,...v)));
  if(Number.isFinite(hit))return at(top-hit*depth);
  if(next===1)break;
  if(tx<=next+1e-10){x--;tx+=stepX;}
  if(ty<=next+1e-10){y--;ty+=stepY;}
  t=next;
 }
 return at(cam.h3??0);
}
export function emitReliefTile(mesh,s,x,y,color,joined=true){
 const p=reliefDiamond(s,x,y,joined);
 for(let i=0;i<4;i++)mesh.tri(p[i],p[(i+1)%4],p[4],color);
 return p;
}
const waterCornerTiles=[[-1,-1],[0,-1],[-1,0],[0,0]];
export function joinedWaterCorner(s,x,y,surface){
 let low=Infinity,total=0,count=0;
 for(const [dx,dy] of waterCornerTiles){
  const head=surface(x+dx,y+dy);if(head===null)continue;
  total+=head;low=Math.min(low,head);count++;
 }
 // An isolated water voxel tapers to a point rather than ending in a
 // vertical wall. Connected tiles evaluate the identical shared vertex.
 if(count<=1)return (Math.min(joinedCorner(s,x,y),low)-.105)*reliefVertical(s);
 return (Math.min(total/count,low+.20)-(4-count)*.026)*reliefVertical(s);
}
// Color describes the whole stack. A partial first block uses the same
// light blue as a full first block; its fill controls transparency alone.
const waterShades=Array.from({length:64},(_,i)=>{
 const f=i/63,stops=[[120,201,236],[67,154,209],[31,93,153],[13,43,88]];
 const blend=Math.min(2.999,f*3),k=Math.floor(blend);
 return ['#',...stops[k].map((v,c)=>Math.round(mix(v,stops[k+1][c],blend-k)).toString(16).padStart(2,'0'))].join('');
});
export function waterColor(depth){
 const stack=Math.max(0,depth-1),index=Math.round(63*Math.log1p(stack*.8)/Math.log(8.2));
 return waterShades[Math.min(63,index)];
}
export function waterOpacity(depth){return Math.max(0,Math.min(1,depth));}
// Optical attenuation is based on the entire filled water column in
// terrain units, not each rendered triangle or the voxel packet count.
export const SMOOTH_WATER_SHALLOW=Object.freeze([83,166,186]);
export const SMOOTH_WATER_DEEP=Object.freeze([9,30,62]);
export const SMOOTH_WATER_ABSORB=.46,SMOOTH_WATER_OPACITY=.86,SMOOTH_WATER_EXTINCTION=1.92;
export function smoothWaterRGB(depth){
 const transmission=Math.exp(-SMOOTH_WATER_ABSORB*Math.max(0,depth-.06));
 return SMOOTH_WATER_DEEP.map((v,i)=>mix(v,SMOOTH_WATER_SHALLOW[i],transmission));
}
export function smoothWaterOpacity(depth){return SMOOTH_WATER_OPACITY*(1-Math.exp(-SMOOTH_WATER_EXTINCTION*Math.max(0,depth)));}
export function smoothWaterColor(depth){return 'rgb('+smoothWaterRGB(depth).map(Math.round).join(',')+')';}

export function waterRenderHead(s,x,y,bed=tileElevation(s,x,y),kind=terrain(s,x,y)){
 const base=waterSurfaceLevel(s,x,y,bed,kind);
 // Motion is not a water source: only authoritative wet cells can render it.
 if(base===null)return null;
 const motion=s.waterMotion?.[cellKey(x,y)],crest=motion?.crest??0;
 if(!Number.isFinite(crest))return base;
 // Represent the transferred volume directly; the dry bed cannot draw
 // a wave, and a smaller volume cannot push the surface below its bed.
 return Math.max(bed+Math.min(base-bed,.002),base+Math.min(crest,.43));
}
export function waterDiamond(s,x,y,surface=null,corner=null){
 surface??=(u,v)=>waterRenderHead(s,u,v);
 const head=surface(x,y);if(head===null)return null;
 corner??=(u,v)=>joinedWaterCorner(s,u,v,surface);
 // Same four corner vertices and raised center as the solid diamond.
 // The tiny crown is visual only; physics always uses the raw water head.
 const mid=(head+.012+hash(s.seed,x,y,519)*.013)*reliefVertical(s);
 return [[x,y,corner(x,y)],[x+1,y,corner(x+1,y)],[x+1,y+1,corner(x+1,y+1)],[x,y+1,corner(x,y+1)],[x+.5,y+.5,mid]];
}
// Three subtle, advecting surface streaks per wet river tile. The signed
// velocity comes from real transferred water, not the camera or wind.
export function waterCurrentBands(s,x,y,time,motion=s.waterMotion?.[cellKey(x,y)]){
 const flow=Math.min(1,motion?.flow??0),dx=motion?.x??0,dy=motion?.y??0,n=Math.hypot(dx,dy);
 if(flow<.06||n<.01)return [];
 const u=dx/n,v=dy/n,lines=[];
 for(let i=0;i<3;i++){
  const h=hash(s.seed,x,y,550+i),shift=h+time*(s.waterFlowPace===2?2:1)*(.27+flow*.95),pos=shift-Math.floor(shift);
  const edge=(pos-.5)*.79,fade=Math.min(1,pos*7,(1-pos)*7);
  const lo=(i-1)*.19+(h-.5)*.063,span=.12+.10*h;
  lines.push({u,v,start:edge-span/2,end:edge+span/2,lo,hi:lo+.023,strength:Math.min(1,fade*(.28+flow*.64)),current:true});
 }
 return lines;
}
export function waterFoamBands(s,x,y,motion=s.waterMotion?.[cellKey(x,y)]){
 const strength=Math.min(1,Math.max(0,motion?.foam??0));
 if(!(strength>=.07))return [];
 let u=Number.isFinite(motion.x)?motion.x:0,v=Number.isFinite(motion.y)?motion.y:0;
 const speed=Math.hypot(u,v),variant=hash(s.seed,x,y,522);
 if(speed>.001){u/=speed;v/=speed;}else{u=Math.cos(variant*6.283);v=Math.sin(variant*6.283);}
 // Thin, broken white ribbons lie across the advancing front. Ocean whitecaps
 // use the same momentum-driven surface state as rapids and shore run-up.
 const shift=.12+.14*variant,band=.032+.045*strength;
 const lines=[];
 for(let i=0;i<7;i++){
  const n=hash(s.seed,x,y,525+i),pos=-.39+i*.113,l=.038+n*.05;
  const edge=shift-.32*pos*pos+(n-.5)*.085;
  if(strength>.07+i*.013)lines.push({u,v,start:edge-band,end:edge,lo:pos,hi:pos+l,strength:strength*(.67+n*.33)});
  if(strength>.34&&i%2===0)lines.push({u,v,start:edge-.25-n*.12,end:edge-.20-n*.12,lo:pos-.04,hi:pos+l*.87,strength:strength*.47});
 }
 return lines;
}
function clipWaterPoly(points,distance){
 const result=[];
 for(let i=0;i<points.length;i++){
  const a=points[i],b=points[(i+1)%points.length],da=distance(a),db=distance(b);
  if(da>=0)result.push(a);
  if((da>=0)!==(db>=0))result.push(a.map((v,n)=>mix(v,b[n],da/(da-db))));
 }
 return result;
}
// Four water diamonds across a single terrain tile. The fine lattice
// samples the existing water and terrain planes; it has no stored volume.
export const WATER_VOXELS_PER_TILE=4;
export const WATER_VOXEL_LIGHT=Object.freeze([1.035,1.09,.99,.925]);
const waterDetailFaces=Array.from({length:4},()=>[]);
for(let y=0;y<WATER_VOXELS_PER_TILE;y++)for(let x=0;x<WATER_VOXELS_PER_TILE;x++){
 const n=WATER_VOXELS_PER_TILE;
 const points=[[x,y],[x+1,y],[x+1,y+1],[x,y+1],[x+.5,y+.5]].map(([u,v])=>[u/n,v/n]);
 for(let i=0;i<4;i++){
  const tri=[points[i],points[(i+1)%4],points[4]];
  const u=(tri[0][0]+tri[1][0]+tri[2][0])/3-.5,v=(tri[0][1]+tri[1][1]+tri[2][1])/3-.5;
  const face=Math.abs(u)>Math.abs(v)?(u>0?1:3):(v>0?2:0);
  const weights=tri.map(([u,v])=>{
   if(face===0)return [1-u-v,u-v,2*v];
   if(face===1)return [u-v,u+v-1,2*(1-u)];
   if(face===2)return [u+v-1,v-u,2*(1-v)];
   return [v-u,1-u-v,2*u];
  });
  waterDetailFaces[face].push({tri,weights,light:WATER_VOXEL_LIGHT[i]});
 }
}
function emitFineWater(mesh,x,y,face,water,ground,i,tint,opacity,vertical,feather,detail){
 const rgb=[1,3,5].map(k=>parseInt(tint.slice(k,k+2),16));
 let count=0;
 for(const {tri,weights,light} of waterDetailFaces[i]){
  const points=tri.map((_,j)=>{
   let z=0,bed=0,u=0,v=0;
   for(let k=0;k<3;k++){
    const weight=weights[j][k],p=water[face[k]];
    u+=p[0]*weight;v+=p[1]*weight;z+=p[2]*weight;
    bed+=ground[face[k]][2]*weight;
   }
   return [u,v,z+.012,(z-bed)/vertical];
  });
  if(points.every(p=>p[3]<=0))continue;
  const wet=points.every(p=>p[3]>0)?points:clipWaterPoly(points,p=>p[3]);
  if(wet.length<3)continue;
  const shade='#'+rgb.map(v=>Math.min(255,Math.round(v*mix(1,light,detail))).toString(16).padStart(2,'0')).join('');
  for(let j=1;j+1<wet.length;j++){
   const a=wet[0],b=wet[j],c=wet[j+1],coverage=feather?Math.min(1,(a[3]+b[3]+c[3])*vertical/.13):1;
   mesh.tri(a.slice(0,3),b.slice(0,3),c.slice(0,3),shade,opacity*coverage);count++;
  }
 }
 return count;
}
const foamShades=['#98c8c5','#afd6d0','#c1e0d8','#d5ebe2','#e3f3eb','#eef8f1'];
export function reliefWater(mesh,s,x,y,kind=undefined,surface=null,corner=null,foam=true){
 if(!surface&&kind!==undefined)surface=(u,v)=>waterRenderHead(s,u,v,undefined,u===x&&v===y?kind:undefined);
 const water=waterDiamond(s,x,y,surface,corner);if(water===null)return 0;
 const ground=reliefDiamond(s,x,y),bands=foam?waterFoamBands(s,x,y):[];
 const bed=tileElevation(s,x,y),storedDepth=(waterSurfaceLevel(s,x,y,bed,kind)??bed)-bed;
 return waterFacets(mesh,x,y,water,ground,storedDepth,bands,reliefVertical(s));
}
export function waterFacets(mesh,x,y,water,ground,storedDepth,bands=[],vertical=RELIEF_VERTICAL,feather=false,detail=0,smooth=false){
 // Color follows the fluid column, not the height of its crest.
 const tint=smooth?smoothWaterColor(storedDepth):waterColor(storedDepth),opacity=smooth?smoothWaterOpacity(storedDepth):waterOpacity(storedDepth);
 let count=0;
 // Both surfaces are linear on the very same triangles. Clip their
 // difference to zero so banks show through and no flat blue quad is drawn.
 for(let i=0;i<4;i++){
  const face=[i,(i+1)%4,4],wet=[];
  const drape=(a,b,t,depth)=>[mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t)+.012,depth];
  for(let j=0;j<3;j++){
   const a=face[j],b=face[(j+1)%3],da=water[a][2]-ground[a][2],db=water[b][2]-ground[b][2];
   if(da>0)wet.push(drape(water[a],water[a],0,da/vertical));
   if((da>0)!==(db>0))wet.push(drape(water[a],water[b],da/(da-db),0));
  }
  if(smooth&&mesh.waterTri){
   for(let j=1;j+1<wet.length;j++){mesh.waterTri(wet[0],wet[j],wet[j+1]);count++;}
  }else if(detail>0&&wet.length>=3)count+=emitFineWater(mesh,x,y,face,water,ground,i,tint,opacity,vertical,feather,detail);
  else for(let j=1;j+1<wet.length;j++){
   mesh.tri(wet[0].slice(0,3),wet[j].slice(0,3),wet[j+1].slice(0,3),tint,opacity);count++;
  }
  if(wet.length<3)continue;
  for(const {u,v,start,end,lo,hi,strength,current} of bands){
   const across=p=>(p[0]-x-.5)*u+(p[1]-y-.5)*v;
   const along=p=>-(p[0]-x-.5)*v+(p[1]-y-.5)*u;
   let foam=clipWaterPoly(wet,p=>across(p)-start);
   foam=clipWaterPoly(foam,p=>end-across(p));
   foam=clipWaterPoly(foam,p=>along(p)-lo);
   foam=clipWaterPoly(foam,p=>hi-along(p));
   const tint=current?'#b7e3ed':foamShades[Math.min(5,Math.round(strength*5))];
   const raise=p=>[p[0],p[1],p[2]+.016];
   for(let j=1;j+1<foam.length;j++){mesh.tri(raise(foam[0]),raise(foam[j]),raise(foam[j+1]),tint,opacity*(current?strength*.65:.75));count++;}
  }
 }
 return count;
}

// A connected region is one indexed topology. Shared corner IDs keep shoulders
// welded together, while each tile center remains independently diggable.
export function stitchedRelief(s,cells){
 const ids=new Map(),vertices=[],faces=[];
 const vertex=(key,pos)=>{
  let i=ids.get(key);
  if(i===undefined){i=vertices.length;ids.set(key,i);vertices.push(pos);}
  return i;
 };
 for(const {x,y,color} of cells){
  const q=reliefDiamond(s,x,y);
  const i=q.map((p,j)=>vertex((j===4?'mid:':'corner:')+cellKey(p[0],p[1]),p));
  for(let j=0;j<4;j++)faces.push({a:i[j],b:i[(j+1)%4],c:i[4],color});
 }
 return {vertices,faces};
}
// Presentation only. A charted 16×16 simulation chunk is subdivided into
// 4×4 mesh jobs; neighboring jobs still sample the same canonical heights.
export const RELIEF_BATCH=4;
export const reliefBudget=(low,software)=>low||software?{cells:32,near:4.5,ms:2}:{cells:64,near:6,ms:3};
const batchKey=(x,y)=>cellKey(Math.floor(x/RELIEF_BATCH),Math.floor(y/RELIEF_BATCH));

// Build an edit index once per map revision, rather than searching every
// world dictionary separately for every queued tile. Halos cover corners,
// normals, links, and resource placement checks across patch boundaries.
export function reliefEditIndex(s,area){
 const index=new Map();
 const overlaps=(x,y,rx,ry)=>!area||rx>=area.x-area.r&&x<=area.x+area.r&&ry>=area.y-area.r&&y<=area.y+area.r;
 const push=(x,y,text,pad=2,rx=x+1,ry=y+1)=>{
  if(!overlaps(x-pad,y-pad,rx+pad,ry+pad))return;
  for(let j=Math.floor((y-pad)/RELIEF_BATCH);j<=Math.floor((ry+pad)/RELIEF_BATCH);j++)
   for(let i=Math.floor((x-pad)/RELIEF_BATCH);i<=Math.floor((rx+pad)/RELIEF_BATCH);i++){
    const k=cellKey(i,j);index.set(k,(index.get(k)??'')+text);
   }
 };
 const point=id=>id.split(',').map(Number);
 for(const field of stampCellFields)for(const [id,value] of Object.entries(s[field]??{})){
  const [x,y]=point(id);if(!Number.isFinite(x)||!Number.isFinite(y))continue;
  const pad=field==='roadLines'?3:2;
  if(overlaps(x-pad,y-pad,x+1+pad,y+1+pad))push(x,y,field+id+JSON.stringify(value)+';',pad);
 }
 for(const [id,value] of Object.entries(s.earth??{})){
  const [x,y]=point(id);if(!Number.isFinite(x)||!Number.isFinite(y))continue;
  push(x*SIDE,y*SIDE,'earth'+id+value+';',2,(x+1)*SIDE,(y+1)*SIDE);
 }
 for(const b of Object.values(s.buildings??{}))if(b.hp>0&&!b.buried){
  const pad=(b.radius??1)+5;
  push(b.x,b.y,'building'+JSON.stringify([b.id,b.x,b.y,b.type,b.radius,b.angle,b.facing])+';',pad);
 }
 return index;
}

export function createReliefSchedule(){
 let active=new Map(),pending=[],wantedKey=null,world=null,hero=null,queuePlace=null,editIndex,indexArea,rev;
 const cache=new Map();
 return (s,p,region,key,focus,settings,callbacks)=>{
  const start=callbacks.now??(()=>performance.now());
  let changed=false,fresh=[];
  if(world!==s||hero!==p){
   active=new Map();pending=[];cache.clear();
   wantedKey=queuePlace=null;rev=undefined;editIndex=indexArea=null;world=s;hero=p;changed=true;
  }
  if(wantedKey!==key){
   wantedKey=key;queuePlace=null;
   const {x,y,r}=region;
   if(!editIndex||rev!==s.mapRevision||
      Math.max(Math.abs(x-indexArea.x),Math.abs(y-indexArea.y))+r+SIDE+4>indexArea.r){
    indexArea={x,y,r:r+SIDE*3};
    editIndex=reliefEditIndex(s,indexArea);rev=s.mapRevision;
   }
   const list=callbacks.plan(editIndex);
   const wanted=new Set(list.map(q=>q.id));
   for(const id of active.keys())if(!wanted.has(id)){active.delete(id);changed=true;}
   pending=[];
   for(const q of list){
    const old=cache.get(q.id);
    // No former charted face or former fog-culled plant can be displayed
    // after its visibility mask changes. A pure material edit may retain
    // the last render until the replacement is ready.
    const subset=(a,b)=>(a&b)===a;
    const usable=old&&subset(old.ground,q.ground)&&subset(old.land,q.land)&&subset(old.wet,q.wet);
    if(usable&&active.get(q.id)!==old){active.set(q.id,old);changed=true;}
    if(!usable&&active.delete(q.id))changed=true;
    if(old?.stamp!==q.stamp)pending.push(q);
   }
   const margin=2*SIDE,reach=r+margin;
   const discard=[];
   for(const [id,q] of cache)if(!wanted.has(id)){
    if(q.x+RELIEF_BATCH<x-reach||q.x>x+reach||q.y+RELIEF_BATCH<y-reach||q.y>y+reach)cache.delete(id);
    else discard.push(id);
   }
   const maxCached=Math.max(112*SIDE*SIDE/(RELIEF_BATCH*RELIEF_BATCH),wanted.size);
   const arriving=list.filter(q=>!cache.has(q.id)).length;
   for(const id of discard)if(cache.size+arriving>maxCached)cache.delete(id);
  }
  const {x,y,fp}=focus;
  const near=settings.near;
  const interval=(a,b)=>Math.max(0,b-a,a-b-RELIEF_BATCH);
  const distance=q=>interval(x,q.x)**2+interval(y,q.y)**2;
  const orderKey=cellKey(Math.floor(x/2),Math.floor(y/2))+'/'+(fp?Math.round(fp.yaw*4):'ortho')+'/'+near;
  if(queuePlace!==orderKey&&pending.length){
   queuePlace=orderKey;
   const dx=Math.cos(fp?.yaw??0),dy=Math.sin(fp?.yaw??0);
   const rank=q=>{
    const d=distance(q);
    if(d<=near*near||!fp)return d;
    const front=(q.x+2-x)*dx+(q.y+2-y)*dy;
    return near*near+(d-near*near)*(front>=0?1:3);
   };
   pending=pending.map(q=>[q,rank(q)]).sort((a,b)=>a[1]-b[1]).map(v=>v[0]);
  }
  let local=0,far=0;
  const build=q=>{
   const built={...q,...callbacks.build(q,cache.get(q.id))};
   cache.delete(q.id);cache.set(q.id,built);active.set(q.id,built);
   fresh.push(built);changed=true;
  };
  // Recheck the exact position every frame; even between sort steps a
  // new nearby job jumps ahead of all distant work. The distant budget
  // starts afterward and includes generation, not mere queue dispatch.
  if(pending.length){
   pending=pending.filter(q=>{
    if(distance(q)>near*near)return true;
    build(q);local+=q.count;return false;
   });
   const time=start();
   let done=0;
   for(const q of pending){
    if(far+q.count>settings.cells||far>0&&start()-time>=settings.ms)break;
    build(q);far+=q.count;done++;
   }
   if(done)pending.splice(0,done);
  }
  return {active,changed,fresh,local,far,pending:pending.length,loaded:(x,y)=>active.get(batchKey(x,y))?.covers(x,y)??false};
 };
}
