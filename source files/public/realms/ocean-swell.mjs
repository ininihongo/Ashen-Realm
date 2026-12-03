// A small wave spectrum is the shared open-ocean boundary condition.
// It is evaluated on demand in world coordinates. Camera movement or
// chart cells becoming active cannot start, stop or re-phase this sea.
const swellModes=Object.freeze([
 [ .67,.28,1.32,.56,1.00],
 [-.49,.91,1.78,.29,2.31],
 [ .93,.81,2.26,.15,3.14]
]);
export function oceanWaveEnvelope(wind=0){
 return .105+.075*Math.max(0,Math.min(1,Number.isFinite(wind)?wind:0));
}
function swellBasis(seed,x,y,time){
 const offset=(seed>>>0)%811*.013;
 let phase=0,light=0;
 for(const [kx,ky,speed,weight,start] of swellModes){
  const angle=kx*x+ky*y-speed*time+offset*start;
  phase+=Math.sin(angle)*weight;
  light+=Math.cos(angle)*weight;
 }
 return {phase,light};
}
export function oceanWaveAt(seed,x,y,time,depth,wind=0){
 if(!(depth>0))return {height:0,light:0,foam:0};
 const {phase,light}=swellBasis(seed,x,y,time);
 const scale=Math.min(1,depth/.39),shore=Math.max(0,Math.min(1,(.48-depth)/.30));
 return {height:phase*oceanWaveEnvelope(wind)*scale,light,
  foam:Math.max(0,(phase-.61)*2.5)*shore*scale};
}
const glFloat=n=>Number.isInteger(n)?n.toFixed(1):String(n);
export const OCEAN_SWELL_GLSL=`
vec2 oceanWave(vec2 p,float time,float phase){
 vec2 w=vec2(0.);
 ${swellModes.map(([x,y,speed,weight,start])=>{
  const arg=`dot(p,vec2(${glFloat(x)},${glFloat(y)}))-${glFloat(speed)}*time+${glFloat(start)}*phase`;
  return `{ float a=${arg};w+=${glFloat(weight)}*vec2(sin(a),cos(a)); }`;
 }).join('\n ')}
 return w;
}`;
export const oceanWaveSeed=seed=>(seed>>>0)%811*.013;

// Presentation clock: blend small corrections toward the shared host
// time while still advancing on frames between packets.
export function makeOceanClock(){
 let at=null,seconds=0;
 return (time,hostTime)=>{
  if(at===null||time<at||Math.abs(hostTime-seconds)>3){at=time;seconds=hostTime;return seconds;}
  const dt=Math.max(0,Math.min(.5,time-at));at=time;
  seconds+=dt+Math.max(-dt*.25,Math.min(dt*.25,(hostTime-seconds)*.16));
  return seconds;
 };
}

// Canvas uses screen-projected phase lines from the same spectrum as
// WebGL, clipped by a cached world-shaped sea mask. Max 40 strokes total.
export function paintOceanBands(ctx,mask,project,seed,time,wind,cx,cy,r,pixelScale,unitScale=1){
 if(!mask||typeof ctx.clip!=='function'||!Number.isFinite(time))return;
 ctx.save();ctx.clip(mask);
 const phase=oceanWaveSeed(seed),strength=oceanWaveEnvelope(wind);
 for(const [kx,ky,speed,weight,start] of swellModes.slice(0,2)){
  const len=Math.hypot(kx,ky),ix=kx/len,iy=ky/len;
  const center=kx*cx+ky*cy-speed*time+phase*start;
  const period=Math.PI*2,extent=r*len*1.45;
  const low=Math.floor((center-extent)/period),high=Math.ceil((center+extent)/period);
  const skip=Math.max(1,Math.ceil((high-low)/18));
  ctx.lineWidth=Math.max(.8,Math.min(4,pixelScale*.17*skip))/unitScale;
  ctx.strokeStyle='rgba(140,223,236,'+Math.min(.18,strength*(.32+weight*.73)) +')';
  ctx.beginPath();
  for(let n=Math.ceil(low/skip)*skip;n<=high;n+=skip){
   const d=(n*period-center)/len,x=cx+ix*d,y=cy+iy*d;
   const a=project(x-iy*r*2,y+ix*r*2),b=project(x+iy*r*2,y-ix*r*2);
   ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);
  }
  ctx.stroke();
 }
 ctx.restore();
}
