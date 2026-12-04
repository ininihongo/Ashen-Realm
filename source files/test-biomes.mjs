import assert from 'node:assert/strict';
import {createRealm,enableDirector,applyRealm} from './public/realms/sim.mjs';
import {terrain,groundHeight,resourceAt,resourceNodeAt,realmBiomeAt,REALM_BIOMES,REALM_FLORA,realmClimate} from './public/realms/world.mjs';
import {REALM_FORAGE} from './public/realms/industry.mjs';
import {addLandscapeModel} from './public/realms/assets3d.mjs';
import {makeGroundShading} from './public/realms/render.mjs';
const legacy=createRealm(1234,5),s=structuredClone(legacy);
s.biomeEcology=1;const p=s.players[2];const herbs={},regions=new Set();
for(let y=-1600;y<=1600;y+=11)for(let x=-1600;x<=1600;x+=11){
 const geo=terrain(s,x,y),biome=realmBiomeAt(s,x,y,geo);
 assert.equal(geo,terrain(legacy,x,y));
 if((x+y)%160===0)assert.equal(groundHeight(s,x,y),groundHeight(legacy,x,y));
 const type=resourceAt(s,x,y);assert.equal(type,resourceAt(legacy,x,y));
 regions.add(biome);
 if(type==='bush'||type==='tree'){
  const node=resourceNodeAt(s,x,y,{raw:true}),raw=resourceNodeAt(legacy,x,y,{raw:true});
  const {species,...same}=node;assert.deepEqual(same,raw);
  const profile=REALM_BIOMES[biome];
  if(type==='tree')assert.ok(profile.trees.includes(species));
  if(type==='bush'){assert.equal(species,profile.shrub);herbs[species]??={x,y};}
 }
}
assert.deepEqual(Object.keys(herbs).sort(),Object.keys(REALM_FORAGE).sort());
assert.ok(regions.has('meadow')&&regions.has('montane')&&regions.has('riparian')&&regions.has('woodland'));
assert.equal(realmBiomeAt(legacy,1,1),null);
function setPatch(species,x=3,y=2){
 s.nodes[x+','+y]={kind:'bush',amount:3,cap:4,fiberReserve:1,growAt:s.time+70,species};
 Object.assign(p,{x:x-.2,y:y+.5,aimX:1,aimY:0});
}
const gather={action:'gather',target:'3,2'};
setPatch('huckleberry');
assert(applyRealm(s,2,gather).ok);assert.equal(p.pack.huckleberry,1);
assert(applyRealm(s,2,gather).ok);assert.equal(p.pack.huckleberry,2);
assert.equal(resourceNodeAt(s,3,2).food,0);
assert(applyRealm(s,2,gather).ok);assert.equal(p.pack.fiber,4);
assert.equal(resourceAt(s,3,2),'clear');
p.food=35;
assert(applyRealm(s,2,{action:'eat',item:'huckleberry'}).ok);assert(p.food>35);
assert.equal(p.pack.huckleberry,1);
assert(applyRealm(s,2,{action:'packForage',item:'huckleberry'}).ok);
assert.equal(p.pack.huckleberry,undefined);assert.equal(p.pack.food,6);
assert(!applyRealm(s,2,{action:'packForage',item:'huckleberry'}).ok);
setPatch('blackberry');
assert(applyRealm(s,2,gather).ok);assert.equal(p.pack.blackberry,1);
enableDirector(s);
s.known.trade={stock:{gold:25}};s.director.towns.trade={flag:'v'};
s.buildings.market={id:'market',type:'market',hp:100,flag:'v'};
p.inside='market';const gold=p.pack.gold;
const trade=applyRealm(s,2,{action:'shopCheckout',id:'trade',draft:{buy:{},sell:{blackberry:1}},quote:{buy:{},sell:{blackberry:2}}});
assert(trade.ok,trade.message);assert.equal(s.known.trade.stock.blackberry,1);assert.equal(p.pack.gold,gold+2);
delete p.inside;
s.nodes['3,2']={kind:'tree',species:'spruce',amount:1,cap:5,growAt:s.time+70};
assert(applyRealm(s,2,{...gather,mode:'cut'}).ok);
const load=JSON.parse(JSON.stringify(s));
assert.equal(load.nodes['3,2'].species,'spruce');
load.time=load.nodes['3,2'].ready+.1;
assert.equal(resourceNodeAt(load,3,2).species,'spruce');
assert.equal(resourceNodeAt(load,3,2).kind,'tree');
const shade=makeGroundShading(s,realmClimate(s)),oldShade=makeGroundShading(legacy,realmClimate(legacy));
assert.notDeepEqual(shade(2,2),oldShade(2,2));
function mesh(k,plant,fruit=true){
 const rows=[],sink={tri(...a){rows.push(a);},quad(...a){rows.push(a);}};
 addLandscapeModel(sink,k,0,0,0,.5,{index:1},1,REALM_FLORA[plant],fruit);
 return rows;
}
assert.notDeepEqual(mesh('tree','spruce'),mesh('tree','willow'));
assert.notDeepEqual(mesh('tree','oak'),mesh('tree','birch'));
assert.notDeepEqual(mesh('bush','blackberry'),mesh('bush','huckleberry'));
assert(mesh('bush','salmonberry',false).length<mesh('bush','salmonberry').length);
console.log('PASS: deterministic regional plants and forage, stationary legacy geography, conserving harvest/eat/pantry/trade, save-stable stump species, and distinct terrain/plant rendering.');
