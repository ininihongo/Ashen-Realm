import assert from 'node:assert/strict';
import {createImpactReader,impactKind,impactSettings,createImpactAudio} from './public/realms/impact-audio.mjs';
const e=(impactId,extra={})=>({impactId,inside:'inn',houseHeight:1,k:'melee',contact:'actor',tx:5,ty:3,t:10,...extra});
const eyes={x:4,y:3,inside:'inn',houseHeight:1};
{
 const queue=createImpactReader();queue.reset(3);
 const rows=[e(2),e(3),e(4),e(5,{houseHeight:0}),e(6,{k:'whiff',contact:null}),e(7,{t:10.4}),e(8,{k:'burst',contact:'magic'}),e(9,{k:'magic',sound:false}),e(10,{k:'strike',contact:'door'})];
 assert.deepEqual(queue.read(rows,10,10.01,eyes).map(o=>o.kind),['hit','magic','wood']);
 assert.deepEqual(queue.read(rows,10,10.16,eyes),[]);
 assert.deepEqual(queue.read(rows,10,10.4,eyes).map(o=>o.f.impactId),[7]);
 assert.deepEqual(queue.read(rows,110,10.41,eyes),[],'stale snapshots stay silent after eviction');
 queue.reset(5);assert.deepEqual(queue.read([e(6)],6,10.6,eyes),[],'old effect not replayed after resume');
 assert.deepEqual(queue.read([e(7,{t:11})],7,11,{...eyes,inside:'other'}),[]);
 assert.deepEqual(queue.read([e(8,{t:11})],8,11,eyes,()=>false),[]);
 assert.equal(impactKind(e(8,{k:'gather',contact:'gather',material:'stone'})),'stone');
}
{
 const params=()=>({value:0,setTargetAtTime(){},setValueAtTime(){},exponentialRampToValueAtTime(){}});
 const node=()=>({gain:params(),frequency:params(),pan:params(),Q:params(),connect(){},disconnect(){},start(){},stop(){}});
 class MockContext {
  sampleRate=8000;state='running';currentTime=4;destination=node();
  static cases=0;
  constructor(){MockContext.cases++;}
  createGain(){return node();}createStereoPanner(){return node();}
  createBuffer(n,k){return {getChannelData:()=>new Float32Array(k)};}
  createOscillator(){return node();}createBufferSource(){return node();}createBiquadFilter(){return node();}
 }
 const a=createImpactAudio(MockContext);
 assert.deepEqual(impactSettings({muted:true,volume:130}),{muted:true,volume:100});
 assert(!a.play('hit'));
 a.settings({muted:true,volume:75});a.unlock();assert.equal(MockContext.cases,0);
 a.settings({muted:false,volume:30});a.unlock();assert.equal(MockContext.cases,1);
 for(const cue of ['hit','wood','magic','block','ward','stone'])assert(a.play(cue,.8,.3));
 assert(!a.play('magic'),'per-frame mix is bounded');
 a.settings({muted:true,volume:30});assert(!a.play('hit'));
}
console.log('PASS: confirmed sounds play once, old/reordered snapshots and wrong floors stay silent, and volume, mute and voice limits are local.');
