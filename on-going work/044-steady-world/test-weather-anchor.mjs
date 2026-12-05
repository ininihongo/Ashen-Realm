import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';

const entry=file=>import(pathToFileURL(resolve(process.argv[2]??'docs/realms',file)));
const {drawSky}=await entry('render.mjs');
const {createRealm}=await entry('sim.mjs');
const s=createRealm(61381,4);
const base={rain:0,snow:0,wind:.24,cloud:0,lightning:0,fog:0,slot:4,front:{wind:{x:-.78,y:.63}}};
const snow={...base,kind:'snow',snow:.85};
const rain={...base,kind:'rain',rain:.82};
const hail={...base,kind:'hail',rain:.44,hail:.23};
const breeze={...base,kind:'breeze',wind:.8};
const near={x:-121.13,y:478.37,w:1120,h:765,scale:25,h3:3};
const dx=1.64,dy=-.93,dt=16.84;
function draw(c,cam,time=dt,relief=false,inside=false){
 const dots=[],lines=[],rects=[],shades=[];
 const ctx={
  beginPath(){},moveTo(x,y){this.pen=[x,y]},
  lineTo(x,y){lines.push([...this.pen,x,y])},
  arc(x,y,r){dots.push([x,y,r])},rect(x,y,w,h){rects.push([x,y,w,h]);},
  fillRect(...points){shades.push(points);},stroke(){},fill(){},
  createLinearGradient(){return {addColorStop(){}};},
 };
 drawSky(ctx,s,c,cam,time,inside,relief);
 return {dots,lines,rects,shades};
}
const points=({dots,lines,rects})=>[...dots,...lines,...rects];
function overlap(a,b,offX,offY){
 return a.filter(p=>b.some(q=>Math.abs(p[0]+offX-q[0])<1e-7&&Math.abs(p[1]+offY-q[1])<1e-7)).length;
}
for(const [type,weather,attr] of [['rain',rain,'lines'],['snow',snow,'dots'],['hail',hail,'rects'],['wind',breeze,'lines']]){
 for(const relief of [false,true]){
  const left=draw(weather,near,dt,relief)[attr],right=draw(weather,{...near,x:near.x+dx,y:near.y+dy},dt,relief)[attr];
  assert(left.length>=7,type+' should visibly fill the near view');
  const ox=relief?-(dx-dy)*Math.SQRT1_2*near.scale:-dx*near.scale;
  const oy=relief?-(dx+dy)*Math.SQRT1_2*.72*near.scale:-dy*near.scale;
  assert(overlap(left,right,ox,oy)>=left.length*.65,type+' should scroll with real world coordinates');
  assert(overlap(left,right,0,0)===0,type+' must not stay at the same screen point when panning');
  const later=draw(weather,near,dt+.016,relief)[attr];
  assert(later.length>=5&&overlap(left,later,0,0)<left.length*.4,type+' should keep moving without camera input');
 }
}
const eye={...near,fp:{yaw:.13,pitch:-.04,fov:Math.PI/2},h3:1.1};
const first=draw(snow,eye,dt,true).dots;
assert(first.length>=6,'first-person snow should not disappear');
const look=draw(snow,{...eye,fp:{...eye.fp,yaw:1.17}},dt,true).dots;
assert(look.length>=6&&overlap(first,look,0,0)===0,'turning should change the perspective on the same weather field');
const stepped=draw(snow,{...eye,x:eye.x+.5},dt,true).dots;
assert(stepped.length>=6&&overlap(first,stepped,0,0)===0,'first-person motion must produce parallax');
assert(first.some(a=>Math.abs(a[2]-first[0][2])>.1),'first-person flakes should have distance-dependent sizes');
assert.equal(points(draw(rain,{...near,scale:7},dt)).length,0,'world-map weather should remain quiet');
assert.equal(points(draw(rain,eye,dt,true,true)).length,0,'first-person interiors should shelter the viewer');
assert.equal(points(draw(snow,near,dt,true,true)).length,0,'relief interiors should shelter the viewer');
assert.equal(points(draw({...base,kind:'overcast',cloud:.6,fog:.7},near)).length,0,'fog/overcast should not add precipitation');
assert.equal(draw({...base,kind:'overcast',cloud:.6,fog:.7},near).shades.length,2,'cloud and fog tints should be retained');
for(const d of [0,1,2]){
 const t=draw({...rain,rain:2,snow:2,kind:'sleet'},{...near,w:3840,h:2160,scale:8},dt+d,true);
 assert(t.lines.length<=125&&t.dots.length<=140,'weather must stay within its render budget at 4K');
}
console.log('World-anchored rain, snow, hail, wind; 2D/relief pan, first-person parallax, shelters, atmospheric tint, and draw caps passed.');
