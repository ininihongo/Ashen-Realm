import assert from 'node:assert/strict';
import {createRealm, enableDirector, enableRetribution, applyRealm, advanceRealm, inspectRoadPlacement, inspectRoadStart, inspectStructurePlacement, workSite} from './docs/realms/sim.mjs';
import {clipRoad,roadLinePoints,sameRoadLine} from './docs/realms/road-alignment.mjs';
import {cellKey, groundHeight, setRealmOptions, roadSurfaceHeight, chunkAt, exactRoadAt, roadBridgeAt, terrain} from './docs/realms/world.mjs';
import {bridgeRenderCell,bridgeSurfaceFaces} from './docs/realms/terrain3d.mjs';
import {BUILD,structureLabor} from './docs/realms/rules.mjs';
const from={x:-3.78,y:2.21},to={x:7.46,y:5.63};
const gap=(a,b,q)=>Math.abs((b.x-a.x)*(q.y-a.y)-(b.y-a.y)*(q.x-a.x))/Math.hypot(b.x-a.x,b.y-a.y);
const testLine=(a,b,path)=>{
 const pieces=path.map(roadLinePoints);
 assert(Math.hypot(pieces[0][0].x-a.x,pieces[0][0].y-a.y)<1e-8);
 assert(Math.hypot(pieces.at(-1)[1].x-b.x,pieces.at(-1)[1].y-b.y)<1e-8);
 for(let i=0;i<pieces.length;i++){
  const [x,y]=pieces[i];assert(gap(a,b,x)<1e-8&&gap(a,b,y)<1e-8);
  if(i>0)assert(Math.hypot(x.x-pieces[i-1][1].x,x.y-pieces[i-1][1].y)<1e-8);
 }
};
testLine(from,to,clipRoad(from,to));
testLine(to,from,clipRoad(to,from));
testLine({x:-3,y:-3},{x:4,y:4},clipRoad({x:-3,y:-3},{x:4,y:4}));
const small=clipRoad({x:.15,y:.25},{x:.86,y:.61});assert.equal(small.length,1);
function fixture(){
 const s=createRealm(123,5);const d=enableDirector(s);s.localDialogue=true;assert(enableRetribution(s));
 setRealmOptions(s,{worldEvents:0,raidFrequency:0,townGrowth:0,diplomacy:0,expeditions:0,visitorRate:0,foundationTilt:.19});
 d.lastSurvey=d.nextEvolution=1e8;s.tileEarth={};s.voxelWater={};s.waters={};
 for(let y=-12;y<16;y++)for(let x=-12;x<17;x++){
  const k=cellKey(x,y);s.nodes[k]={kind:'clear',ready:0};
  s.tileEarth[k]=Math.round(10*(1.2-groundHeight(s,x+.5,y+.5)));
 }
 const p=s.players[2];Object.assign(p,{x:.2,y:-1.8,hp:100,pack:{wood:30,fiber:30}});
 const banner=s.buildings.flag={x:.18,y:-2.11,id:'flag',type:'flag',owner:2,flag:'flag',hp:100,radius:BUILD.flag[2],stock:{}};
 for(let y=-1;y<=0;y++)for(let x=-1;x<=0;x++)s.claims[cellKey(x,y)]='flag';
 return {s,p,banner};
}
function act(s,a){const r=applyRealm(s,2,a);assert(r.ok,r.error??r.message);return r;}
function stageRoad(s,a,b,kind='dirt'){
 const cfg={action:'road',flag:'flag',kind,tier:'town',sx:a.x,sy:a.y,x:b.x,y:b.y};
 const plan=inspectRoadPlacement(s,s.players[2],cfg);assert(plan.ok,plan.reason);
 act(s,cfg);
 return Object.values(s.roadJobs).at(-1);
}
function completeRoad(s,j){
 for(let i=j.i,attempt=0;j.phase!=='complete'&&attempt<300;attempt++){
  const point=workSite(s,j.id);assert(point,JSON.stringify(j));
  Object.assign(s.players[2],{x:point.x,y:point.y,inside:null,rest:null});
  // Keep the builder outside the water for reinforced decks by placing their
  // materials at the work site in the fixture, just as a real delivery would.
  if(j.kind!=='dirt'&&!j.material[j.kind])j.material[j.kind]=1;
  advanceRealm(s,3.3,[2],true);
 }
 assert.equal(j.phase,'complete',JSON.stringify(j));
}
{
 const {s,p}=fixture(),pos={x:2.31,y:-1.18};
 Object.assign(p,pos);
 assert(inspectStructurePlacement(s,p,'tent',pos.x,pos.y).ok,inspectStructurePlacement(s,p,'tent',pos.x,pos.y).reason);
 act(s,{action:'build',type:'tent',...pos});
 const site=Object.values(s.construction)[0];assert.deepEqual({x:site.x,y:site.y},pos);
 site.materials={...site.required};
 advanceRealm(s,structureLabor('tent')+.7,[2],true);
 const tent=Object.values(s.buildings).find(b=>b.type==='tent');
 assert(tent);assert.deepEqual({x:tent.x,y:tent.y},pos);
 assert.match(inspectStructurePlacement(s,p,'tent',pos.x+.6,pos.y+.2).reason,/buildings/i);
 const raised=cellKey(5,1);
 s.tileEarth[raised]+=8;s.mapRevision++;
 assert.match(inspectStructurePlacement(s,p,'tent',4.96,.96).reason,/foundation/i);
 assert.deepEqual(JSON.parse(JSON.stringify(tent)).x,pos.x);
}
{
 const {s,p}=fixture();
 const order=stageRoad(s,from,to);
 testLine(from,to,order.route);assert.equal(order.tiles.length,order.route.length);
 Object.assign(p,{x:1.7,y:3.65});
 assert.match(inspectStructurePlacement(s,p,'tent',1.7,3.65).reason,/road/i,'building lot rejects a pending road');
 completeRoad(s,order);
 const saved=JSON.parse(JSON.stringify(s));
 for(const t of order.route)assert(sameRoadLine(exactRoadAt(saved,t.x,t.y).lines[0],t.line));
 const repeat={flag:'flag',kind:'dirt',tier:'town',sx:from.x,sy:from.y,x:to.x,y:to.y};
 Object.assign(p,{x:.2,y:-1.8});assert.equal(inspectRoadPlacement(s,p,repeat).ok,false);
 s.buildings.edge={id:'edge',type:'tent',radius:.8,hp:100,x:2,y:4.62};
 assert.match(inspectRoadPlacement(s,p,repeat).reason,/width/i,'road edge detects building even when its center is clear');
 delete s.buildings.edge;
 s.tileEarth[cellKey(2,3)]+=16;s.mapRevision++;
 assert.match(inspectRoadPlacement(s,p,repeat).reason,/steep/i);
 assert(inspectRoadStart(s,p,{...repeat,x:-4.73,y:1.41}).ok);
}
for(const kind of ['wood','stone']){
 const {s}=fixture();
 const a={x:-4.71,y:6.14},b={x:5.23,y:8.77};
 // A water channel along this crossing; wetness is active and reproducible.
 for(let x=-1;x<=1;x++)for(let y=4;y<=11;y++){
  const key=cellKey(x,y);s.waters[key]=12;s.voxelWater[key]=12;
 }
 const j=stageRoad(s,a,b,kind);testLine(a,b,j.route);
 const deck=j.tiles.filter(t=>Number.isFinite(t.bridgeZ));assert(deck.length>2);
 // Use a static fixture for the authoritative bridge geometry; the placed
 // heights below are computed by the real road order, not fabricated.
 const {setExactRoad,addRoadLink}=await import('./docs/realms/world.mjs');
 for(const [i,t] of j.route.entries()){
  const k=cellKey(t.x,t.y),planned=j.tiles.find(q=>q.x===t.x&&q.y===t.y),pt=roadLinePoints(t)[0];
  s.roads[k]=kind;s.roadTypes[k]=j.tier;setExactRoad(s,t.x,t.y,t.line,false);
  if(planned?.bridgeZ!=null)(s.roadBridges??={})[k]=planned.bridgeZ-groundHeight(s,t.x+.5,t.y+.5);
  if(i)addRoadLink(s,j.route[i-1],t);
 }
 s.mapRevision++;
 const saved=JSON.parse(JSON.stringify(s));
 const h=roadBridgeAt(saved,deck[0].x,deck[0].y).height;
 for(const t of deck){
  const r=bridgeRenderCell(saved,t.x,t.y);
  assert(r&&r.deck&&gap(a,b,r)<1e-8&&r.edges.every(e=>gap(a,b,e)<1e-8));
  assert(bridgeSurfaceFaces(r).length>0);
  assert(Math.abs(roadSurfaceHeight(saved,r.x,r.y)-h)<1e-8);
 }
 for(let f=.41;f<.57;f+=.01)assert(Math.abs(roadSurfaceHeight(saved,a.x+(b.x-a.x)*f,a.y+(b.y-a.y)*f)-h)<1e-8);
}
console.log('PASS: exact clicks and diagonal seams, real construction and reload, width/grade rejection, and level off-grid wood and stone bridge geometry.');
