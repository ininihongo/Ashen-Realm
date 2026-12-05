import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const load=x=>import(pathToFileURL(resolve(process.argv[2],x+'.mjs')));
const {realmTravelOffset,realmTravelFrame,motionBuffer}=await load('motion');
const {createRealm,replayRealmMotion}=await load('sim');
// Conservative late-ack regression: a running client gets a host correction
// just as its stamina-limited forward step slows to walking speed.
for(const [ux,uy] of [[1,0],[-1,0],[0,1],[Math.SQRT1_2,-Math.SQRT1_2]]){
 const show={x:ux,y:uy};
 const accepted={x:.05*ux,y:.05*uy};
 const offset=realmTravelOffset(show,null,accepted);
 const dt=1/60,step=.009;
 const old=.009-Math.min(.24,dt*1.7,dt*1.4/.95)*.95;
 assert(old<0,'the old correction outweighs each tired stride and moves backward');
 const smooth=realmTravelFrame(offset,dt,{x:ux,y:uy,distance:step});
 const forward=(accepted.x+ux*step+smooth.x-show.x)*ux+(accepted.y+uy*step+smooth.y-show.y)*uy;
 assert(forward>=step*.34&&forward<=step,'same frame still advances');
 const blocked=realmTravelFrame(smooth,dt,{x:ux,y:uy});
 assert.deepEqual(blocked,smooth,'no forward step, no reverse from a transient network stall');
 let idle=blocked;
 for(let j=0;j<125&&idle;j++)idle=realmTravelFrame(idle,dt,null);
 assert.equal(idle,null,'at rest the displayed position converges fully to the host');
}
const prior={x:1,y:1},pose={x:1.1,y:1.25};
const carry={x:.1,y:.5},offset=realmTravelOffset(prior,carry,pose);
assert(Math.abs(pose.x+offset.x-(prior.x+carry.x))<1e-9&&Math.abs(pose.y+offset.y-(prior.y+carry.y))<1e-9);
assert.equal(realmTravelOffset({x:1,y:1},null,{x:40,y:1}),null,'major relocations remain authoritative');
const s=createRealm(9346,6),p=s.players[2],buf=motionBuffer();
p.x=.18;p.y=.07;p.stamina=28;
const walk=structuredClone(p),run=structuredClone(p);
replayRealmMotion(s,walk,[[1,0,140]]);
replayRealmMotion(s,run,[[1,0,140,true]]);
assert(run.x>walk.x&&run.stamina<walk.stamina,'actual speed/stamina features are unchanged');
buf.buffer(1,0,140,true);const pkt=buf.take();
assert.deepEqual(buf.replay(s,p),run);
buf.buffer(1,0,160);
buf.ack(pkt.id);
const next=buf.replay(s,run),expected=structuredClone(run);
replayRealmMotion(s,expected,[[1,0,160]]);
assert.deepEqual(next,expected,'forward rebase replays only unacknowledged input');
assert.equal(p.stamina,28,'display never charges stamina on the authoritative actor');
console.log('PASS sprint reconciliation: exhausted forward motion survives late acknowledgements, stalls hold, rest converges, and authoritative motion stays unchanged.');
