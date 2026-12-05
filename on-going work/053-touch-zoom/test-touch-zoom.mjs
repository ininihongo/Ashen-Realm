import assert from 'node:assert/strict';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
const {attachTouchControls}=await import(pathToFileURL(join(process.argv[2],'touch.mjs')));
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
class Element extends EventTarget {
 style={setProperty(){}};
 getBoundingClientRect(){return {left:0,top:0};}
 setPointerCapture(){}
 append(){}
}
const root=new Element(),canvas=new Element();
let frame=0;const pending=new Map();
const paint=()=>{const tasks=[...pending.values()];pending.clear();for(const fn of tasks)fn();};
canvas.parentElement=root;
Object.assign(globalThis,{requestAnimationFrame:fn=>{pending.set(++frame,fn);return frame;},cancelAnimationFrame:id=>pending.delete(id),window:new Element(),matchMedia:()=>({matches:true}),MutationObserver:class {observe(){}},
 document:{getElementById:()=>new Element(),createElement:()=>Object.assign(new Element(),{firstElementChild:{style:{setProperty(){}}}})}});
const moves=[],zooms=[],actions=[];
let playable=true;
const ctrl=attachTouchControls({canvas,canPlay:()=>playable,move:(x,y)=>moves.push([x,y]),pinchZoom:n=>zooms.push(n),
 tap:()=>actions.push('tap'),doubleTap:()=>actions.push('double')});
const dispatch=(type,pointerId,clientX,clientY=100,pointerType='touch')=>{
 canvas.dispatchEvent(Object.assign(new Event('pointer'+type,{cancelable:true}),{pointerId,clientX,clientY,pointerType}));
};
const down=(id,x)=>dispatch('down',id,x),up=(id,x)=>dispatch('up',id,x),move=(id,x)=>dispatch('move',id,x);
down(9,80);up(9,80); // A fresh pinch must clear this waiting tap.
down(1,100);down(2,200);move(1,96);move(2,204);paint();
assert.equal(zooms.length,0,'small jitter does not zoom');
move(2,238);paint();assert(zooms.at(-1)>0 && Math.abs(zooms[0]-Math.log(142/110))<1e-10);
move(2,211);paint();assert(zooms.at(-1)<0,'pinching in zooms out immediately');
assert(moves.every(([x,y])=>x===0&&y===0),'pinch does not move');
up(1,96);move(2,280);down(3,250);move(3,340);up(2,280);up(3,340);
assert.equal(zooms.length,2,'lifting one contact consumes all pinch remnants');
await sleep(300);assert.deepEqual(actions,[]);
down(4,120);move(4,160);assert(moves.at(-1)[0]>0);
down(5,230);move(4,164);up(5,230);
await sleep(300);assert.deepEqual(actions,['tap'],'second finger can interact while moving');
assert(moves.at(-1)[0]>0);
down(6,230);move(6,264);paint();assert(zooms.at(-1)>0);
assert.deepEqual(moves.at(-1),[0,0],'taking over from an active stick stops movement');
dispatch('cancel',4,164);dispatch('cancel',6,264);
down(7,130);up(7,130);down(8,130);up(8,130);
assert.deepEqual(actions,['tap','double'],'normal double tap still works after pinch cancellation');
down(9,100);down(10,200);move(10,240);
window.dispatchEvent(new Event('blur'));move(10,280);
const last=zooms.length;
playable=false;
down(11,100);down(12,200);move(12,250);up(11,100);up(12,250);
assert.equal(zooms.length,last,'closed gameplay cannot zoom');
ctrl.reset();playable=true;
dispatch('down',1,150,100,'mouse');dispatch('move',1,200,100,'mouse');dispatch('up',1,200,100,'mouse');
assert.equal(zooms.length,last,'mouse input is unaffected');
console.log('PASS mobile pinch zoom: distance, deadzone, tap suppression, movement compatibility, cancel and blur');
