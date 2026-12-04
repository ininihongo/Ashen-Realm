import assert from 'node:assert/strict';
import {createMapTapGesture,TAP_WINDOW_MS} from './public/realms/touch.mjs';
let t=0,serial=0,queue=new Map(),actions=[];
const gesture=createMapTapGesture({
 single:e=>actions.push(['interact',e.clientX,e.clientY]),double:e=>actions.push(['attack',e.clientX,e.clientY]),
 clock:()=>t,schedule:(f,ms)=>{queue.set(++serial,{f,time:t+ms});return serial;},cancel:id=>queue.delete(id)
});
const tap=(clientX,clientY,lane,recognize)=>gesture.tap({clientX,clientY},lane,recognize);
function tick(ms){
 t+=ms;for(const [id,job] of queue)if(job.time<=t){queue.delete(id);job.f();}
}
tap(100,100);tick(65);tap(104,103);tick(TAP_WINDOW_MS);
assert.deepEqual(actions,[['attack',104,103]]);
actions=[];tap(21,33);tick(TAP_WINDOW_MS);
assert.deepEqual(actions,[['interact',21,33]]);
actions=[];tap(3,5);tick(80);tap(100,7);tick(TAP_WINDOW_MS);
assert.deepEqual(actions,[['interact',3,5],['interact',100,7]]);
actions=[];tap(60,60,'secondary');tick(56);tap(61,60,'secondary');tick(TAP_WINDOW_MS);
assert.deepEqual(actions,[['attack',61,60]]);
actions=[];tap(31,32);tick(80);tap(32,33,'secondary');tick(TAP_WINDOW_MS);
assert.deepEqual(actions,[['interact',31,32],['interact',32,33]]);
actions=[];tap(10,10);gesture.clear();tick(TAP_WINDOW_MS);assert.deepEqual(actions,[]);
tap(13,13,'primary',false);assert.deepEqual(actions,[['interact',13,13]]);
console.log('PASS: one directional attack on a double tap, contextual single taps, independent fingers/distances, cancellation, immediate placement mode.');
