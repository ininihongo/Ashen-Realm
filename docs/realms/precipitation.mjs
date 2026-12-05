import {hash,terrain,tideLevel} from './world.mjs';
import {perspectiveBasis,perspectiveSpace,projectedAxes,QUAD_TILT,reliefVertical,tileElevation,VIEW_NEAR} from './terrain3d.mjs';

const tau=2*Math.PI,saturate=n=>Math.max(0,Math.min(1,n));
const settings={
 rain:{salt:241,limit:125,rate:.83,height:9,speed:21,variation:13,drift:1.55},
 snow:{salt:171,limit:140,rate:.90,height:8,speed:2.7,variation:2.6,drift:4.9},
 hail:{salt:513,limit:55,rate:.41,height:8,speed:23,variation:10,drift:1.65},
 gust:{salt:763,limit:36,rate:.42,height:1.8,speed:0,variation:0,drift:4.2},
};
function particleGrid(cam,relief){
 // Select a bounded lattice using the view's size, never its position or
 // the hero/chunk. Retained cells keep the same seed across density levels.
 let spanX,spanY,ideal,offsetY=0;
 if(cam.fp){spanX=26;spanY=26;ideal=2;}
 else{
  const u=cam.w/(cam.scale*2),v=cam.h/(cam.scale*2);
  // The off-screen spawn band should not thin out precipitation when
  // zoomed close, especially on narrow mobile screens.
  ideal=Math.sqrt(4*u*v/((relief?QUAD_TILT:1)*176));
  if(relief){spanX=spanY=(u+v/QUAD_TILT)*Math.SQRT1_2+18;}
  else{spanX=u+8;spanY=v+14;offsetY=5;}
 }
 const step=Math.max(1,2**Math.ceil(Math.log2(ideal)));
 return {step,l:Math.floor((cam.x-spanX)/step),r:Math.ceil((cam.x+spanX)/step),
  t:Math.floor((cam.y+offsetY-spanY)/step),b:Math.ceil((cam.y+offsetY+spanY)/step)};
}
function worldProjection(cam,relief){
 const {w,h,scale}=cam;
 if(cam.fp){
  const b=perspectiveBasis(cam);
  return (x,y,z)=>{
   const q=perspectiveSpace(cam,x,y,z,b);
   if(q.z<Math.max(.48,VIEW_NEAR)||q.z>24)return null;
   const px=h*.5*b.lens/q.z;
   return {x:w*.5+q.x*px,y:h*.5-q.y*px,px,fade:saturate((q.z-.48)*2)*saturate((24-q.z)*.29)};
  };
 }
 if(relief){
  const [xx,xy,yx,yy,yz]=projectedAxes;
  return (x,y,z)=>{
   const a=x-cam.x,b=y-cam.y;
   return {x:w*.5+(xx*a+xy*b)*scale,y:h*.5+(yx*a+yy*b+yz*(z-(cam.h3??0)))*scale,px:scale,fade:1};
  };
 }
 return (x,y,z)=>({x:w*.5+(x-cam.x)*scale,y:h*.5+(y-cam.y-z*.67)*scale,px:scale,fade:1});
}
export function paintWorldPrecipitation(ctx,s,c,cam,time,relief=false){
 const storm={
  rain:c.rain>.025?c.rain:0,
  snow:c.snow>.025?c.snow:0,
  hail:(c.hail??0)>.025?c.hail:0,
  gust:c.wind>.40&&c.rain<.06&&c.snow<.06&&(c.hail??0)<.06?c.wind:0,
 };
 if(!storm.rain&&!storm.snow&&!storm.hail&&!storm.gust)return;
 const grid=particleGrid(cam,relief),project=worldProjection(cam,relief);
 const wind=c.front?.wind??{x:.74,y:.67},force=Math.min(1.6,Math.max(0,c.wind));
 const vertical=reliefVertical(s),sea=tideLevel(s),{w,h}=cam;
 const visible=p=>p&&p.x>=-29&&p.x<=w+29&&p.y>=-29&&p.y<=h+29;
 for(const kind of Object.keys(storm)){
  const amount=storm[kind];
  if(!amount)continue;
  const type=settings[kind],{salt}=type,falling=kind!=='gust',flaky=kind==='snow',streak=kind==='rain'||!falling;
  const alpha=kind==='rain'?Math.min(.65,.22+amount*.19):flaky?Math.min(.88,.48+amount*.25):kind==='hail'?.75:.20;
  const tint=kind==='rain'?'166,206,224':flaky?'236,245,251':kind==='hail'?'224,239,240':'230,233,210';
  // Four alpha bands keep fades smooth enough without a canvas draw per drop.
  const bands=[[],[],[],[]];
  const samples=[];
  for(let j=grid.t;j<=grid.b;j++)for(let i=grid.l;i<=grid.r;i++){
   const ax=i*grid.step,ay=j*grid.step,v=hash(s.seed,ax,ay,salt);
   if(v>Math.min(.96,amount*type.rate))continue;
   const x=ax+hash(s.seed,ax,ay,salt+1)*.93,y=ay+hash(s.seed,ax,ay,salt+2)*.93;
   if(cam.fp&&((x-cam.x)**2+(y-cam.y)**2>26**2))continue;
   const n=hash(s.seed,ax,ay,salt+3),height=type.height*(.72+n*.54),speed=type.speed+n*type.variation,air=type.drift*force*(falling?speed/height:1);
   const phase=time*(falling?speed/height:.58+n*.26)+hash(s.seed,ax,ay,salt+4);
   const age=phase-Math.floor(phase);
   // Position is a function of world cell and time, not camera, frame count,
   // movement input, or network state. Cycling particles fade at both ends.
   const dt=falling?age*height/speed:age*1.8,hf=falling?height*(1-age):.35+n*height;
   const sway=flaky?Math.sin(age*tau+n*18)*.24:0;
   const px=x+wind.x*air*dt-wind.y*sway,py=y+wind.y*air*dt+wind.x*sway;
   let grade=0;
   if(relief){
    if(!cam.fp&&Math.abs((px-cam.x)-(py-cam.y))*Math.SQRT1_2>(w*.5+29)/cam.scale)continue;
    const bed=tileElevation(s,ax,ay);
    grade=(bed<sea&&terrain(s,ax,ay)==='ocean'?sea:bed)*vertical;
   }
   const p=project(px,py,hf+grade);
   if(!visible(p))continue;
   const opacity=p.fade*Math.min(saturate(age*16),saturate((1-age)*15));
   if(opacity<.085)continue;
   const band=Math.min(3,Math.floor(opacity*4));
   const rank=hash(s.seed,ax,ay,salt+5);
   if(streak){
    const tail=kind==='rain'?Math.min(.035,dt):.12;
    const q=project(px-wind.x*air*tail,py-wind.y*air*tail,hf+grade+speed*tail);
    if(!q)continue;
    // Clip exceptionally near perspective streaks to avoid long lines
    // across the view when an individual drop passes the camera.
    const span=Math.hypot(q.x-p.x,q.y-p.y),length=span>30?30/span:1;
    samples.push([rank,band,p.x,p.y,p.x+(q.x-p.x)*length,p.y+(q.y-p.y)*length]);
   }else{
    samples.push([rank,band,p.x,p.y,Math.max(.42,Math.min(2.6,p.px*(flaky?.040+n*.046:.032+n*.028)))]);
   }
  }
  if(!samples.length)continue;
  // If the budget fills, thin the whole view with stable world priorities;
  // cutting the traversal short would make rain disappear in screen strips.
  if(samples.length>type.limit)samples.sort((a,b)=>a[0]-b[0]).length=type.limit;
  for(const [rank,band,x,y,a,b] of samples)bands[band].push([x,y,a,b]);
  ctx.lineWidth=kind==='rain'?1:1.1;
  for(let i=0;i<4;i++){
   if(!bands[i].length)continue;
   const color='rgba('+tint+','+alpha*(i===3?1:(i+.8)/4)+')';
   if(streak)ctx.strokeStyle=color;else ctx.fillStyle=color;
   ctx.beginPath();
   for(const [x,y,a,b] of bands[i]){
    if(streak){ctx.moveTo(x,y);ctx.lineTo(a,b);}
    else if(flaky){ctx.moveTo(x+a,y);ctx.arc(x,y,a,0,tau);}
    else ctx.rect(x-a,y-a,a*2,a*2);
   }
   if(streak)ctx.stroke();else ctx.fill();
  }
 }
}
