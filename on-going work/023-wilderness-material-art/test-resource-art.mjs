import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {sculptResource,sculptBundle,resourceBundle,drawResourceSprite} from './public/realms/resource-art.mjs';
import {REALM_FLORA} from './public/realms/world.mjs';
function mesh(){
 const faces=[];
 return {faces,tri(a,b,d,c){
  assert([...a,...b,...d].every(Number.isFinite));assert.match(c,/^#[a-f0-9]{6}$/);
  faces.push([a,b,d,c]);
 }};
}
const signature=model=>createHash('sha256').update(JSON.stringify(model.faces)).digest('hex');
const sample=(kind,opts={})=>{
 const m=mesh();sculptResource(m,kind,opts.variation??.213,opts.climate,opts.plant,opts.fruit,opts.deposit,opts.detail??2);
 assert(m.faces.length>18&&m.faces.length<1800,kind+' '+m.faces.length);
 return m;
};
const crowns=['oak','birch','aspen','alder','willow','spruce'],shrubs=['blackberry','salmonberry','huckleberry','serviceberry','wildgrain'];
assert.equal(new Set(crowns.map(k=>signature(sample('tree',{plant:REALM_FLORA[k]})))).size,crowns.length);
assert.equal(new Set(shrubs.map(k=>signature(sample('bush',{plant:REALM_FLORA[k]})))).size,shrubs.length);
for(const k of shrubs)assert(sample('bush',{plant:REALM_FLORA[k]}).faces.length>sample('bush',{plant:REALM_FLORA[k],fruit:false}).faces.length,k);
for(const k of crowns){
 const opts={plant:REALM_FLORA[k]};const warm=sample('tree',opts);
 assert.equal(signature(warm),signature(sample('tree',opts)));
 assert.notEqual(signature(warm),signature(sample('tree',{...opts,variation:.742})));
 assert.notEqual(signature(warm),signature(sample('tree',{...opts,climate:{index:3,snowCover:.9}})));
 assert(sample('tree',{...opts,detail:1}).faces.length<warm.faces.length);
}
const stone=['stone','ore','gold','crystal'];
assert.equal(new Set(stone.map(deposit=>signature(sample('stone',{deposit})))).size,4);
assert.notEqual(signature(sample('spring')),signature(sample('drySpring')));
sample('stump');sample('sapling');
for(const k of ['wood','stone','ore','crystal','gold','sand','clay','dirt','ash','fiber','grain','seed','bark','hide','food','water',...shrubs.slice(0,4)]){
 assert.equal(resourceBundle({[k]:2}),k);const m=mesh();
 assert(sculptBundle(m,k,.55)&&m.faces.length>6&&m.faces.length<=240,k+':'+m.faces.length);
}
assert.equal(resourceBundle({wood:1,gold:1}),null);assert.equal(resourceBundle({constructor:1}),null);
assert(!drawResourceSprite({},'tree',0,0,35,.25,{}));
console.log('PASS: original deterministic silhouettes, colors, season/snow and fruit-stage art, material identity, raw pile art, and bounded close/medium meshes.');
