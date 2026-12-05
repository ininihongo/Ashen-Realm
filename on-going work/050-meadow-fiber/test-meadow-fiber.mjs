import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const load=name=>import(pathToFileURL(resolve(process.argv[2],name+'.mjs')));
const {createRealm,enableDirector,applyRealm,advanceRealm}=await load('sim');
const {GRASS_FLOOD_TIME,DAY,cellKey,baseNode,terrain,nodeAt,resourceNodeAt,updateMeadowGrass}=await load('world');
const {placeLooseWater}=await load('voxels');
const {addLandscapeModel}=await load('assets3d');
const {regionMapStamp}=await load('terrain3d');
const world=createRealm(209191,6);enableDirector(world,{combat:true});
Object.assign(world.options??={},{voxelDynamics:0,raidFrequency:0,worldEvents:0,visitorRate:0});
world.time=72;
const dry=[];
let ocean=0,priorNodes=0;
for(let y=-34;y<34;y++)for(let x=-34;x<34;x++){
 const node=resourceNodeAt(world,x,y),old=baseNode(world,x,y);
 if(old&&node) {
  priorNodes++;assert.notEqual(node.kind,'grass','does not take another resource slot');
 }
 if(terrain(world,x,y)==='ocean'||terrain(world,x,y)==='river'){
  ocean++;assert.notEqual(node?.kind,'grass');
 }
 if(node?.kind==='grass')dry.push({x,y,key:cellKey(x,y),node});
}
assert(dry.length>=13&&ocean&&priorNodes,'seed has exposed and wet terrain as well as other resources');
const [first,path,road,brief,long,oldWater,cutFlood]=dry;
const p=world.players[2],use=q=>{
 p.x=q.x+.5;p.y=q.y+.5;p.inside=null;
 return applyRealm(world,2,{action:'gather',target:q.key});
};
const fiber=p.pack.fiber??0;
const harvestStamp={};
assert(use(first).ok);assert.equal(p.pack.fiber,fiber+1);
const cut=resourceNodeAt(world,first.x,first.y);
assert.equal(cut.amount,cut.cap-1);
world.time+=2*DAY+.01;
assert.equal(resourceNodeAt(world,first.x,first.y).amount,first.node.cap,'partial harvest still regrows');
const before=regionMapStamp(harvestStamp,world,p,-40,-40,40,40);
for(let i=0;i<first.node.cap;i++){assert(use(first).ok);assert.equal(p.pack.fiber,fiber+i+2);}
assert.deepEqual(world.nodes[first.key],{kind:'clear',ready:0});
assert(!use(first).ok);
assert.equal(nodeAt(world,first.x,first.y),'clear');
assert.equal(resourceNodeAt(world,first.x,first.y),null);
assert.notEqual(before,regionMapStamp(harvestStamp,world,p,-40,-40,40,40),'final harvest invalidates cached geometry');
const recovered=JSON.parse(JSON.stringify(world));
recovered.time+=4*DAY;updateMeadowGrass(recovered);
assert.equal(resourceNodeAt(recovered,first.x,first.y),null,'cleared grass stays gone after time and reload');
const legacy=JSON.parse(JSON.stringify(world)),[freshZero,oldRegrown]=dry.slice(7,9);
assert(freshZero&&oldRegrown);delete legacy.grassClearVersion;
legacy.nodes[freshZero.key]={kind:'grass',cap:3,amount:0,growthStart:legacy.time,growthEnd:legacy.time+2*DAY};
legacy.nodes[oldRegrown.key]={kind:'grass',cap:3,amount:0,growthStart:legacy.time-3*DAY,growthEnd:legacy.time-DAY};
updateMeadowGrass(legacy);
assert.equal(nodeAt(legacy,freshZero.x,freshZero.y),'clear');
assert.equal(resourceNodeAt(legacy,oldRegrown.x,oldRegrown.y).amount,3,'legacy grass that already recovered is preserved');
world.footpaths[path.key]=1;
assert.equal(nodeAt(world,path.x,path.y),null);assert(!use(path).ok);
world.roads[road.key]='stone';world.roadTypes[road.key]='town';
assert.equal(nodeAt(world,road.x,road.y),null);assert.equal(resourceNodeAt(world,road.x,road.y,{raw:true}),null);assert(!use(road).ok);
const stamp={};
const beforehand=regionMapStamp(stamp,world,p,-40,-40,40,40);
assert(placeLooseWater(world,brief.x,brief.y,1,false));
assert.equal(nodeAt(world,brief.x,brief.y),null);assert(!use(brief).ok);
assert.equal(p.pack.fiber,fiber+first.node.cap+1);
assert.notEqual(beforehand,regionMapStamp(stamp,world,p,-40,-40,40,40),'only affected map geometry invalidates');
world.time+=GRASS_FLOOD_TIME*.65;updateMeadowGrass(world);
assert(placeLooseWater(world,brief.x,brief.y,-1,false));
assert.equal(nodeAt(world,brief.x,brief.y),'grass','a short flood is reversible');
assert(placeLooseWater(world,brief.x,brief.y,1,false));
world.time+=GRASS_FLOOD_TIME*.65;updateMeadowGrass(world);
assert.notEqual(world.nodes[brief.key]?.kind,'clear','new flood does not add the previous wet spell');
assert(placeLooseWater(world,long.x,long.y,2,false));
assert(use(cutFlood).ok);assert(placeLooseWater(world,cutFlood.x,cutFlood.y,1,false));
const saved=JSON.parse(JSON.stringify(world));
advanceRealm(saved,GRASS_FLOOD_TIME+1,[]);
assert.equal(saved.nodes[long.key].kind,'clear','continuous inundation kills roots after save/reload');
assert.equal(saved.nodes[cutFlood.key].kind,'clear','flood also kills roots of cut grass');
assert(placeLooseWater(saved,long.x,long.y,-2,false));saved.time+=3*DAY;updateMeadowGrass(saved);
assert.equal(nodeAt(saved,long.x,long.y),'clear','dead roots do not grow back once drained');
saved.voxelWater[oldWater.key]=3;saved.time+=12;updateMeadowGrass(saved);
assert(Number.isFinite(saved.grassFlood[oldWater.key]),'pre-existing flooded tile is reconciled');
assert.equal(saved.voxelWater[oldWater.key],3,'grass never changes water volume');
const tris=[];addLandscapeModel({tri:(...v)=>tris.push(v)},'grass',0,0,0,.52,{index:0},1,null,false,null,2);
assert(tris.length>=4&&tris.every(t=>t[2][2]>.12),'rendered clump has 3D blade geometry');
console.log('PASS: hand-gathered fiber, permanent clearing at zero, partial regrowth, compatible old saves, road and footpath clearance, no submerged harvest, repeated short floods, persisted flood death and 3D grass.');
