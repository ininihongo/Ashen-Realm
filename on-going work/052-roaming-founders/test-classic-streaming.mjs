import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const load=name=>import(pathToFileURL(resolve(process.argv[2],name+'.mjs')));
const {drawRealm,classicPaintPlan,classicPaintFrame,CLASSIC_TILE_BUDGET}=await load('render');
const {createRealm,enableDirector}=await load('sim');
const {REALM_HOVER_DELAY}=await load('hover-card');
assert.equal(REALM_HOVER_DELAY,1000);
const mask=Array(16).fill(65535);
const chart={'0,0':mask,'-1,0':mask,'0,-1':mask,'1,0':mask,'40,40':mask,'1,1':Array(16).fill(0)};
const all=classicPaintPlan(chart,-32,-32,64,64,.5,.5);
assert.equal(all.length,64);
assert.deepEqual([all[0].a,all[0].b],[0,0],'first patch covers the center cluster');
assert(!all.some(q=>q.chunk==='1,1'||q.chunk==='40,40'),'never queues areas outside the viewport or survey');
assert(all.every(q=>(q.c-q.a)*(q.d-q.b)<=16),'no task is an entire world chunk');
const giant=classicPaintPlan(chart,-100000,-100000,100000,100000,.5,.5);
assert.equal(giant.length,80,'large view iterates the sparse chart, not the whole world rectangle');
const queue=[...all],rendered=[],first=classicPaintFrame(queue,q=>rendered.push(q.id),{now:()=>0});
assert.equal(first.tiles,CLASSIC_TILE_BUDGET);assert.equal(first.pending,60);
assert.equal(rendered[0],all[0].id);
let elapsed=0;const slow=classicPaintFrame(queue,()=>{elapsed+=5;},{now:()=>elapsed});
assert.equal(slow.work,1,'over-budget draw work yields before scheduling another patch');
const low=classicPaintFrame(queue,()=>{},{now:()=>0,low:true});assert.equal(low.tiles,32);

const p2d={rect(){}};
if(!globalThis.Path2D)globalThis.Path2D=function(){this.rect=p2d.rect;};
const none=()=>{};
const gradient={addColorStop(){}};
function context(){
 return new Proxy({},{
  get(o,k){return o[k]??(k==='createImageData'?((w,h)=>({data:new Uint8ClampedArray(w*h*4)})):
   k==='createLinearGradient'||k==='createRadialGradient'?(()=>gradient):
   k==='getLineDash'?(()=>[]):k==='measureText'?(()=>({width:14})):none);},
  set(o,k,v){o[k]=v;return true;}
 });
}
const owner={createElement(){return {width:0,height:0,getContext:context,ownerDocument:owner};}};
const canvas={width:816,height:628,dataset:{},ownerDocument:owner},ctx=context();
const s=createRealm(209191,6);enableDirector(s,{combat:true});
const p=s.players[2];p.x=.52;p.y=.52;p.vision=structuredClone(chart);
const cam={x:p.x,y:p.y,w:816,h:628,scale:13};
const units=new Map(),before=JSON.stringify(s.nodes);
const frame=()=>{drawRealm(canvas,ctx,s,p,cam,null,units,0,s.time);return [+canvas.dataset.classicTerrainTiles,+canvas.dataset.classicTerrainPending];};
let [tiles,pending]=frame();
assert(tiles>0&&tiles<=64&&pending>0,'actual Classic renderer draws near patches and leaves distant work');
const firstPending=pending;
for(let i=0;i<130&&pending>0;i++){[tiles,pending]=frame();assert(tiles<=64);}
assert(firstPending>0&&pending===0,'remaining explored patches finish over successive draws');
assert.deepEqual(frame(),[0,0],'stationary atlas is reused');
cam.x+=15;
[tiles,pending]=frame();assert(tiles<=64&&pending>0,'camera pan paints only its allowed incremental batch');
s.nodes['1,0']={kind:'clear'};s.mapRevision++;
[tiles,pending]=frame();assert(tiles<=64&&pending>0,'an edit can refresh the map without a giant render');
for(let i=0;i<130&&pending>0;i++)[tiles,pending]=frame();
assert.equal(pending,0);
assert.equal(JSON.stringify(s.nodes),JSON.stringify({...JSON.parse(before),'1,0':{kind:'clear'}}),'painting never changes authoritative tiles');
console.log('PASS: Classic 2D queues 4×4 charted patches, prioritizes the camera, enforces time and tile caps and finishes across redraw, pan and edit. Field Guide opens after one second.');
