import assert from 'node:assert/strict';
import {createRealm,enableDirector,applyRealm,advanceRealm,realmCustomEvent} from './public/realms/sim.mjs';
import {cellKey,groundHeight,voxelType,waterAt,nativeWaterAt,waterSurfaceLevel,setRealmOptions,annexWorld,wallRun} from './public/realms/world.mjs';
import {wakeVoxel,writeVoxelSolid,placeLooseWater,tickVoxelTerrain} from './public/realms/voxels.mjs';
const world=()=>{const s=createRealm(123,3);enableDirector(s);return s;};
const clocks=s=>{s.time=(s.voxelFlow?.next??s.time)+.01;return tickVoxelTerrain(s);};
const amount=(s,k)=>s.tileEarth?.[k]??0;
const sum=o=>Object.values(o??{}).reduce((a,b)=>a+b,0);
const shapes=(s,x,y)=>{const p=s.players[2];Object.assign(p,{x:x+.5,y:y+.5,inside:null});return (mode,u=x,v=y)=>applyRealm(s,2,{action:'earth',mode,x:u,y:v});};
{
 const s=world(),shape=shapes(s,0,0),p=s.players[2];p.pack.water=7;
 // The basin is a genuine hole with intact rims.
 writeVoxelSolid(s,1,0,-3);
 assert(shape('pour').ok);assert.equal(p.pack.water,6);assert.equal(s.voxelWater['0,0'],1);
 const result=clocks(s);
 assert(result.water>0);assert.equal(result.solid,0,'dirt waits for the next phase');
 assert.equal(s.voxelWater['1,0'],1);assert.equal(s.voxelWater['0,0'],undefined);
 assert.equal(sum(s.voxelWater)+p.pack.water,7,'water plus carried inventory is conserved');
 const copy=JSON.parse(JSON.stringify(s));
 assert.deepEqual(clocks(copy),clocks(s));assert.deepEqual(copy.voxelWater,s.voxelWater);
 Object.assign(p,{x:1.5,y:.5});
 assert(applyRealm(s,2,{action:'gather',target:'1,0',mode:'scoop'}).ok);
 assert.equal(sum(s.voxelWater),0);assert.equal(p.pack.water,7);
}
{
 const s=world();writeVoxelSolid(s,0,0,8);wakeVoxel(s,0,0);
 const original=sum(s.tileEarth);
 for(let i=0;i<5;i++)assert.equal(clocks(s).solid,0,'solid earth stays put without a fault');
 assert.equal(amount(s,'0,0'),8);
 assert(realmCustomEvent(s,{x:.5,y:.5},'earthquake').ok);
 const next=clocks(s);assert(next.solid>0);
 assert.equal(amount(s,'0,0'),7);assert.equal(sum(s.tileEarth),original);
 for(let i=0;i<35;i++)clocks(s);
 assert(sum(s.tileEarth)===original,'slumping cannot duplicate or delete soil');
 assert.equal(clocks(s).solid,0,'cohesive banks settle to a stable slope');
}
{
 const s=world();writeVoxelSolid(s,0,0,5,'stone');wakeVoxel(s,0,0,true);
 clocks(s);assert.equal(clocks(s).solid,0);assert.equal(amount(s,'0,0'),5);
 const tall=world();writeVoxelSolid(tall,0,0,18,'stone');wakeVoxel(tall,0,0,true);
 assert.equal(voxelType(tall,0,0),'stone');const solidBefore=sum(tall.tileEarth);
 clocks(tall);assert(clocks(tall).solid>0);
 const displaced=18-amount(tall,'0,0');assert(displaced>=3&&displaced<=5);
 const destination=Object.keys(tall.voxelStrata).find(k=>k!=='0,0');assert(destination);
 assert.equal(voxelType(tall,...destination.split(',').map(Number)),'rubble');
 assert.equal(sum(tall.tileEarth),solidBefore);
 const where=destination.split(',').map(Number),dig=shapes(tall,...where);
 assert(dig('dig').ok,'rubble can be gathered back as stone');
}
{
 const s=world();writeVoxelSolid(s,16,0,-4);for(const [x,y] of [[14,0],[15,-1],[15,1]])writeVoxelSolid(s,x,y,2);s.claims['0,0']='mine';s.claims['1,0']='different';
 assert(placeLooseWater(s,15,0,1));
 const barrier=wallRun({x:16,y:0},{x:16,y:2})[0];s.walls[barrier.id]=barrier;
 clocks(s);assert.equal(s.voxelWater['16,0'],undefined,'a wall holds back the water');
 delete s.walls[barrier.id];
 clocks(s);assert.equal(s.voxelWater['16,0'],1,'water ignores a political border when the ground is open');
 assert(setRealmOptions(s,{voxelDynamics:0}).ok);
 const snapshot=JSON.stringify(s.tileEarth);assert.equal(clocks(s).solid,0);assert.equal(JSON.stringify(s.tileEarth),snapshot);
}
{
 const h=world(),s=world();const dig=shapes(s,0,0),p=s.players[2];
 assert(dig('stone').ok);assert.equal(voxelType(s,0,0),'stone');
 assert(dig('dig').ok);assert.equal(p.pack.stone,7);
 assert(dig('pour').ok);assert(dig('stone').ok);
 const accepted=annexWorld(h,s);assert(accepted.ok,accepted.message);
 const a=h.atlas[0],k=cellKey(a.dx,a.dy);
 assert.equal(h.voxelWater[k],1);assert.equal(h.voxelStrata[k]['1'],'stone');
}
{
 const s=world();const action=shapes(s,0,0);writeVoxelSolid(s,1,0,-4);
 const p=s.players[2];assert(action('pour').ok);
 advanceRealm(s,.5,[2]);
 assert(s.voxelWater['1,0']===1&&p.pack.water===4,'simulation ticks flow without clicking again');
}
{
 const s=world();setRealmOptions(s,{rainfall:0,hazards:0,worldEvents:0});
 // A controlled spring, with a fall across two local cells and a lower sink.
 s.nodes['2,4']={kind:'clear'};s.nodes['2,5']={kind:'clear'};
 s.nodes['0,0']={kind:'spring'};writeVoxelSolid(s,1,0,-2);writeVoxelSolid(s,2,0,-4);
 const before=nativeWaterAt(s,0,0),h=groundHeight(s,2.5,.5);
 for(let i=0;i<27;i++)advanceRealm(s,.30,[2]);
 assert(before>nativeWaterAt(s,0,0),'a natural spring starts running without a click');
 assert(s.voxelWater['2,0']>0,'water travels through a shallower tile into the deepest one');
 assert(waterSurfaceLevel(s,2,0)>h);
 assert.equal(sum(s.voxelWater)+(nativeWaterAt(s,0,0)),before,'spring, stream and basin preserve total units');
 assert(s.waterRevision>0,'changes are separately versioned for the water mesh');
 assert.equal(s.tileEarth['0,0'],undefined,'autonomous runoff does not wake solid erosion');
}
{
 const s=world();
 for(const k of [[0,-1],[-1,0],[0,1],[1,-1],[1,1]])writeVoxelSolid(s,...k,15,'stone');
 writeVoxelSolid(s,1,0,-5);
 placeLooseWater(s,0,0,1);
 assert.equal(clocks(s).water,0,'a lower bed does not pull water through an elevated sill');
 assert.equal(s.voxelWater['0,0'],1);
}
console.log('PASS: water obeys terrain and dams, quake-driven soil slumps and rests, unstable multi-layer stone fractures, material and water conserved, and atlas/save persistence.');

// Actual bundled HTTP route: the same host tick controls both browsers.
process.env.EMBER_SELFTEST='1';
const {handler,DB}=await import('./worker/preview.mjs');
const env={DB,ASHEN_SELF_HOSTED:true};
const owner='material-flow-owner',peer='material-flow-peer';
const real=Date.now;let now=1_830_000_000_000;Date.now=()=>now;
try{
 const req=(body,id=owner)=>handler.fetch(new Request('https://voxel-test.example/api/realms',{method:'POST',
  headers:{'content-type':'application/json','oai-authenticated-user-id':id},body:JSON.stringify(body)}),env).then(x=>x.json());
 const start=await req({action:'create'});assert(start.ok,start.error);
 const host=(action,extra={})=>req({key:start.key,action,...extra});
 const link=(await host('partyInvite',{kind:'player'})).result;assert(link.ok,link.message);
 const guest=await req({action:'partyJoin',room:link.room,token:link.token},peer);assert(guest.ok,guest.error);
 const tile=(mode,x=0,y=0)=>host('earth',{mode,x,y});
 // This clean fixture is outside a generated claim; the player can work both tiles.
 for(let i=0;i<3;i++)assert((await tile('dig',1,0)).result.ok);
 const poured=await tile('pour');assert(poured.result.ok,poured.result.message);
 assert.equal(poured.world.voxelWater['0,0'],1);
 assert(!Object.hasOwn(poured.world,'voxelFlow'),'work queue stays host-side');
 now+=500;
 const remote=await req({action:'status',room:link.room},peer);
 assert(remote.ok,remote.error);
 assert.equal(remote.world.voxelWater['1,0'],1,'a guest sees the same water after it runs downhill');
 assert.equal(remote.world.voxelWater['0,0'],undefined);
 const reading=await host('status');
 assert.equal(reading.world.voxelWater['1,0'],1,'flow persisted through a fresh read');
} finally{Date.now=real;}
console.log('PASS: portable co-op uses one persisted authoritative voxel state.');
