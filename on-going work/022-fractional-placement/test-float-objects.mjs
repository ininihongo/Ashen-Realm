import assert from 'node:assert/strict';
import {createRealm,enableDirector,enableSlowerClock,reveal,blocked,applyRealm,inspectSeedPlacement} from './public/realms/sim.mjs';
import {enableWildernessGrowth,enableFloatObjects,resourcePosition,resourceNodeAt,baseNode,realmDayLength,cellKey,placementWallRun,wallBlocks,annexWorld} from './public/realms/world.mjs';
const same=(a,b)=>Math.abs(a-b)<1e-9;
function make(seed=193,modern=true){
 const s=createRealm(seed,5);enableDirector(s);enableSlowerClock(s);enableWildernessGrowth(s);
 if(modern)enableFloatObjects(s);
 s.localDialogue=true;
 for(let y=-5;y<8;y++)for(let x=-5;x<8;x++)s.nodes[cellKey(x,y)]={kind:'clear'};
 const p=s.players[2];p.pack={seed:2,stone:2,ballista:1};Object.assign(p,{x:3.54,y:1.65});reveal(s,p);
 return {s,p};
}
function ok(s,a){const r=applyRealm(s,2,a);assert(r.ok,r.message);return r;}
{
 const {s,p}=make();
 let untouched;
 for(let x=8;x<80&&!untouched;x++)for(let y=-10;y<11;y++)if(baseNode(s,x,y)){untouched={x,y};break;}
 assert(untouched);const {x,y}=untouched,q=resourceNodeAt(s,x,y,{raw:true});
 assert(q.x>x&&q.x<x+1&&q.y>y&&q.y<y+1);
 assert(q.x!==x+.5||q.y!==y+.5);
 assert.deepEqual(q,resourceNodeAt(structuredClone(s),x,y,{raw:true}));
 const legacy={kind:'tree',amount:4,cap:4};s.nodes['7,2']=legacy;
 assert.deepEqual(resourcePosition(s,7,2),{x:7.5,y:2.5});assert(!enableFloatObjects(s));
 const point={x:4.043,y:1.72};assert(inspectSeedPlacement(s,p,point.x,point.y).ok);
 ok(s,{action:'plant',...point});
 assert.equal(p.pack.seed,1);assert.deepEqual(resourcePosition(s,4,1),point);
 assert(!applyRealm(s,2,{action:'plant',x:4.83,y:1.25}).ok);
 s.time+=realmDayLength(s)*7;
 const tree=resourceNodeAt(s,4,1);assert.equal(tree.kind,'tree');assert.deepEqual([tree.x,tree.y],[point.x,point.y]);
 assert(blocked(s,3.96,1.72),'the trunk collides across a tile boundary');
 assert(!blocked(s,4.5,1.5),'the centre of the tile does not contain a phantom trunk');
 p.x=2.4;p.y=1.72; // Near the trunk, but not within range of the tile centre.
 for(let i=0;i<tree.amount;i++)ok(s,{action:'gather',target:'4,1',mode:'cut'});
 const stump=resourceNodeAt(s,4,1);assert.equal(stump.kind,'stump');assert.deepEqual([stump.x,stump.y],[point.x,point.y]);
 assert.deepEqual(resourcePosition(structuredClone(s),4,1),point);
 s.time+=realmDayLength(s)*7;assert.equal(resourceNodeAt(s,4,1).kind,'tree');
}
{
 const {s,p}=make(),coords={x:4.31,y:2.22};
 ok(s,{action:'drop',item:'stone',qty:1,...coords});const d=Object.values(s.drops)[0];
 assert.deepEqual([d.x,d.y],[coords.x,coords.y]);assert.equal(p.pack.stone,1);
 let result=applyRealm(s,2,{action:'drop',item:'stone',x:100,y:200});assert(!result.ok);assert.equal(p.pack.stone,1);
 ok(s,{action:'deploy',x:4.69,y:1.17});const b=Object.values(s.ballistae)[0];assert.deepEqual([b.x,b.y],[4.69,1.17]);
 assert(!p.pack.ballista);
}
{
 const {s}=make();const a={x:1.18,y:2.22},b={x:5.34,y:4.83};
 const run=placementWallRun(s,a,b);assert(run.length>=2);
 assert.deepEqual(run[0].a,a);assert.deepEqual(run.at(-1).b,b);
 const wall=run[0];s.walls[wall.id]={...wall,kind:'stone'};s.movedWalls=true;
 assert(wallBlocks(s,wall.x,wall.y));assert(!wallBlocks(s,wall.x,wall.y+.72));
 const connected=placementWallRun(s,{x:a.x+.12,y:a.y+.1},{x:-1.24,y:1.8});
 assert.deepEqual(connected[0].a,a);
 s.nodes['4,1']={kind:'bush',cap:4,amount:4,offsetU:.043,offsetV:.72};
 const {s:host}=make(194);host.players[2].vision={};reveal(host,host.players[2]);
 const transfer=annexWorld(host,s);assert(transfer.ok,transfer.message);
 const imported=Object.values(host.walls).find(w=>w.id.startsWith('f:'));
 assert(imported&&wallBlocks(host,imported.x,imported.y));
 const atlas=host.atlas.at(-1),pt=resourcePosition(host,4+atlas.dx,1+atlas.dy);
 assert(same(pt.x,4.043+atlas.dx)&&same(pt.y,1.72+atlas.dy));
}
{
 const {s,p}=make();const f={id:'flag',flag:'flag',type:'flag',owner:2,x:-1.6,y:-1.8,hp:100,radius:.7};
 s.buildings.flag=f;
 for(let y=-1;y<=0;y++)for(let x=-1;x<=0;x++)s.claims[cellKey(x,y)]='flag';
 p.x=-.4;p.y=-.3;
 const endpoints={sx:.29,sy:1.19,x:2.83,y:2.04};
 ok(s,{action:'wall',flag:'flag',kind:'stone',...endpoints});
 const j=Object.values(s.roadJobs).find(r=>r.project==='wall');
 assert.deepEqual(j.tiles[0].a,{x:endpoints.sx,y:endpoints.sy});assert.deepEqual(j.tiles.at(-1).b,{x:endpoints.x,y:endpoints.y});
 const points=[{x:-5.77,y:-4.67},{x:-2.13,y:-4.48},{x:-2.18,y:-1.25},{x:-5.28,y:-1.38}];
 ok(s,{action:'marketZone',flag:'flag',points});assert.deepEqual(f.marketZone.points,points);
}
console.log('PASS: generated scatter, exact planting and drops, actual collision/reach, stock and regrowth positions, diagonal connected walls and world transfer.');
