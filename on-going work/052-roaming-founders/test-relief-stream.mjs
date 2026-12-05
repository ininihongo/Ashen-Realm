import assert from 'node:assert/strict';

const face=(values,x,y)=>
 values.some((v,i)=>i%6===0&&v===x+.5&&values[i+1]===y+.5);
function gpuFixture(){
 const out={static:[],fluid:[],uploads:0};
 let buffer=null,mode;
 const gl=new Proxy({
  DYNAMIC_DRAW:1,STATIC_DRAW:2,STREAM_DRAW:3,
  getUniformLocation:(_,name)=>name,getAttribLocation:()=>0,
  createBuffer:()=>({}),getShaderParameter:()=>true,getProgramParameter:()=>true,isContextLost:()=>false,
  useProgram(p){mode=p;},createProgram(){return {};},
  bindBuffer(_,b){buffer=b;},bufferData(_,data,usage){buffer.data=data;buffer.usage=usage;if(usage===2)out.uploads++;},
  clear(){out.static=[];out.fluid=[];},
  drawArrays(_,start,count){if(buffer.usage===2)out.static.push(buffer.data);else if(buffer.usage===1)out.fluid.push(buffer.data);},
  deleteBuffer(){},
 },{get:(o,k)=>o[k]??(()=>{})});
 return {gl,out};
}
const ctx=new Proxy({createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}})},{get:(o,k)=>o[k]??(()=>{})});
const modules=process.env.RELIEF_EDITION?[process.env.RELIEF_EDITION]:['./public/realms/','../docs/realms/'];

for(const path of modules){
 const uri=new URL(path.endsWith('/')?path:path+'/',import.meta.url);
 const load=f=>import(new URL(f,uri));
 const {createRealm3d}=await load('render3d.mjs'),{createReliefSchedule,reliefBudget}=await load('terrain3d.mjs');
 const {createRealm}=await load('sim.mjs'),{cellKey}=await load('world.mjs'),{distanceFog}=await load('distance-fog.mjs');
 const state=(mode)=>{
  const s=createRealm(209191,3),p=s.players[2];
  Object.assign(p,{x:.50,y:.50,vision:{},fogRevision:1});
  s.voxelWater={};s.snowWater={};
  s.buildings={};s.people={};s.foes={};s.drops={};
  for(let cy=-1;cy<=1;cy++)for(let cx=-1;cx<=2;cx++){
   p.vision[cellKey(cx,cy)]=Array(16).fill(65535);
   for(let y=cy*16;y<(cy+1)*16;y++)for(let x=cx*16;x<(cx+1)*16;x++)s.nodes[cellKey(x,y)]={kind:'clear'};
  }
  p.vision['2,0'][0]&=~(1<<4); // 36,0 is never charted.
  s.voxelWater['1,0']=.7;s.voxelWater['36,0']=.6;s.voxelWater['31,0']=.8;s.waterRevision=1;
  return {s,p};
 };
 const loadCam=(fp=false)=>({x:.5,y:.5,w:860,h:520,scale:20,fp:fp?{yaw:0,pitch:0,fov:1.06}:null});
 for(const fp of [false,true])for(const low of [false,true]){
  const {s,p}=state(),{gl,out}=gpuFixture(),cam=loadCam(fp),canvas={
   width:860,height:520,dataset:{},ownerDocument:{createElement:()=>({getContext:()=>gl,addEventListener(){}})}
  };
  const fog=()=>{cam.mist=low?distanceFog('low',cam.x,cam.y,cam.scale,fp):null;};fog();
  const view=createRealm3d(canvas),ticks=[];
  const drawn=(x,y)=>out.static.some(m=>face(m,x,y));
  const rawHeight=(x,y)=>{
   for(const m of out.static)for(let i=0;i<m.length;i+=6)
    if(m[i]===x+.5&&m[i+1]===y+.5)return m[i+2];
  };
  const draw=()=>{
   assert(view.draw(ctx,s,p,cam,null,new Map(),1+ticks.length/60,s.time),'real Relief draw');
   const q=Object.fromEntries(['reliefPending','reliefNear','reliefFar','terrainVertices'].map(k=>[k,Number(canvas.dataset[k])]));
   assert(q.reliefFar<=(low?32:64),'hard far-tile cap');
   ticks.push(q);return q;
  };
  const first=draw();
  assert(first.reliefPending>4&&first.reliefNear>0&&first.reliefFar>0,'initial render is partial');
  assert(drawn(0,0),'near on frame one');
  assert(!drawn(30,0),'far still pending');
  assert(out.fluid.length>0,'loaded near water is drawn on frame one');
  if(!low){
   // Don't wait on the older camera's distant queue before following a
   // genuine player move; zoom later without leaking cached fog faces.
   Object.assign(cam,{x:30.5,y:.5});Object.assign(p,{x:30.5,y:.5});fog();draw();
   assert(drawn(30,0),'recently approached tile jumps ahead of pending work');
   assert(!drawn(36,0),'no hidden terrain on moving');
  }
  const halfway=ticks.at(-1).reliefPending;
  assert(halfway>0);
  for(let i=0;i<350&&ticks.at(-1).reliefPending;i++)draw();
  assert.equal(ticks.at(-1).reliefPending,0,'idle queue drains');
  assert(!drawn(36,0),'no hidden terrain even after completion');
  const vertices=ticks.at(-1).terrainVertices;
  if(!low)assert(drawn(30,0));
  assert(vertices>first.terrainVertices,'more charted terrain became visible');
  const uploads=out.uploads;draw();
  assert.equal(out.uploads,uploads,'completed quiet frames do not upload the landscape again');
  const tx=Math.floor(p.x),ty=0,k=cellKey(tx,ty),h=rawHeight(tx,ty);
  s.tileEarth={[k]:8};s.mapRevision++;
  draw();assert(!Object.is(h,rawHeight(tx,ty)),'near earthwork immediately rebuilds its geometry');
  const cx=Math.floor(tx/16),row=p.vision[cellKey(cx,0)];
  row[0]&=~(1<<(tx-cx*16));p.fogRevision++;
  draw();assert(!drawn(tx,ty),'fog removal never keeps former visible land alive');
  row[0]|=1<<(tx-cx*16);p.fogRevision++;
  draw();assert(drawn(tx,ty),'a newly charted nearby tile appears without waiting on the far queue');
  cam.scale=36;
  if(!fp){
   const ox=cam.x;
   cam.x=cam.x<20?25.5:5.5;fog();
   draw();assert(drawn(Math.floor(cam.x),0),'pan uses camera focus, not distant stationary hero');
   cam.x=ox;fog();draw();assert(drawn(Math.floor(cam.x),0),'pan back and zoom restore the near tile');
  }else{
   cam.fp.yaw=Math.PI;draw();
   assert(drawn(tx,0),'turning the first-person view keeps the player ground');
  }
  console.log(path,fp?'FP':'ortho',low?'low':'standard',JSON.stringify({first,halfway,settled:vertices,frames:ticks.length}));
 }
 // A road spans two batches. Charting the next tile must resubmit both
 // half-spans even though the first tile's own mask has not changed.
 {
  const {s,p}=state(),{gl,out}=gpuFixture(),cam=loadCam(),canvas={
   width:860,height:520,dataset:{},ownerDocument:{createElement:()=>({getContext:()=>gl,addEventListener(){}})}
  };
  const rows=Array(16).fill(0);rows[0]=1<<3;p.vision={'0,0':rows};
  s.roads={'3,0':'dirt','4,0':'dirt'};
  const view=createRealm3d(canvas),draw=()=>{assert(view.draw(ctx,s,p,cam,null,new Map(),1,s.time));return Number(canvas.dataset.terrainVertices);};
  assert.equal(draw(),12,'no road half-span pointing toward hidden land');
  rows[0]|=1<<4;p.fogRevision++;
  assert(draw()>24,'terrain gains road geometry after charting the adjacent tile');
  const roadSide=(left)=>out.static.some(mesh=>mesh.some((x,i)=>{
   if(i%6!==0)return false;
   const y=mesh[i+1];
   return (left?x>=3.5&&x<4:x>4&&x<=4.5)&&y>.02&&y<.98&&Math.abs(y-.5)>.001;
  }));
  assert(roadSide(true)&&roadSide(false),'both charted half-spans render across the seam, regardless of road tessellation');
 }
 // Clock injection checks that heavy far generation is interrupted rather
 // than consuming every legal cell in the frame. Turning the first-person
 // view reorders old distant jobs without invalidating the loaded ground.
 const s={seed:1},p={},region={x:4,y:0,r:50},near={x:0,y:0,fp:{yaw:0}};
 const plan=[-30,-14,14,30].map(x=>({id:String(x),x,y:0,cover:'1',stamp:'same',ground:1,land:1,wet:1,count:16,covers:()=>true}));
 const read=createReliefSchedule(),built=[];let clock=0;
 const callbacks={plan:()=>plan,now:()=>clock,build:q=>{clock+=5;built.push(q.x);return {};}};
 const limits=reliefBudget(false,false);
 const f=read(s,p,region,'a',near,limits,callbacks);
 assert.equal(f.far,16);assert.equal(f.pending,3);assert.deepEqual(built,[14]);
 near.fp.yaw=Math.PI;
 read(s,p,region,'a',near,limits,callbacks);
 assert.deepEqual(built,[14,-14]);
 const moved=read(s,p,region,'a',{x:31,y:0},limits,callbacks);
 assert.equal(built[2],30);assert.equal(moved.local,16);assert.equal(moved.far,16);
}
console.log('PASS: staged actual 3D renderer paths in both editions; immediate near tiles/water, hard far budgets, view changes, fog, invalidations and dormant uploads.');
