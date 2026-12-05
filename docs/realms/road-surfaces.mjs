// Presentation only. Road ownership, width, links, and grades stay in the world.
const clamp=v=>Math.min(1,Math.max(0,v));
const mix=(a,b,n)=>a+(b-a)*n;
const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255);
const tones=Object.freeze({
 dirt:rgb('#9c8058'), wood:rgb('#927254'), stone:rgb('#a8a393'), foot:rgb('#8e7e55')
});
const frost=rgb('#d6d9d0');
const rgbCSS=(rgb,a)=>'rgba('+rgb.map(v=>Math.round(clamp(v)*255)).join(',')+','+a+')';
export function roadFinish(kind,tier,snow=0){
 const type=tier==='foot'?'foot':Object.hasOwn(tones,kind)?kind:'dirt';
 const shade=tones[type],wintry=clamp(snow)*(type==='foot'?.42:.24);
 const color=shade.map((v,i)=>mix(v,frost[i],wintry));
 const weight=type==='foot'?.52:type==='dirt'?.82:.91;
 return {type,color,weight};
}
export function roadVerge(width,type){
 const half=width*.5;
 return {outside:half+Math.min(.145,width*(type==='foot'?.82:.22)),core:half*(type==='foot'?.45:type==='dirt'?.66:.86)};
}
// The long axes are always straight. Feather only the surface perpendicular
// to the centerline; never jitter the path, move a bridge, or change collision.
export function classicRoadStroke(ctx,x,y,u,v,width,finish,scale,fill){
 const length=Math.hypot(u-x,v-y);
 if(!(length>1e-6))return;
 if(scale<6||!ctx.createLinearGradient){
  if(!fill){ctx.strokeStyle=rgbCSS(finish.color,finish.weight);ctx.lineWidth=Math.max(.55,width*scale);ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);ctx.stroke();}
  return;
 }
 const {outside,core}=roadVerge(width,finish.type),half=Math.max(.36,outside*scale),a=-(v-y)/length*half,b=(u-x)/length*half;
 if(!fill){
  const g=ctx.createLinearGradient(x+a,y+b,x-a,y-b),c=finish.color,k=finish.weight;
  const t=Math.min(.47,core*scale/(half*2));
  g.addColorStop(0,rgbCSS(c,0));g.addColorStop((.5-t)*.60,rgbCSS(c,k*.43));
  g.addColorStop(.5-t,rgbCSS(c,k));g.addColorStop(.5+t,rgbCSS(c,k));
  g.addColorStop(1-(.5-t)*.60,rgbCSS(c,k*.43));g.addColorStop(1,rgbCSS(c,0));
  ctx.strokeStyle=g;ctx.lineWidth=half*2;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);ctx.stroke();
  return;
 }
 // Tiny surface marks are optional close-up detail. Worn dirt has two
 // wheel traces; timber has narrow seams; stone has irregular pale flecks.
 if(scale<18)return;
 const nx=-(v-y)/length,ny=(u-x)/length,span=core*scale;
 if(finish.type==='dirt'&&width>=.65){
  ctx.strokeStyle=rgbCSS(finish.color.map(c=>c*.53),.19);ctx.lineWidth=Math.max(.48,scale*.023);
  ctx.beginPath();
  for(const k of [-.49,.49]){
   ctx.moveTo(x+nx*span*k,y+ny*span*k);ctx.lineTo(u+nx*span*k,v+ny*span*k);
  }
  ctx.stroke();
 }else if(finish.type==='wood'||finish.type==='stone'){
  const count=Math.min(5,Math.floor(length/(scale*(finish.type==='wood'?.18:.23))));
  if(!count)return;
  ctx.strokeStyle=finish.type==='wood'?'#4937254a':'#e3ddc047';ctx.lineWidth=Math.max(.5,scale*.019);ctx.beginPath();
  for(let i=1;i<=count;i++){
   const t=i/(count+1),cx=mix(x,u,t),cy=mix(y,v,t),side=finish.type==='wood'?span*.99:span*(.17+(i%3)*.10);
   const bump=finish.type==='stone'?span*((i%2)*.74-.37):0;
   ctx.moveTo(cx+nx*(bump-side),cy+ny*(bump-side));ctx.lineTo(cx+nx*(bump+side),cy+ny*(bump+side));
  }
  ctx.stroke();
 }
}
export function classicRoadJoint(ctx,x,y,width,finish,scale){
 const {outside,core}=roadVerge(width,finish.type),r=Math.max(.38,outside*scale);
 let brush=rgbCSS(finish.color,finish.weight);
 if(ctx.createRadialGradient&&scale>=6){
  brush=ctx.createRadialGradient(x,y,0,x,y,r);
  brush.addColorStop(0,rgbCSS(finish.color,finish.weight));brush.addColorStop(Math.min(.98,core*scale/r),rgbCSS(finish.color,finish.weight));
  brush.addColorStop(1,rgbCSS(finish.color,0));
 }
 ctx.fillStyle=brush;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
}
const corners=(x,y)=>[[x,y],[x+1,y],[x+1,y+1],[x,y+1],[x+.5,y+.5]];
const lineSide=(a,b,x,y)=>(b[0]-a[0])*(y-a[1])-(b[1]-a[1])*(x-a[0]);
function clipped(poly,a,b){
 if(!poly.length)return poly;
 const out=[];let v=poly.at(-1),d=lineSide(a,b,v[0],v[1]);
 for(const q of poly){
  const e=lineSide(a,b,q[0],q[1]);
  if((e>=-1e-9)!==(d>=-1e-9)){
   const t=d/(d-e);
   out.push([mix(v[0],q[0],t),mix(v[1],q[1],t),mix(v[2],q[2],t)]);
  }
  if(e>=-1e-9)out.push(q);
  v=q;d=e;
 }
 return out;
}
// Split the material into polygons on the same diamond triangles as the
// terrain itself: no hanging ribbon or black holes on steep banks. A hard
// chart mask also stops the wider soft verge showing across undiscovered land.
export function createTerrainRoadPainter({see,diamond,shade}){
 const cache=new Map();
 const tile=(x,y)=>{
  const key=x+','+y;
  if(cache.has(key))return cache.get(key);
  if(!see(x,y)){cache.set(key,null);return null;}
  const pts=diamond(x,y),cs=corners(x,y).map(([u,v])=>shade(u,v));
  const q={pts,cs};cache.set(key,q);return q;
 };
 return function terrainRoad(mesh,x,y,u,v,width,finish){
  const length=Math.hypot(u-x,v-y);
  if(!(length>1e-6))return 0;
  const dx=(u-x)/length,dy=(v-y)/length,nx=-dy,ny=dx;
  const {outside,core}=roadVerge(width,finish.type),steps=[-outside,-core,core,outside],strength=[0,finish.weight,finish.weight,0];
  let count=0;
  for(let b=0;b<steps.length-1;b++){
   const l=steps[b],r=steps[b+1],w0=strength[b],w1=strength[b+1];
   const polygon=[[x+nx*l,y+ny*l,w0],[x+nx*r,y+ny*r,w1],[u+nx*r,v+ny*r,w1],[u+nx*l,v+ny*l,w0]];
   const minX=Math.floor(Math.min(...polygon.map(p=>p[0]))),maxX=Math.floor(Math.max(...polygon.map(p=>p[0])));
   const minY=Math.floor(Math.min(...polygon.map(p=>p[1]))),maxY=Math.floor(Math.max(...polygon.map(p=>p[1])));
   for(let j=minY;j<=maxY;j++)for(let i=minX;i<=maxX;i++){
    const entry=tile(i,j);if(!entry)continue;
    const {pts,cs}=entry;
    for(let face=0;face<4;face++){
     const next=(face+1)%4,A=pts[face],B=pts[next],C=pts[4];
     const cut=clipped(clipped(clipped(polygon,A,B),B,C),C,A);
     if(cut.length<3)continue;
     const area=lineSide(A,B,C[0],C[1]);
     const values=cut.map(([px,py,f])=>{
      const ca=lineSide(B,C,px,py)/area,cb=lineSide(C,A,px,py)/area,cc=lineSide(A,B,px,py)/area;
      const z=ca*A[2]+cb*B[2]+cc*C[2]+.025;
      const grain=finish.type==='dirt'||finish.type==='foot'?1+.043*Math.sin(px*11.8+py*8.4):1+.051*Math.sin(px*18.1+py*13.7);
      const c=finish.color.map((v,k)=>clamp(mix(cs[face][k]*ca+cs[next][k]*cb+cs[4][k]*cc,v*grain,f)));
      return [[px,py,z],c];
     });
     for(let k=1;k+1<values.length;k++){
      const [a0,a1]=values[0],[b0,b1]=values[k],[c0,c1]=values[k+1];
      if(Math.abs(lineSide(a0,b0,c0[0],c0[1]))<1e-9)continue;
      mesh.groundTri(a0,b0,c0,a1,b1,c1);count++;
     }
    }
   }
  }
  return count;
 };
}
