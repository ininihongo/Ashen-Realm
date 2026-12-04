import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const directory=process.argv[2]?pathToFileURL(process.argv[2].replace(/\/?$/,'/')):new URL('./docs/realms/',import.meta.url);
const sim=await import(new URL('sim.mjs',directory).href),world=await import(new URL('world.mjs',directory).href);
const view=await import(new URL('terrain3d.mjs',directory).href);
const {createRealm,enableDirector,enableRetribution,predictRealmStep}=sim;
const {groundHeight,trail,roadGeometryAt,roadBridgeAt,roadSurfaceHeight,addRoadLink,cellKey}=world;
const {bridgeRenderCell,bridgeSurfaceFaces}=view;
const lineDistance=(a,b,q)=>Math.abs((b.x-a.x)*(q.y-a.y)-(b.y-a.y)*(q.x-a.x))/Math.hypot(b.x-a.x,b.y-a.y);
function route(s,a,b,type='dirt',wet=()=>false){
 const path=trail(a,b);
 for(const [i,q] of path.entries()){
  const id=cellKey(q.x,q.y),water=wet(q);
  s.roads[id]=water?type:'dirt';s.roadTypes[id]='home';
  if(i)addRoadLink(s,path[i-1],q);
  if(water){
   s.roadBridges[id]=2.1;s.voxelWater[id]=16;
  }
 }
 s.mapRevision++;return path;
}
function verify(s,path){
 const a={x:path[0].x+.5,y:path[0].y+.5},b={x:path.at(-1).x+.5,y:path.at(-1).y+.5};
 const order=[...path.filter((_,i)=>i%2),...path.filter((_,i)=>i%2===0).reverse()];
 const members=new Set(path.map(q=>cellKey(q.x,q.y)));
 for(const q of order){
  const g=roadGeometryAt(s,q.x,q.y);
  assert(lineDistance(a,b,g)<1e-7,'a sloped road center remains on the chosen straight line');
  for(const edge of g.edges){
   const u=roadGeometryAt(s,q.x+edge.dx,q.y+edge.dy).edges.find(e=>e.dx===-edge.dx&&e.dy===-edge.dy);
   assert.deepEqual([edge.x,edge.y],[u.x,u.y],'half-spans share an identical midpoint');
   if(members.has(cellKey(q.x+edge.dx,q.y+edge.dy)))assert(lineDistance(a,b,edge)<1e-7);
  }
 }
 return [a,b];
}
for(const material of ['wood','stone']){
 const s=createRealm(921,5);enableDirector(s);s.localDialogue=true;assert(enableRetribution(s));
 const a={x:-7,y:-3},b={x:7,y:3},wet=q=>q.x>=-2&&q.x<=2;
 s.tileEarth={};s.roadBridges={};s.voxelWater={};
 for(let x=-14;x<=14;x++)for(let y=-12;y<=12;y++){
  const id=cellKey(x,y);
  s.tileEarth[id]=Math.round(10*((wet({x})?-1.4:.36)-groundHeight(s,x+.5,y+.5)));
  s.nodes[id]={kind:'clear'};
 }
 const path=route(s,a,b,material,wet);
 const [start,end]=verify(s,path);
 const decks=path.filter(wet);
 const height=roadBridgeAt(s,decks[0].x,decks[0].y).height;
 for(const q of decks){
  const geom=bridgeRenderCell(s,q.x,q.y);
  assert(lineDistance(start,end,geom)<1e-7);
  assert(geom.edges.every(edge=>lineDistance(start,end,edge)<1e-7&&Math.abs(geom.height-edge.height)<1e-7),'level deck and approach agree on straight seam');
  assert(bridgeSurfaceFaces(geom).length>0);
 }
 for(let t=.36;t<=.64;t+=.005){
  const x=start.x+t*(end.x-start.x),y=start.y+t*(end.y-start.y);
  assert(Math.abs(roadSurfaceHeight(s,x,y)-height)<1e-7,'the straight deck is walkable even where it overlaps a neighboring tile');
 }
 for(const sign of [1,-1]){
  const p=s.players[2],from=sign>0?start:end;
  Object.assign(p,from);
  for(let i=0;i<95;i++)predictRealmStep(s,p,sign*(end.x-start.x),sign*(end.y-start.y),.05);
  assert(sign*p.x>5,`${material} crossing works from either bank: ${p.x},${p.y}`);
 }
 verify(structuredClone(s),path);
}
{
 const s=createRealm(8462,5);enableDirector(s);
 const path=route(s,{x:101,y:-80},{x:203,y:-43});
 verify(s,path);
 const turn={x:203,y:-43};
 const next=route(s,turn,{x:203,y:-30});
 verify(s,next);
 assert.deepEqual(roadGeometryAt(s,203,-43).edges.map(e=>[e.dx,e.dy]).length,2);
 const junction=route(s,turn,{x:217,y:-43});
 const g=roadGeometryAt(s,turn.x,turn.y);
 assert.equal(g.edges.length,3,'intersection does not join unlinked parallel streets');
 assert.equal(g.x,turn.x+.5);assert.equal(g.y,turn.y+.5);
 assert(junction.length>2);
}
console.log('PASS oblique road and bridge straightness, shared seams, turn/junction preservation, physical crossings, reload');
