import assert from 'node:assert/strict';
import {createRealm,enableDirector,advanceRealm,applyRealm,inspectStructurePlacement,inspectRoadPlacement} from './public/realms/sim.mjs';
import {addRoadLink,annexWorld,cellKey,existingRoads,groundHeight,nearSites,roadAt,roadBridgeAt,roadSurfaceHeight,setRealmOptions,terrain,waterSurfaceLevel,wetPlacementFootprint,wetPlacementTile} from './public/realms/world.mjs';

const run=(s,args)=>applyRealm(s,2,args);
function realm(){
 const s=createRealm(123,5);enableDirector(s);setRealmOptions(s,{weatherIntensity:0,hazards:0,voxelDynamics:0,foundationTilt:.8});
 for(let y=-10;y<=10;y++)for(let x=-10;x<=10;x++)s.nodes[cellKey(x,y)]={kind:'clear'};
 return s;
}
function flag(s){
 const b=s.buildings.f={id:'f',x:.5,y:-3.5,type:'flag',radius:.72,flag:'f',owner:2,hp:100,stock:{}};
 for(let y=-1;y<=0;y++)for(let x=-1;x<=0;x++)s.claims[cellKey(x,y)]='f';
 Object.assign(s.players[2],{x:.5,y:-2.5,pack:{wood:60,stone:60,fiber:20,seed:3,ballista:1}});return b;
}
{
 const s=realm(),b=flag(s),p=s.players[2];Object.assign(p,{x:3.5,y:.5});
 // The center is dry; water only grazes the outer corner of the footprint.
 s.voxelWater={'4,1':2};
 assert(!wetPlacementTile(s,3,0));
 assert(wetPlacementFootprint(s,3.5,.5,1.1));
 const cash=structuredClone(p.pack);
 assert.match(inspectStructurePlacement(s,p,'store',3.5,.5).reason,/dry land/);
 assert(!run(s,{action:'build',type:'store',x:3.5,y:.5}).ok);
 assert.deepEqual(p.pack,cash);
 Object.assign(p,{x:3.7,y:1.5});
 assert(!run(s,{action:'deploy'}).ok,'actual emplacement footprint touches water even though the hero stays dry');
 Object.assign(p,{x:4.5,y:1.5});
 assert(!run(s,{action:'drop',item:'wood'}).ok);
 assert(!run(s,{action:'plant',x:4,y:1}).ok);
 assert.deepEqual(p.pack,cash,'rejected placements do not consume inventory');
 assert(!Object.keys(s.drops).length);
 const wall={action:'wall',flag:b.id,kind:'wood',sx:4,sy:0,x:4,y:2};
 assert(!run(s,wall).ok,'walls cannot straddle a wet tile boundary');
}
{
 const s=realm(),b=flag(s),p=s.players[2],store=s.buildings.store={id:'store',x:-2.5,y:-4.5,type:'store',flag:'f',radius:1.2,hp:100,stock:{wood:60,stone:60}};
 // A player can order either material across deep freshwater. A dirt road
 // cannot be ordered here, and neither bridge can end over the water.
 s.voxelWater={'2,2':13,'3,2':11};s.tileEarth={'2,2':-4,'3,2':-4};
 const order={action:'road',flag:b.id,kind:'stone',tier:'town',sx:.5,sy:2.5,x:5.5,y:2.5};
 assert(!inspectRoadPlacement(s,p,{...order,kind:'dirt'}).ok);
 assert(!inspectRoadPlacement(s,p,{...order,x:3.5}).ok);
 assert(inspectRoadPlacement(s,p,{...order,kind:'wood'}).ok);
 assert(run(s,order).ok);
 const job=Object.values(s.roadJobs)[0];
 assert.equal(job.tiles.filter(t=>Number.isFinite(t.bridgeZ)).length,2);
 assert(job.tiles[2].bridgeZ>waterSurfaceLevel(s,2,2));
 // Provide a resident and let the normal work scheduler pay and lay the actual route.
 const builder=s.people.work={id:'work',x:.5,y:2.5,flag:'f',hp:100,pack:{},quality:{},mode:'resident',home:null,
  settled:true,mealUntil:1e8,task:null,workAt:0};
 for(let i=0;i<1600&&job.phase!=='complete';i++){advanceRealm(s,.25,[]);}
 assert.equal(job.phase,'complete','actual construction completes using the stone from storage');
 assert.equal(store.stock.stone,60-job.tiles.length);
 const a=roadBridgeAt(s,2,2),c=roadBridgeAt(s,3,2);
 assert(a?.deck&&c?.deck&&a.kind==='stone');
 assert(a.height>waterSurfaceLevel(s,2,2),'commissioned deck clears actual pool, not only the floor');
 assert.equal(a.edges.find(e=>e.dx===1&&e.dy===0).height,c.edges.find(e=>e.dx===-1&&e.dy===0).height);
 assert(Math.abs(roadSurfaceHeight(s,2.999999,2.5)-roadSurfaceHeight(s,3.000001,2.5))<.001);
 assert(roadBridgeAt(s,1,2)&&!roadBridgeAt(s,1,2).deck,'first dry tile connects by a ramp');
 const same=structuredClone(s);
 assert.deepEqual(roadBridgeAt(same,2,2),a);
 const host=realm();const result=annexWorld(host,same);assert(result.ok,result.message);
 assert.equal(roadBridgeAt(host,2+result.offset.x,2+result.offset.y)?.kind,'stone');
}
{
 const s=realm(),site=nearSites(s,0,0,175).find(t=>t.kind==='town'||t.kind==='city');
 // The charted town center becomes flooded before it materializes.
 const x=Math.floor(site.x),y=Math.floor(site.y);
 s.voxelWater={[cellKey(x,y)]:9,[cellKey(x+1,y)]:6,[cellKey(x,y+1)]:6};
 Object.assign(s.players[2],{x:site.x,y:site.y});
 advanceRealm(s,.3,[2]);
 const center=s.director.towns[site.id];assert(center?.flag,'a flooded charted center still finds a dry town site');
 assert(center.x!==site.x||center.y!==site.y);
 for(const b of Object.values(s.buildings).filter(b=>b.generated))
  assert(!wetPlacementFootprint(s,b.x,b.y,b.radius*1.09+.05),b.id+' rejects wet foundation corners');
 const map=createRealm(456,5);enableDirector(map);
 for(const [u,v,material] of [[88,3,'wood'],[154,188,'stone']]){
  assert.equal(terrain(map,u,v),'river');
  assert.equal(roadAt(map,u,v),material);
  assert(roadBridgeAt(map,u,v)?.deck,'ordinary procedural roads gain raised crossings without a saved bridge order');
 }
}
console.log('PASS: whole dry footprints and placement, rejected resources and gear kept, wood/stone road planning, completed raised stone span, dry landings and atlas/reload, wet towns shifted to dry foundations.');
