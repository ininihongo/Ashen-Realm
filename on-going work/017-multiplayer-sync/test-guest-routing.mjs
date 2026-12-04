import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const {createRealmTransport,motionBuffer}=await import(pathToFileURL(resolve('public/realms/motion.mjs')));
const room='r'+'f'.repeat(32),owner='c'.repeat(32);
for(const identity of [{room},{key:owner}]){
 const bodies=[],motion=motionBuffer(),transport=createRealmTransport({
  motion,apply(){},getAim:()=>[1,0],
  request:async input=>{
   bodies.push(input);
   if(input.room){
    assert(!Object.hasOwn(input,'key'),'Public guest payload must not contain an owner key, even null');
   }else assert.equal(input.key,owner);
   return {ok:true,ack:input.motion?.id};
  },clock:()=>1000
 });
 try{
  transport.start(identity);
  motion.buffer(1,0,100);
  await transport.poll();
  await transport.send({action:'attack'},true);
  assert.deepEqual(bodies.map(a=>a.action),['status','attack']);
  assert.deepEqual(bodies[0].aim,[1,0]);assert(bodies[0].motion.path.length===1);
  assert(bodies[1].nonce&&!bodies[1].motion);
 }finally{transport.close();}
}
console.log('PASS: Room-only guest and key-only host packets carry movement, aim, presence and reliable actions.');
