import assert from 'node:assert/strict';
import {motionBuffer,createRealmTransport,realmMotionVector} from './public/realms/motion.mjs';
import {screenShift3d,keyboardWorldAxes} from './public/realms/terrain3d.mjs';
import {REALM_MOTION_MS,createRealm,enableDirector} from './public/realms/sim.mjs';

assert.equal(realmMotionVector(0,0),null);
assert.equal(realmMotionVector(Infinity,1),null);
const valid=([x,y,ms])=>Number.isFinite(ms)&&ms>0&&ms<=REALM_MOTION_MS&&Math.abs(x)<=1&&Math.abs(y)<=1&&Math.abs(Math.hypot(x,y)-1)<1e-10;
for(const [u,v] of [[.24,0],[.61,.37],[0,-1],[-.82,.52]]){
 const magnitudes=[];
 for(const scale of [12,23,37,74,148,240]){
  const {x,y}=screenShift3d({scale},u,v),m=motionBuffer();
  const span=38*Math.hypot(u,v);
  assert.equal(m.buffer(x,y,span),span);
  const [sample]=m.take().path;assert(valid(sample));
  magnitudes.push(sample);
 }
 assert(magnitudes.every(row=>row.every((v,i)=>Math.abs(v-magnitudes[0][i])<1e-9)), 'zoom never changes the intended move');
}
{
 const m=motionBuffer(),s=createRealm(7,5);enableDirector(s);
 const [x,y]=keyboardWorldAxes(1,0,true);
 assert.equal(m.buffer(x,y,40),40);
 const first=m.take();assert(valid(first.path[0]));
 const anticipated=m.replay(s,s.players[2]);assert(anticipated.x>s.players[2].x&&anticipated.y<s.players[2].y);
 m.stop();assert.equal(m.take().id,first.id);m.ack(first.id);
 const stop=m.take();assert.equal(stop.active,false);assert.equal(stop.path.length,0);
}
{
 const m=motionBuffer();m.buffer(.002,0,65);
 const id=m.take().id;
 // A rejected packet must not discard the next steering input.
 m.buffer(0,-.001,78);
 const writes=[],calls=[];
 const net=createRealmTransport({motion:m,canPoll:()=>false,
  apply:v=>writes.push(v),request:async req=>{
   calls.push(req);
   if(calls.length===1)throw Error('temporary network failure');
   if(calls.length===2)return {ok:true,motionRejected:'not-this-packet'};
   if(calls.length===3)return {ok:true,motionRejected:req.motion.id};
   return {ok:true,ack:req.motion.id};
  }});
 net.start({room:'local-fixture'});
 try{
  await assert.rejects(net.send({action:'status'}));
  await net.send({action:'status'});assert.equal(m.take().id,id);
  await net.send({action:'status'});assert.notEqual(m.take().id,id);
  await net.send({action:'status'});
  assert.deepEqual(calls.slice(0,3).map(a=>a.motion.id),[id,id,id]);
  assert.deepEqual(calls[3].motion.path,[[0,-1,78]]);
  assert.equal(calls[3].key,undefined);assert(!m.has());
 }finally{net.close();}
}
console.log('PASS: zoom-independent touch directions; pressure, movement, and stop; terminal rejection unblocks newer input without dropping transient retries.');
