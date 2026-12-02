import assert from 'node:assert/strict';
import {applyRealm,createRealm,enableDirector,realmCustomEvent,predictRealmStep} from './public/realms/sim.mjs';
import {annexWorld,cellKey,chunkAt,groundHeight,foundationFootprint,FOUNDATION_GRADE} from './public/realms/world.mjs';
import {BUILD} from './public/realms/rules.mjs';

const eq=(a,b)=>assert(Math.abs(a-b)<1e-8,`${a} != ${b}`);
const act=(s,a)=>applyRealm(s,2,a);
const ok=(s,a)=>{const r=act(s,a);assert(r.ok,r.message);return r;};
const at=(s,x,y,inside=null)=>Object.assign(s.players[2],{x,y,inside});
const setup=seed=>{const s=createRealm(seed,3);enableDirector(s);return s;};
const shape=(s,mode,x,y)=>act(s,{action:'earth',mode,x,y});
const clear=(s)=>{for(let y=-12;y<=12;y++)for(let x=-12;x<=12;x++)s.nodes[cellKey(x,y)]={kind:'clear',ready:0};};

{
 const s=setup(123),p=s.players[2],center=[-.5,.5],adjacent=[-1.5,.5],same=[-.5,1.5],across=[.5,.5];
 const key='-1,0',chunk=cellKey(...chunkAt(...center));
 s.earth[chunk]=3; // Legacy edits and tectonics still affect the whole chunk in tenths.
 s.footpaths[key]=2;s.footpaths['-2,0']=4;s.treads={[key]:{count:23,at:0},'-2,0':{count:41,at:0}};
 const baseline=[center,adjacent,same,across].map(z=>groundHeight(s,...z));
 at(s,...center);assert(shape(s,'dig',-.99,.99).ok);
 assert.equal(p.pack.dirt,1);
 assert.equal(s.earth[chunk],3);
 assert.deepEqual(s.tileEarth,{[key]:-1});
 assert.equal(s.footpaths[key],undefined);
 assert.equal(s.treads[key],undefined);
 assert.equal(s.footpaths['-2,0'],4);
 assert(s.treads['-2,0']);
 eq(groundHeight(s,...center),baseline[0]-.1+.02);
 for(const [i,z] of [adjacent,same,across].entries())eq(groundHeight(s,...z),baseline[i+1]);
 eq(groundHeight(JSON.parse(JSON.stringify(s)),...center),groundHeight(s,...center));
 assert.equal(s.director.journal.at(-1).tile,key);
 assert(!shape(s,'dig',200,200).ok);assert(!shape(s,'level',...center).ok);
 assert(shape(s,'fill',...center).ok);assert.deepEqual(s.tileEarth,{});assert.equal(p.pack.dirt,undefined);
 assert(!shape(s,'fill',...center).ok);assert.deepEqual(s.tileEarth,{});
 const before=[center,adjacent,same,across].map(z=>groundHeight(s,...z));
 assert(realmCustomEvent(s,p,'earthquake').ok);
 for(const [i,z] of [center,adjacent,same,across].entries())eq(groundHeight(s,...z),before[i]+(i<3?.1:0)+(i===1?.04:0));
}

{
 const s=setup(123);clear(s);const p=s.players[2];p.pack={wood:200,stone:200,fiber:10};
 at(s,.5,.5);ok(s,{action:'build',type:'flag',x:.5,y:.5});
 const x=4.5,y=.5,store={action:'build',type:'store',x,y};
 const small=foundationFootprint(s,x,y,BUILD.tent[2]),big=foundationFootprint(s,x,y,BUILD.store[2]);
 assert(small.tiles.length<big.tiles.length);
 assert(big.tiles.some(t=>t.x===5&&t.y===1),'store covers a diagonal corner beyond the four old height probes');
 assert(big.flat);
 at(s,5.5,1.5);
 for(let i=0;i<3;i++)assert(shape(s,'dig',5,1).ok);
 assert(foundationFootprint(s,x,y,BUILD.store[2]).range>FOUNDATION_GRADE);
 const failed=act(s,store);assert(!failed.ok);assert.match(failed.message,/full 9-tile foundation/);
 assert.equal(p.pack.wood,192);assert.equal(p.pack.stone,196);
 for(let i=0;i<3;i++)assert(shape(s,'fill',5,1).ok);
 assert(foundationFootprint(s,x,y,BUILD.store[2]).flat);
 ok(s,store);
 const pos=p.x;predictRealmStep(s,p,1,0,.015);assert(p.x>pos,'ordinary movement on re-leveled land still works');
}

{
 const s=setup(123);clear(s);const p=s.players[2];p.pack={wood:200,stone:200,fiber:10};
 at(s,.5,.5);ok(s,{action:'build',type:'flag',x:.5,y:.5});
 at(s,4.5,.5);ok(s,{action:'build',type:'tent',x:4.5,y:.5});
 const t=Object.values(s.buildings).find(b=>b.type==='tent');
 at(s,t.x,t.y,t.id);ok(s,{action:'upgrade',id:t.id});assert.equal(t.type,'hovel');
 at(s,5.5,1.5);
 for(let i=0;i<3;i++)assert(shape(s,'dig',5,1).ok);
 assert(foundationFootprint(s,t.x,t.y,BUILD.hovel[2]).flat,'the original, smaller pad remains flat');
 at(s,t.x,t.y,t.id);
 assert.match(act(s,{action:'upgrade',id:t.id}).message,/full 9-tile foundation/);
 assert.equal(t.type,'hovel');
 at(s,5.5,1.5);for(let i=0;i<3;i++)assert(shape(s,'fill',5,1).ok);
 at(s,t.x,t.y,t.id);ok(s,{action:'upgrade',id:t.id});assert.equal(t.type,'house');
}

{
 const source=setup(123),host=setup(456);
 at(source,-.5,.5);
 assert(shape(source,'dig',-1,0).ok);
 const d=annexWorld(host,source);assert(d.ok,d.message);
 const a=host.atlas[0];
 assert.equal(host.tileEarth[cellKey(-1+a.dx,a.dy)],-1);
 eq(groundHeight(host,-.5+a.dx,.5+a.dy),groundHeight(source,-.5,.5));
}
console.log('PASS: exact tile earthwork, legacy chunk geology, dirt and footprint checks, placement, upgrades, movement and charted atlas transfers.');

{
 process.env.EMBER_SELFTEST='1';
 const {handler,DB}=await import('./worker/preview.mjs');
 const command=(a)=>handler.fetch(new Request('https://test.example/api/realms',{
  method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(a)
 }),{DB,ASHEN_SELF_HOSTED:true}).then(x=>x.json());
 const now=Date.now;Date.now=()=>60000;
 try{
 const create=await command({action:'create'});
 assert(create.ok,create.error);
 const dig=await command({action:'earth',mode:'dig',x:-1,y:0,key:create.key,revision:create.revision});
 assert(dig.result?.ok,dig.result?.message??dig.error);
 assert.deepEqual(dig.patch.maps.tileEarth,{put:{'-1,0':-1},del:[]});
 assert(!dig.patch.maps.earth,'a hand dug tile is not a tectonic update');
 const fill=await command({action:'earth',mode:'fill',x:-1,y:0,key:create.key,revision:dig.revision});
 assert(fill.result?.ok,fill.result?.message??fill.error);
 assert.deepEqual(fill.patch.maps.tileEarth,{put:{},del:['-1,0']});
 console.log('PASS: local-host multiplayer transport sends only the changed terrain tile, including removal when leveled.');
 }finally{Date.now=now;}
}
