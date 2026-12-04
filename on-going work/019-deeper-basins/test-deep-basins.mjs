import assert from 'node:assert/strict';
import {createRealm,enableDirector,enableRetribution} from './public/realms/sim.mjs';
import {enableOceanCycle,prepareRiverChunk} from './public/realms/hydrology.mjs';
import {terrain,groundHeight,elevation,tideLevel,waterSurfaceLevel,marineWaterAt,annexWorld,cellKey,chunkAt} from './public/realms/world.mjs';
import {waterRenderHead,waterDiamond,reliefVertical} from './public/realms/terrain3d.mjs';
const s=createRealm(123,5),old=structuredClone(s);delete old.basinRelief;
const ground=(w,x,y)=>groundHeight(w,x+.5,y+.5);
assert.equal(s.basinRelief,1);
assert(ground(old,2,4)-ground(s,2,4)>.65, "natural spring pools also sit below the surrounding land");
let rivers=0,sea=0,land=0,coastShallow=0,sampleRiver,sampleOcean;
for(let y=-4500;y<4500;y+=19)for(let x=-4500;x<4500;x+=19){
 const type=terrain(s,x+.5,y+.5),h=ground(s,x,y),l=ground(old,x,y);
 if(type==='river'){
  assert(l-h>.76,JSON.stringify({x,y,l,h}));rivers++;
  if(!sampleRiver&&terrain(s,x,y)===type)sampleRiver=[x,y];
 }else if(type==='ocean'&&l<-.68){
  assert(l-h>2.5);sea++;if(!sampleOcean&&terrain(s,x,y)===type)sampleOcean=[x,y];
 }else if(type==='ocean'&&l>-.07&&l<=0){
  assert(l-h<.09);coastShallow++;
 }else if(type==='forest'||type==='grass'){
  if(h===l)land++;
 }
}
assert(rivers>100&&sea>100&&coastShallow>10&&land>100,JSON.stringify({rivers,sea,coastShallow,land}));
assert.deepEqual([...Array(11)].map((_,i)=>ground(s,i-5,0)),[...Array(11)].map((_,i)=>ground(old,i-5,0)));
const [ox,oy]=sampleOcean,[rx,ry]=sampleRiver;
assert(marineWaterAt(s,ox,oy));
assert.equal(waterSurfaceLevel(s,ox,oy),tideLevel(s));
assert.equal(waterSurfaceLevel(old,ox,oy),tideLevel(old));
const unmodified=ground(old,rx,ry),preserved=ground(s,rx,ry);
enableDirector(s);s.localDialogue=true;enableRetribution(s);
assert.equal(ground(s,rx,ry),preserved,'geology uses the same basin profile');
const saved=JSON.parse(JSON.stringify(s));assert.equal(ground(saved,rx,ry),preserved);
const legacy=JSON.parse(JSON.stringify(old));assert.equal(ground(legacy,rx,ry),unmodified);
enableOceanCycle(s);
prepareRiverChunk(s,...chunkAt(rx,ry));
assert(s.voxelWater[cellKey(rx,ry)]>=2);
assert.equal(s.waterCycle.taken,Object.values(s.voxelWater).reduce((a,b)=>a+b,0));
assert(waterSurfaceLevel(s,rx,ry)<unmodified-.45);
const annexHost=createRealm(44,5);
Object.assign(saved.players[2],{x:rx+.5,y:ry+.5,vision:{}});
const app=annexWorld(annexHost,saved);assert(app.ok,app.message);
const a=annexHost.atlas[0];assert.equal(a.basinRelief,1);
assert(Math.abs(ground(annexHost,rx+a.dx,ry+a.dy)-preserved)<1e-7);
const z=ground(s,0,0);
s.voxelWater['0,0']=1;
s.waterMotion={'0,0':{crest:.39},'1,0':{crest:.39}};
assert(waterRenderHead(s,0,0)-z<.18,'thin film does not turn into a tall wave');
assert.equal(waterRenderHead(s,1,0),null,'a dry tile cannot render a crest');
assert.equal(waterDiamond(s,0,0)[4][2],waterRenderHead(s,0,0)*reliefVertical(s),'no fake crest added to each tile');
console.log('PASS: deeper river and ocean beds, gentle shoreline/unchanged tide, start clearing, finite ocean-fed water, old saves, new saves, annexes, and shallow-film rendering.');
