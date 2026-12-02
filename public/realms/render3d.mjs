import {cellKey,nodeAt,terrain,tidalCell,waterTile,voxelType,roadAt,roadTier,roadLinked,STREET_WIDTH,realmClimate,tideLevel,hash,distance} from './world.mjs';
import {explored,isNight,houseSpec,houseLevel,matchingHouseFloor} from './sim.mjs';
import {houseView,drawSky,makeGroundShading} from './render.mjs';
import {addLandscapeModel,addActorModel,addBuildingModel,addWorldProp} from './assets3d.mjs';
import {ROOM_HEIGHT,tileElevation,reliefHeight,reliefProject,reliefCenter,stitchedRelief,joinedWaterCorner,reliefWater,waterRenderHead} from './terrain3d.mjs';

const rgbCache=new Map();
function rgb(hex){
 let c=rgbCache.get(hex);
 if(!c){
  const i=Number.parseInt(hex.slice(1,7),16);c=[(i>>16&255)/255,(i>>8&255)/255,(i&255)/255];
  if(rgbCache.size>1024)rgbCache.clear();rgbCache.set(hex,c);
 }
 return c;
}
const roadColors={stone:'#b4aa93',wood:'#9f7956',dirt:'#b19b67'};
export class RealmMesh {
 constructor(){this.values=[];this.layers=[];this.layer=2;}
 append(m){
  for(const x of m.values)this.values.push(x);
  for(const l of m.layers)this.layers.push(l);
 }
 tri(a,b,c,color){
  const ax=b[0]-a[0],ay=b[1]-a[1],az=b[2]-a[2],bx=c[0]-a[0],by=c[1]-a[1],bz=c[2]-a[2];
  const nx=ay*bz-az*by,ny=az*bx-ax*bz,nz=ax*by-ay*bx,len=Math.hypot(nx,ny,nz)||1;
  const direction=(nx*-.39+ny*-.43+nz*.815)/len;
  const l=this.layer===0?.54+Math.max(0,direction)*.57+Math.max(0,-direction)*.028:
  .71+Math.max(0,direction)*.34+Math.max(0,-direction)*.045;
  const col=rgb(color),r=col[0]*l,g=col[1]*l,bv=col[2]*l;
  this.layers.push(this.layer);
  for(const p of [a,b,c])this.values.push(p[0],p[1],p[2],r,g,bv);
 }
 groundTri(a,b,c,ac,bc,cc){
  this.layers.push(this.layer);
  this.values.push(a[0],a[1],a[2],ac[0],ac[1],ac[2],b[0],b[1],b[2],bc[0],bc[1],bc[2],c[0],c[1],c[2],cc[0],cc[1],cc[2]);
 }
 quad(a,b,c,d,color){this.tri(a,b,c,color);this.tri(a,c,d,color);}
 box(x,y,h,w,d,z,color,yaw=0){
  if(!(w>0&&d>0&&z>0))return;
  const c=Math.cos(yaw),s=Math.sin(yaw);
  const v=(a,b,h)=>[x+a*c-b*s,y+a*s+b*c,h];
  const points=[v(-w/2,-d/2,h),v(w/2,-d/2,h),v(w/2,d/2,h),v(-w/2,d/2,h)];
  const top=points.map(p=>[p[0],p[1],h+z]);
  this.quad(...top,color);
  for(let i=0;i<4;i++)this.quad(points[i],points[(i+1)%4],top[(i+1)%4],top[i],color);
 }
}
function makeGPU(canvas){
 const gl=canvas.getContext('webgl',{alpha:false,antialias:true,depth:true,preserveDrawingBuffer:true});
 if(!gl)return null;
 const vertex=`attribute vec3 pos; attribute vec3 color; uniform vec3 eye; uniform vec2 unit; uniform vec3 ambient; varying vec3 shade;
 void main(){vec3 v=pos-eye;
  float x=.70710678*(v.x-v.y),h=.70710678*(v.x+v.y);
  gl_Position=vec4(x*unit.x,(v.z*.69397406-h*.72)*unit.y,-(h*.69397406+v.z*.72)/224.,1.);shade=color*ambient;
 }`;
 const fragment=`precision mediump float; varying vec3 shade; void main(){gl_FragColor=vec4(shade,1.);}`;
 function compile(type,code){
  const shader=gl.createShader(type);gl.shaderSource(shader,code);gl.compileShader(shader);
  if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
  return shader;
 }
 const program=gl.createProgram();
 gl.attachShader(program,compile(gl.VERTEX_SHADER,vertex));gl.attachShader(program,compile(gl.FRAGMENT_SHADER,fragment));gl.linkProgram(program);
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
 const p=gl.getAttribLocation(program,'pos'),c=gl.getAttribLocation(program,'color'),eye=gl.getUniformLocation(program,'eye'),unit=gl.getUniformLocation(program,'unit'),ambient=gl.getUniformLocation(program,'ambient');
 const terrain=gl.createBuffer(),waters=new Map(),objects=gl.createBuffer();let count=0;
 gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.useProgram(program);
 function upload(buffer,mesh,usage){
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(mesh.values),usage);
  return mesh.values.length/6;
 }
 function draw(buffer,n){
  if(!n)return;
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  gl.enableVertexAttribArray(p);gl.vertexAttribPointer(p,3,gl.FLOAT,false,24,0);
  gl.enableVertexAttribArray(c);gl.vertexAttribPointer(c,3,gl.FLOAT,false,24,12);
  gl.drawArrays(gl.TRIANGLES,0,n);
 }
 return {kind:'webgl',setTerrain:m=>{count=upload(terrain,m,gl.STATIC_DRAW);},
  setWater(id,m){
   const prior=waters.get(id);
   if(!m?.values.length){if(prior){gl.deleteBuffer(prior.buffer);waters.delete(id);}return;}
   const buffer=prior?.buffer??gl.createBuffer();
   waters.set(id,{buffer,count:upload(buffer,m,gl.DYNAMIC_DRAW)});
  },
  render(cam,scene,c,night){
   if(gl.isContextLost())return false;
   gl.viewport(0,0,canvas.width,canvas.height);
   gl.clearColor(.072,.114,.145,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
   gl.uniform3f(eye,cam.x,cam.y,cam.h3??0);gl.uniform2f(unit,2*cam.scale/cam.w,2*cam.scale/cam.h);
   const lum=1-Math.min(.16,c.cloud*.12);
   gl.uniform3f(ambient,lum*(night?.63:1),lum*(night?.72:1),lum*(night?.87:1));
   draw(terrain,count);for(const w of waters.values())draw(w.buffer,w.count);draw(objects,upload(objects,scene,gl.STREAM_DRAW));return true;
  }};
}
// Some embedded browsers restrict WebGL. Keep the same 3D geometry and
// orthographic projection with an ordered Canvas software surface instead.
function projectPolygons(mesh){
 const m=mesh.values,items=[],S=Math.SQRT1_2,T=.72,R=Math.sqrt(1-T*T);
 for(let k=0;k<m.length;k+=18){
  let depth=0;const pane=[];
  for(let i=k;i<k+18;i+=6){
   const p=(m[i]+m[i+1])*S;
   pane.push((m[i]-m[i+1])*S,p*T-m[i+2]*R);
   depth+=p*R+m[i+2]*T;
  }
  const layer=mesh.layers[k/18]??2,n=(offset,j)=>Math.round(Math.max(0,Math.min(1,m[k+offset+j]))*255);
  const colors=layer===0?[0,6,12].map(offset=>[n(offset,3),n(offset,4),n(offset,5)]):null;
  const component=(i)=>colors?Math.round((colors[0][i]+colors[1][i]+colors[2][i])/3):n(0,i+3);
  const spread=colors?Math.max(...[0,1,2].map(i=>Math.max(colors[0][i],colors[1][i],colors[2][i])-Math.min(colors[0][i],colors[1][i],colors[2][i]))):0;
  items.push({pane,layer,depth:depth/3,r:component(0),g:component(1),b:component(2),shade:spread>=9?colors:null});
 }
 return items.sort(reliefDepthOrder);
}
const reliefDepthOrder=(a,b)=>a.depth-b.depth||a.layer-b.layer;
// Canvas has no mesh-gradient API. Each primary ramp is the barycentric
// weight of its vertex, calculated from the opposite edge. Summing those
// weights paints the same color interpolation as WebGL, including cliffs.
function canvasGroundShade(ctx,points,colors,red,green,blue){
 const [a,b,c]=points;
 if(Math.abs((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]))<.8)return false;
 const ramps=[];
 for(let i=0;i<3;i++){
  const P=points[i],Q=points[(i+1)%3],R=points[(i+2)%3];
  const dx=R[0]-Q[0],dy=R[1]-Q[1],d2=dx*dx+dy*dy;
  if(d2<.25)return false;
  const t=((P[0]-Q[0])*dx+(P[1]-Q[1])*dy)/d2;
  const gradient=ctx.createLinearGradient(Q[0]+dx*t,Q[1]+dy*t,P[0],P[1]);
  if(!gradient?.addColorStop)return false;
  const [r,g,b]=colors[i];
  gradient.addColorStop(0,'#000');gradient.addColorStop(1,'rgb('+Math.round(r*red)+','+Math.round(g*green)+','+Math.round(b*blue)+')');
  ramps.push(gradient);
 }
 ctx.fillStyle='#000';ctx.fill();ctx.globalCompositeOperation='lighter';
 for(const ramp of ramps){ctx.fillStyle=ramp;ctx.fill();}
 ctx.globalCompositeOperation='source-over';
 return true;
}
function makeSoftware(){
 let still=[],wet=[],wetDirty=false;const waters=new Map();
 return {kind:'canvas',setTerrain:m=>{still=projectPolygons(m);},setWater(id,m){
  if(m?.values.length)waters.set(id,projectPolygons(m)); else waters.delete(id);
  wetDirty=true;
 },render(cam,scene,c,night,ctx){
  if(wetDirty){wet=[...waters.values()].flat().sort(reliefDepthOrder);wetDirty=false;}
  ctx.fillStyle='#14232d';ctx.fillRect(0,0,cam.w,cam.h);
  const live=projectPolygons(scene),scale=cam.scale,S=Math.SQRT1_2,R=Math.sqrt(1-.72*.72);
  const dx=cam.w*.5-(cam.x-cam.y)*S*scale,dy=cam.h*.5-((cam.x+cam.y)*S*.72-(cam.h3??0)*R)*scale;
  const dim=1-Math.min(.16,c.cloud*.12),red=dim*(night?.63:1),green=dim*(night?.72:1),blue=dim*(night?.87:1);
  let i=0,j=0,k=0,last=-1,gradients=0;
  while(i<still.length||j<live.length||k<wet.length){
   const A=still[i],B=live[j],C=wet[k];
   const f=A&&(!B||reliefDepthOrder(A,B)<=0)&&(!C||reliefDepthOrder(A,C)<=0)?still[i++]:
    B&&(!C||reliefDepthOrder(B,C)<=0)?live[j++]:wet[k++];
   const v=f.pane,a=v[0]*scale+dx,b=v[1]*scale+dy,u=v[2]*scale+dx,w=v[3]*scale+dy,e=v[4]*scale+dx,t=v[5]*scale+dy;
   if(Math.min(a,u,e)>cam.w||Math.max(a,u,e)<0||Math.min(b,w,t)>cam.h||Math.max(b,w,t)<0)continue;
   const r=f.r*red|0,g=f.g*green|0,bv=f.b*blue|0,col=r<<16|g<<8|bv;
   if(col!==last){ctx.fillStyle='rgb('+r+','+g+','+bv+')';last=col;}
   ctx.beginPath();
   // A tiny expansion on adjacent ground faces closes subpixel gaps without
   // outlining the tile mesh or paying for an extra Canvas stroke per face.
   if(f.layer===0){
    const x=(a+u+e)/3,y=(b+w+t)/3,k=1+.35/Math.max(4,scale);
    ctx.moveTo(x+(a-x)*k,y+(b-y)*k);ctx.lineTo(x+(u-x)*k,y+(w-y)*k);ctx.lineTo(x+(e-x)*k,y+(t-y)*k);
   }else{ctx.moveTo(a,b);ctx.lineTo(u,w);ctx.lineTo(e,t);}
   ctx.closePath();
   // Cap the software-only gradient cost at distant or heavily detailed views.
   // The mean vertex color remains appropriate for subpixel triangles.
   if(f.shade&&scale>=12&&gradients<960&&canvasGroundShade(ctx,[[a,b],[u,w],[e,t]],f.shade,red,green,blue)){
    gradients++;last=-1;
   }else ctx.fill();
  }
  return true;
 }};
}
function ribbon(mesh,s,x,y,u,v,width,color){
 const d=Math.hypot(u-x,v-y)||1,a=-(v-y)*width/d*.5,b=(u-x)*width/d*.5;
 const q=(x,y)=>[x,y,reliefHeight(s,x,y)+.073];
 mesh.quad(q(x+a,y+b),q(x-a,y-b),q(u-a,v-b),q(u+a,v+b),color);
}
function paintLand(s,p,cam,climate,region){
 const model=new RealmMesh(),terrainCells=[],native=[],shade=makeGroundShading(s,climate,Math.round(climate.snowCover*10)/10);
 for(let y=region.y-region.r;y<=region.y+region.r;y++)for(let x=region.x-region.r;x<=region.x+region.r;x++){
  if(!explored(p,x,y))continue;
  const t=terrain(s,x,y),v=hash(s.seed,x,y,82);
  const material=voxelType(s,x,y);
  terrainCells.push({x,y});
  const tidal=tidalCell(s,x,y,t);
  if(t==='river'||tidal)native.push({x,y,t,tidal});
  model.layer=1;
  const tier=roadTier(s,x,y);
  if(tier){
   const hue=tier==='foot'?'#a18a61':roadColors[roadAt(s,x,y)]??'#a58c68';
   for(const [dx,dy] of [[1,0],[0,1],[-1,0],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]]){
    const nt=roadTier(s,x+dx,y+dy);
    if(nt&&explored(p,x+dx,y+dy)&&roadLinked(s,x,y,x+dx,y+dy))ribbon(model,s,x+.5,y+.5,x+.5+dx*.52,y+.5+dy*.52,Math.min(STREET_WIDTH[tier],STREET_WIDTH[nt]),hue);
   }
  }
  model.layer=2;
  if(!waterTile(t)&&(!tier||tier==='foot')){
   const n=nodeAt(s,x,y);if(n==='spring')native.push({x,y,t});
   if(n&&n!=='clear'&&n!=='spring')addLandscapeModel(model,n,x+.5,y+.5,reliefHeight(s,x+.5,y+.5),v,climate);
   if(material==='rubble'){
    const h=reliefHeight(s,x+.5,y+.5);for(let i=0;i<3;i++)model.box(x+.31+i*.15,y+.52-i*.075,h,.14+i*.021,.16,.07+i*.02,'#9b9a8c',v*4+i);
   }
  }
 }
 const {vertices,faces}=stitchedRelief(s,terrainCells);
 model.layer=0;
 const colors=vertices.map(([x,y])=>shade(x,y));
 for(const {a,b,c} of faces)model.groundTri(vertices[a],vertices[b],vertices[c],colors[a],colors[b],colors[c]);
 return {model,native};
}
const WATER_BATCH=12;
const waterBatch=(x,y)=>cellKey(Math.floor(x/WATER_BATCH),Math.floor(y/WATER_BATCH));
function affectWaterBatches(dirty,x,y){
 dirty.add(waterBatch(x,y));
 // Shared corners read four neighboring tiles, even across batch boundaries.
 for(const u of [x-1,x+1])for(const v of [y-1,y+1])dirty.add(waterBatch(u,v));
}
function paintWater(s,p,region,batch,native,heads,corners){
 const mesh=new RealmMesh();mesh.layer=1;
 const head=(x,y)=>{
  const id=cellKey(x,y);
  if(!heads.has(id))heads.set(id,waterRenderHead(s,x,y,tileElevation(s,x,y)));
  return heads.get(id);
 };
 const corner=(x,y)=>{
  const id=cellKey(x,y);
  if(!corners.has(id))corners.set(id,joinedWaterCorner(s,x,y,head));
  return corners.get(id);
 };
 const [bx,by]=batch.split(',').map(Number);
 const x0=Math.max(region.x-region.r,bx*WATER_BATCH),y0=Math.max(region.y-region.r,by*WATER_BATCH);
 const x1=Math.min(region.x+region.r,(bx+1)*WATER_BATCH-1),y1=Math.min(region.y+region.r,(by+1)*WATER_BATCH-1);
 for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
  const id=cellKey(x,y),t=native?.get(id),n=s.snowWater?.[id]??0;
  if((t===undefined&&!s.voxelWater?.[id]&&!n)||!explored(p,x,y))continue;
  if(t!==undefined||s.voxelWater?.[id])reliefWater(mesh,s,x,y,t,head,corner);
  if(!n||head(x,y)!==null)continue;
  // Small drifts are individual stored snow units, not another water surface.
  const extent=Math.min(.85,.36+Math.sqrt(n)*.11),cx=x+.5,cy=y+.5;
  const rim=[[0,-1],[1,0],[0,1],[-1,0]].map(([dx,dy])=>{
   const u=cx+dx*extent*.5,v=cy+dy*extent*.5;return [u,v,reliefHeight(s,u,v)+.017];
  });
  const tip=[cx,cy,reliefHeight(s,cx,cy)+Math.min(.085,.025+n*.007)];
  for(let i=0;i<4;i++)mesh.tri(rim[i],rim[(i+1)%4],tip,i%2?'#d6e3e3':'#baccd3');
 }
 return mesh;
}
function waterDrawCache(backend,native,region){
 const fixed=new Map(),marine=new Set(),uploaded=new Set();
 let prevPhysical=new Map(),prevMotion=new Map(),version=null,seenTide=null,first=true;
 for(const {x,y,t,tidal} of native){
  const b=waterBatch(x,y);
  if(!fixed.has(b))fixed.set(b,new Map());
  fixed.get(b).set(cellKey(x,y),t);
  if(tidal)affectWaterBatches(marine,x,y);
 }
 return {clear(){for(const b of uploaded)backend.setWater(b,null);},update(s,p){
  const tide=Math.round(tideLevel(s)*48),rev=s.waterRevision??0,motion=s.waterMotionRevision??0;
  const nextVersion=tide+'/'+rev+'/'+motion;
  if(version===nextVersion)return;version=nextVersion;
  const dirty=new Set();
  if(first){for(const b of fixed.keys())dirty.add(b);first=false;}
  if(seenTide!==tide){for(const b of marine)dirty.add(b);seenTide=tide;}
  const signatures=new Map(),motions=new Map();
  const sampled=(id)=>{const [x,y]=id.split(',').map(Number);
   return Math.abs(x-region.x)<=region.r+1&&Math.abs(y-region.y)<=region.r+1;};
  for(const bank of [s.voxelWater,s.waterFeeds,s.waters,s.snowWater]){
   if(!bank)continue;
   for(const [id,v] of Object.entries(bank))if(sampled(id)){
    const key=signatures.get(id)??'';
    signatures.set(id,key+'/'+(typeof v==='number'?v:v?.used??0));
   }
  }
  for(const [id,m] of Object.entries(s.waterMotion??{}))if(sampled(id)){
   motions.set(id,[m.crest??0,m.lift??0,m.foam??0,m.x??0,m.y??0].join('/'));
  }
  const touched=(id)=>{
   const [x,y]=id.split(',').map(Number);affectWaterBatches(dirty,x,y);
  };
  const compare=(old,next)=>{
   for(const [id,v] of next)if(old.get(id)!==v)touched(id);
   for(const id of old.keys())if(!next.has(id))touched(id);
  };
  compare(prevPhysical,signatures);compare(prevMotion,motions);
  prevPhysical=signatures;prevMotion=motions;
  const heads=new Map(),corners=new Map();
  for(const b of dirty){
   const m=paintWater(s,p,region,b,fixed.get(b),heads,corners);
   backend.setWater(b,m);
   if(m.values.length)uploaded.add(b);else uploaded.delete(b);
  }
 }};
}
export function realmVisualHeight(s,o,offset=0){
 const b=o.inside&&s.buildings[o.inside];
 return (b?reliefHeight(s,b.x,b.y)+ROOM_HEIGHT*(o.houseHeight??0):reliefHeight(s,o.x,o.y))+offset;
}
function ring(ctx,q,r,color){
 ctx.lineWidth=2;ctx.strokeStyle=color;ctx.beginPath();ctx.ellipse(q.x,q.y,r,r*.58,0,0,Math.PI*2);ctx.stroke();
}
export function createRealm3d(canvas){
 let surface=null,backend=null,version=null,waterCache=null;
 const buildingModels=new Map();
 const ready=()=>{
  if(!backend){
   try{
    surface=canvas.ownerDocument.createElement('canvas');
    backend=makeGPU(surface);
    if(backend){
     surface.addEventListener('webglcontextlost',e=>{e.preventDefault();backend=makeSoftware();version=null;});
     surface.addEventListener('webglcontextrestored',()=>{try{backend=makeGPU(surface)??makeSoftware();}catch{backend=makeSoftware();}version=null;});
    }
   }catch{}
   if(!backend)backend=makeSoftware();
  }
  return true;
 };
 return {available:ready,draw(ctx,s,p,cam,selection,units,t,combatTime){
  if(!ready())return false;
  const eye={...p,...units.get(p.id)},c=realmClimate(s);
  cam.h3=reliefCenter(s,cam,eye);
  const width=canvas.width,height=canvas.height;
  if(backend.kind==='webgl'){if(surface.width!==width)surface.width=width;if(surface.height!==height)surface.height=height;}
  const rx=Math.floor(cam.x/8)*8+4,ry=Math.floor(cam.y/8)*8+4;
  const region={x:rx,y:ry,r:Math.min(92,Math.ceil((cam.w+cam.h/.72)*.36/cam.scale)+12)};
  const key=[s.seed,rx,ry,region.r,p.role,p.fogRevision??0,s.mapRevision??0,c.index,c.blendTo,Math.round(c.blend*12),Math.round(c.snowCover*10)].join('/');
  if(version!==key){
   const land=paintLand(s,p,cam,c,region);backend.setTerrain(land.model);
   waterCache?.clear();waterCache=waterDrawCache(backend,land.native,region);version=key;
  }
  waterCache.update(s,p);
  const scene=new RealmMesh(),floors=new Map(),labels=[],z=cam.scale;
  const visible=o=>{
   if(!explored(p,o.x,o.y))return false;
   const d=reliefProject(cam,o.x,o.y,realmVisualHeight(s,o));return d.x>-110&&d.x<cam.w+110&&d.y>-130&&d.y<cam.h+120;
  };
  for(const b of Object.values(s.buildings))if(visible(b)){
   const spec=houseSpec(s,b),story=spec?houseView(b,eye,z):eye.inside===b.id||b.door?.open&&distance(eye,b)<4?0:null;
   floors.set(b.id,story);
   const h=reliefHeight(s,b.x,b.y),snow=Math.round(c.snowCover*10)/10;
   const stamp=[s.seed,b.id,b.type,b.x,b.y,b.hp===0,b.radius,b.angle,b.facing,h,story,spec?.variant,spec?.stories,b.door?.open,b.door?.hp===0,snow].join('/');
   let prior=buildingModels.get(b.id);
   if(prior?.stamp!==stamp){
    const model=new RealmMesh();addBuildingModel(model,b,h,story,spec,snow);prior={stamp,model};
    if(buildingModels.size>180)buildingModels.clear();buildingModels.set(b.id,prior);
   }
   scene.append(prior.model);
  }
  for(const o of Object.values(s.walls??{})){
   const d=Math.hypot(o.b.x-o.a.x,o.b.y-o.a.y),x=(o.a.x+o.b.x)*.5,y=(o.a.y+o.b.y)*.5;
   if(visible({x,y}))addWorldProp(scene,'wall',o,reliefHeight(s,x,y));
  }
  const same=o=>!o.inside||floors.get(o.inside)===houseLevel(o)&&matchingHouseFloor(eye,o);
  for(const o of Object.values(s.drops))if(same(o)&&visible(o))addWorldProp(scene,'drop',o,realmVisualHeight(s,o));
  for(const o of Object.values(s.ballistae))if(same(o)&&visible(o))addWorldProp(scene,'ballista',o,realmVisualHeight(s,o));
  for(const item of [...Object.values(s.players),...Object.values(s.people),...Object.values(s.foes)]){
   const o={...item,...units.get(item.id)};
   if(!o.dead&&!o.bed&&visible(o)&&(same(o)||o.id===eye.id)){
    const h=realmVisualHeight(s,o);addActorModel(scene,o,h,t);
    if(o.id===eye.id||z>25&&(o.role||o.creature))labels.push({o,h});
    if(o.task?.kind==='caravan')addWorldProp(scene,'caravan',{...o,x:o.x+.42,y:o.y+.28},h);
   }
  }
  for(const job of Object.values(s.roadJobs??{})){
   if(job.phase==='complete')continue;
   for(const tile of job.tiles.slice(job.i,job.i+100)){
    const x=tile.x+.5,y=tile.y+.5;
    if(visible({x,y}))addWorldProp(scene,'stakes',{x,y},reliefHeight(s,x,y));
   }
  }
  if(!backend.render(cam,scene,c,isNight(s),ctx))return false;
  canvas.dataset.backend=backend.kind;
  if(backend.kind==='webgl')ctx.drawImage(surface,0,0,cam.w,cam.h);
  drawSky(ctx,s,c,cam,t,!!eye.inside);
  ctx.textAlign='center';ctx.font='700 '+Math.min(13,Math.max(10,z*.30))+'px system-ui';
  for(const {o,h} of labels){
   const v=reliefProject(cam,o.x,o.y,h+(o.creature&&o.tier===3?1.85:1.13));const text=o.id===eye.id?'YOU':o.role?(o.name??'Wayfarer'):o.creature;
   ctx.strokeStyle='#1a262bcc';ctx.lineWidth=3;ctx.strokeText(text,v.x,v.y);
   ctx.fillStyle=o.creature?'#f0ad97':o.id===eye.id?'#ffe0a9':'#a2dfc3';ctx.fillText(text,v.x,v.y);
  }
  if(selection?.x!=null)ring(ctx,reliefProject(cam,selection.x,selection.y,realmVisualHeight(s,selection,.04)),Math.max(6,z*.39),'#f6d49b');
  for(const shot of s.shots??[]){
   if(!visible(shot)||!same(shot))continue;
   const q=reliefProject(cam,shot.x,shot.y,realmVisualHeight(s,shot,.56));
   ctx.fillStyle=shot.w?.line==='magic'?'#f4aa65':'#eddfa3';ctx.beginPath();ctx.arc(q.x,q.y,shot.w?.line==='magic'?3.5:2,0,Math.PI*2);ctx.fill();
  }
  for(const f of s.fx){
   if(!explored(p,f.tx,f.ty)||combatTime<f.t||combatTime-f.t>.43)continue;
   const q=reliefProject(cam,f.tx,f.ty,reliefHeight(s,f.tx,f.ty)+.6);
   ring(ctx,q,3+(combatTime-f.t)*z*1.2,f.k==='heal'?'#9ef4bf':f.k==='ward'?'#b5a5ff':'#ffe2a6');
  }
  return true;
 }};
}
