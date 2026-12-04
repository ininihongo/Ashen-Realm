import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const dir=resolve(process.argv[2]),load=f=>import(pathToFileURL(resolve(dir,f)));
const {createRealm,enableDirector,advanceRealm,advanceRealmCombatMotion,replayRealmMotion,stopRealmStride}=await load('sim.mjs');
const {motionBuffer}=await load('motion.mjs');
const close=(a,b)=>assert(Math.abs(a-b)<1e-8,`${a} != ${b}`);
function arena(hp=100,stamina=100){
 const s=createRealm(202174,5);enableDirector(s,{combat:true});const p=s.players[2];
 Object.assign(p,{x:.4,y:.5,hp,stamina});s.nodes['0,0']={kind:'clear'};return {s,p};
}
const step=(s,p,run=false,ms=100)=>replayRealmMotion(s,p,[[1,0,ms,run]]);
{
 const {s,p:w}=arena(),{s:ss,p:r}=arena();
 step(s,w);step(ss,r,true);
 close(r.x-.4,(w.x-.4)*2);close(w.stamina,100);close(r.stamina,100-26*.03);
 const before=r.stamina;advanceRealm(ss,.03,[2]);close(r.stamina,before);
}
{
 const {s,p}=arena(100,.26);step(s,p,true);
 assert(p.sprintExhausted);close(p.stamina,0);
 const old=p.x;step(s,p,true);
 const {s:w,p:q}=arena();q.x=old;step(w,q);
 close(p.x-old,q.x-old);
 advanceRealm(s,.05,[2]);close(p.stamina,.6);
 stopRealmStride(p);advanceRealm(s,.05,[2]);close(p.stamina,1.8);
 p.stamina=19.8;advanceRealm(s,.02,[2]);assert(!p.sprintExhausted);
 step(s,p,true);assert(p.sprinting);
}
{
 const {s,p}=arena(100,44);p.guardHeld=true;step(s,p,true);close(p.stamina,44);
 const {s:s2,p:q}=arena(100,80);
 advanceRealmCombatMotion(s2,.1,[2],2,[[1,0,100,true]],100);
 close(q.stamina,80-26*.03);assert(q.sprinting);
}
{
 const queue=motionBuffer();
 queue.buffer(1,0,20);queue.buffer(1,0,30,true);queue.buffer(1,0,50,true);queue.buffer(1,0,20);
 assert.deepEqual(queue.take().path,[[1,0,20],[1,0,80,true],[1,0,20]]);
 const {s,p}=arena();
 const replay=queue.replay(s,p);close(replay.stamina,100-26*.024);close(p.stamina,100);
}
console.log('PASS: exact 2× speed, cost of sprinting, exhaustion fallback, 2× idle recovery, guarding, combat replay and mixed travel packets.');
