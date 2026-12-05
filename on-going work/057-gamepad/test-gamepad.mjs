import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const base=resolve(process.argv[2]);
const {PAD,padVector,createRealmGamepad}=await import(pathToFileURL(resolve(base,'gamepad.mjs')));
const {realmGameplayGuide}=await import(pathToFileURL(resolve(base,'gameplay-guide.mjs')));
for(const id of ['Xbox Wireless Controller','DualShock 4 Wireless Controller','DualSense Wireless Controller']){
 const p={id,index:0,mapping:'standard',connected:true,axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))};
 let pollable=[p];
 const pad=createRealmGamepad(()=>pollable);
 const btn=(i,on)=>p.buttons[i]={pressed:on,value:+on};
 btn(PAD.attack,true);assert.equal(pad.poll(0).ready,false);
 btn(PAD.attack,false);assert.equal(pad.poll(1).ready,false);assert.equal(pad.poll(2).ready,true);
 p.axes=[.07,.06,.04,-.06];assert.deepEqual(pad.poll(3).move,[0,0]);
 p.axes=[1,1,1,0];let report=pad.poll(4);assert(Math.abs(Math.hypot(...report.move)-1)<1e-8);assert.deepEqual(report.look,[1,0]);
 p.axes=[0,0,0,0];
 for(const i of [PAD.accept,PAD.back,PAD.menu,PAD.sprint,PAD.cursor,PAD.guard,PAD.attack,PAD.inventory,PAD.spells,PAD.zoomOut,PAD.zoomIn]){
  btn(i,true);report=pad.poll(5);assert(report.pushed(i));assert(report.down(i));assert(!pad.poll(6).pushed(i));
  btn(i,false);assert(!pad.poll(7).down(i));
 }
 btn(PAD.right,true);assert.equal(pad.poll(10).navigate,'right');assert.equal(pad.poll(280).navigate,'');
 assert.equal(pad.poll(380).navigate,'right');
 assert.equal(pad.poll(381,false),null);assert.equal(pad.poll(382).ready,false,'held buttons cannot activate on focus return');
 btn(PAD.right,false);pad.poll(383);assert(pad.poll(384).ready);
 pollable=[];assert.equal(pad.poll(385),null);
 pollable=[{...p,mapping:''}];assert.equal(pad.poll(386),null,'do not assume unrecognized HID mapping');
}
assert.deepEqual(padVector(NaN,0),[0,0]);
assert.equal(createRealmGamepad(()=>{throw Object.assign(new Error(),{name:'SecurityError'});}).poll(1),null);
assert.match(realmGameplayGuide(true),/Xbox and PlayStation controllers[\s\S]*R3[\s\S]*controller keyboard/);
console.log('PASS gamepads: standard Xbox/Sony inputs, deadzones, bounded diagonals, single fire edges, held guard, focus/disconnect neutral, and guide bindings.');
