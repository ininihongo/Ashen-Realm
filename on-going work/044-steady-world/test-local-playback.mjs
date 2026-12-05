import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=resolve(process.argv[2]),load=f=>import(pathToFileURL(resolve(root,f)));
const {createRealmPlayback,realmActorAtPair,realmActorSamples}=await load('motion.mjs');
const {createGroundChunks}=await load('render3d.mjs');
const {realmClimate}=await load('world.mjs');
const {createRealm}=await load('sim.mjs');
const born={x:10,y:4,inside:null,houseHeight:0},moved={...born,x:11},now={...born,x:16};
const empty={time:1,actors:new Map()},a={time:2,actors:new Map([['chief',born]])},b={time:3,actors:new Map([['chief',moved]])};
assert.equal(realmActorAtPair('chief',empty,empty,[empty,a,b],0,now),born,'rendering an entering chief cannot jump ahead to the current packet');
assert.equal(realmActorAtPair('chief',empty,a,[empty,a,b],.5,now),born);
assert.equal(realmActorAtPair('chief',a,b,[empty,a,b],.5,now).x,10.5);
const play=createRealmPlayback(.3);
const gaps=[100,114,180,80,370,90,138,250,130,200,145,135];
let ti=0,arrival=0,latest=0,prev=0,stall=0,frames=0;
play.sample(0,0);play.read(0,0);
for(let wall=16;wall<7000;wall+=16){
 if(wall>=arrival+gaps[ti%gaps.length]){arrival=wall;latest=wall*.0003;play.sample(latest,wall);ti++;}
 const at=play.read(wall,latest,.1);
 assert(at>=prev && at<=latest+1e-9);
 if(wall>900){frames++;if(at-prev<1e-8)stall++;}
 prev=at;
}
assert(stall<frames*.025,`too many stuck presentation frames: ${stall}/${frames}`);
const s=createRealm(708744,5),p=s.players[2],c=realmClimate(s);
s.foes.near={id:'near',x:1,y:3,hp:88};
s.foes.far={id:'far',x:430,y:500,hp:74};
const view={x:0,y:0,w:900,h:600,scale:24};
assert(realmActorSamples(s,view,p).has('near'));
assert(!realmActorSamples(s,view,p).has('far'));assert.equal(s.foes.far.hp,74);
p.vision={'0,0':Array(16).fill(65535),'26,31':Array(16).fill(65535)};
const draw=createGroundChunks(),near=draw(s,p,{x:8,y:8,r:6},c);
assert(near.resident.has('0,0'));
const other=draw(s,p,{x:424,y:504,r:6},c);
assert(!other.resident.has('0,0'),'far ground geometry is evicted rather than merely not drawn');
assert(p.vision['0,0']&&p.vision['26,31']);assert.equal(s.foes.far.hp,74);
console.log('PASS: history playback stays monotonic through jitter, new actors do not snap backward, and distant render caches unload without deleting sim or explored data.');
