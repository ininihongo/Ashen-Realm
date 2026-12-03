import assert from 'node:assert/strict';
import {displayGeometry,displaySettings,createDisplay,defaultDisplay,SIZE_LIMITS} from './public/realms/display.mjs';

const custom={...defaultDisplay,resolution:'custom',width:960,height:540};
assert.deepEqual(displaySettings(custom),custom);
for(const settings of [
 {...custom,width:319},{...custom,height:179},{...custom,width:'960'},{...custom,height:540.5},
 {...custom,width:4096,height:4096},{...custom,mode:'exclusive'},{...custom,resolution:'unknown'}
])assert.equal(displaySettings(settings),null);
assert.deepEqual(displayGeometry(700,700,2,custom),{width:960,height:540,cssWidth:700,cssHeight:393.75});
assert.deepEqual(displayGeometry(1200,450,3,custom),{width:960,height:540,cssWidth:800,cssHeight:450});
assert.deepEqual(displayGeometry(900,600,2,defaultDisplay),{width:1575,height:1050,cssWidth:900,cssHeight:600});
const huge=displayGeometry(7680,4320,3,defaultDisplay);
assert(huge.width<=SIZE_LIMITS.width&&huge.height<=SIZE_LIMITS.height&&huge.width*huge.height<=SIZE_LIMITS.pixels);

const memory=new Map(),listeners=new Map(),windowListeners=new Map();
globalThis.localStorage={getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)};
globalThis.addEventListener=(name,fn)=>windowListeners.set(name,fn);
let observed=false;
globalThis.ResizeObserver=class {observe(element){assert.equal(element,viewport);observed=true;}};
globalThis.devicePixelRatio=2;
const document={
 fullscreenEnabled:true,fullscreenElement:null,
 addEventListener(name,fn){listeners.set(name,fn);},
 async exitFullscreen(){this.fullscreenElement=null;listeners.get('fullscreenchange')();}
};
const root={
 ownerDocument:document,dataset:{},
 async requestFullscreen(){document.fullscreenElement=this;listeners.get('fullscreenchange')();}
};
const viewport={clientWidth:1000,clientHeight:700};
const canvas={style:{},getBoundingClientRect(){return {width:parseFloat(this.style.width),height:parseFloat(this.style.height)};}};
const ctx={setTransform(...args){this.last=args;}},cam={};
const display=createDisplay(root,viewport,canvas,ctx);
assert(observed);
display.resize(cam);
assert.deepEqual(cam,{w:1000,h:700});assert.deepEqual(ctx.last,[1.75,0,0,1.75,0,0]);
assert((await display.apply({...custom,mode:'borderless'})).ok);
display.resize(cam);
assert.deepEqual(cam,{w:1000,h:562.5});
assert.deepEqual(ctx.last,[.96,0,0,.96,0,0]);
assert.deepEqual(display.status(),[960,540]);
assert.equal(root.dataset.display,'borderless');
assert((await display.apply({...custom,mode:'fullscreen'})).ok);
assert.equal(document.fullscreenElement,root);assert.equal(root.dataset.display,'fullscreen');
assert.equal(JSON.parse([...memory.values()][0]).mode,'borderless');
await document.exitFullscreen();
assert.equal(root.dataset.display,'borderless');
assert.deepEqual(display.current(),{...custom,mode:'borderless'});
document.fullscreenEnabled=false;
assert(!(await display.apply({...custom,mode:'fullscreen'})).ok);
assert.equal(root.dataset.display,'borderless');
assert((await display.apply(defaultDisplay)).ok);
viewport.clientWidth=800;viewport.clientHeight=600;
windowListeners.get('resize')();
display.resize(cam);
assert.deepEqual(cam,{w:800,h:600});assert.equal(root.dataset.display,'windowed');
assert.deepEqual(createDisplay(root,viewport,canvas,ctx).current(),defaultDisplay);
console.log('PASS: Exact render pixels, letterbox geometry, display density and pixel limits, layout persistence, fullscreen escape and graceful fallback.');
