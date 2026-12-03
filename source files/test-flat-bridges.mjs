import assert from 'node:assert/strict';
import {createRealm,enableDirector,enableRetribution,predictRealmStep} from './public/realms/sim.mjs';
import {groundHeight,roadBridgeAt,roadSurfaceHeight,addRoadLink,cellKey,gradeAllows} from './public/realms/world.mjs';
import {bridgeRenderCell,reliefTravelHeight} from './public/realms/terrain3d.mjs';
function points(kind,diagonal){
 const s=createRealm(123,5);enableDirector(s);s.localDialogue=true;assert(enableRetribution(s));
 const path=Array.from({length:7},(_,i)=>({x:i-3,y:diagonal?i-3:0}));
 s.tileEarth={};s.roadBridges={};s.voxelWater={};
 for(let x=-8;x<=8;x++)for(let y=-8;y<=8;y++){
  const k=cellKey(x,y),wet=x>=-1&&x<=1;
  s.tileEarth[k]=Math.round(10*((wet?-1.5-.37*(x+1):x<0?1.18:1.42)-groundHeight(s,x+.5,y+.5)));
  s.nodes[k]={kind:'clear'};
 }
 for(const [i,o] of path.entries()){
  const k=cellKey(o.x,o.y);
  s.roads[k]=i>=2&&i<=4?kind:'dirt';
  (s.roadTypes??={})[k]='home';if(i)addRoadLink(s,path[i-1],o);
  if(i>=2&&i<=4){
   s.roadBridges[k]=[2.85,3.28,3.41][i-2];s.voxelWater[k]=14+i;
  }
 }
 s.mapRevision++;
 return {s,path,p:s.players[2]};
}
for(const kind of ['wood','stone'])for(const diagonal of [false,true]){
 const {s,path,p}=points(kind,diagonal);
 const plateaus=path.slice(2,5).map(({x,y})=>roadBridgeAt(s,x,y));
 assert(plateaus.every(q=>q.deck&&q.width>=.8));
 const height=plateaus[0].height;
 assert(plateaus.every(q=>q.height===height));
 for(const {x,y} of path.slice(2,5)){
  const b=bridgeRenderCell(s,x,y);
  assert(b.edges.every(e=>e.height===b.height),'wet half-spans are flat, including at their bank seams');
  assert.equal(roadSurfaceHeight(s,x+.5,y+.5+.19),height);
  assert(roadSurfaceHeight(s,x+.5+.06,y+.65)!==null);
  assert(Number.isFinite(reliefTravelHeight(s,x+.5,y+.69)));
 }
 // A flood and reload do not make a rebuilt bridge lift or sink.
 const flooded=structuredClone(s);flooded.voxelWater={'0,0':30};flooded.time+=60;
 assert.equal(roadBridgeAt(flooded,0,0).height,height);
 // Press a movement direction all the way across from both banks, off the center.
 for(const sign of [1,-1]){
  const base=path[sign===1?0:6];
  Object.assign(p,{x:base.x+.5,y:base.y+.67});
  for(let j=0;j<70;j++)predictRealmStep(s,p,sign,diagonal?sign:0,.05);
  assert(sign*p.x>2.5,`${kind} ${diagonal?'diagonal':'straight'} direction ${sign} crosses from a slightly off-center approach (got ${p.x},${p.y})`);
 }
 assert(!gradeAllows(s,-2.6,5.5,-.6,5.5),'nearby bank cliff remains blocked off the road');
}
console.log('PASS: wood and stone, straight and diagonal, level decks across unequal beds, both off-center approaches, flood/reload stability, and off-road cliff protection.');
