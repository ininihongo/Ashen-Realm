import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const load=f=>import(pathToFileURL(resolve(process.argv[2],f)));
const {createRealm,enableDirector,enableRetribution,enableSteadyWater,walk}=await load('sim.mjs');
const {cellKey,groundHeight,costTile,roadSurfaceHeight,addRoadLink,drawOceanWater}=await load('world.mjs');
const {enableOceanCycle}=await load('hydrology.mjs');
const {placeLooseWater}=await load('voxels.mjs');
const {OOZE_PROFILES}=await load('wildlife.mjs');
function fixture(bridge){
 const s=createRealm(123,3);enableDirector(s);enableRetribution(s);enableOceanCycle(s);enableSteadyWater(s,true,true,true,true,true);s.localDialogue=true;
 for(let x=-17;x<=17;x++)for(let y=-7;y<=7;y++){
  const k=cellKey(x,y);
  (s.tileEarth??={})[k]=10*(-groundHeight(s,x+.5,y+.5));s.nodes[k]={kind:'clear'};
  if(y>=-1&&y<=1){assert(drawOceanWater(s,16));assert(placeLooseWater(s,x,y,16,false));}
 }
 if(bridge)for(let y=-3;y<=3;y++){
  const x=4,k=cellKey(x,y);s.roads[k]=Math.abs(y)<=1?'wood':'dirt';s.roadTypes[k]='town';
  if(Math.abs(y)<=1)(s.roadBridges??={})[k]=.24;
  if(y>-3)addRoadLink(s,{x,y:y-1},{x,y});
 }
 s.mapRevision++;
 return s;
}
const citizen={id:'resident'},goblin={id:'gobl',creature:true,warKind:'Goblin'},wolf={id:'wolf',creature:true,wild:'wolf'},blue={id:'blue',creature:true,wild:'slime',oozeColor:'blue'},green={...blue,id:'green',oozeColor:'green'};
function crossing(s,actor,x=.5){
 const a={...actor,x,y:-3.5},to={x,y:3.5};let road=0,wade=0;
 for(let i=0;i<480;i++){
  const prior={...a};
  walk(s,a,to,.05,actor.oozeColor?OOZE_PROFILES[actor.oozeColor].speed:3);
  s.time+=.05;
  const d=Math.hypot(a.x-prior.x,a.y-prior.y);
  assert(d<.4,'no teleporting when re-routing');
  if(a.y>=-.65&&a.y<1.65&&d>0){
   if(!a.bridgeUnder&&roadSurfaceHeight(s,a.x,a.y)!==null)road++;else wade++;
  }
  if(Math.hypot(a.x-to.x,a.y-to.y)<.2)break;
 }
 assert(a.y>3,actor.id+' reached the far bank');
 return {road,wade};
}
const town=fixture(true);
for(const actor of [citizen,goblin,wolf,green]){
 const {road,wade}=crossing(town,actor);
 assert(road>0&&wade===0,actor.id+': chooses a nearby deck on a cross-water trip: '+JSON.stringify({road,wade}));
}
assert(crossing(town,blue).wade>0,'blue ooze can take the direct water route without the bridge detour');
assert(crossing(fixture(false),citizen).wade>0,'NPCs can cross safely without a bridge');
{
 const initial=(x,y,lookX,actor=blue)=>{
  const a={...actor,x,y};walk(town,a,{x:lookX,y},.04,OOZE_PROFILES[actor.oozeColor].speed);
  return Math.abs(a.x-x);
 };
 const wet=initial(-2.5,.5,-1.7),dry=initial(-2.5,-5.5,-1.7);
 assert(dry>0&&Math.abs(wet/(dry*costTile(town,-3,-6))-2)<1e-8,'blue ooze moves at exactly 2× its unpenalized land speed');
 const otherWet=initial(-2.5,.5,-1.7,green),otherDry=initial(-2.5,-5.5,-1.7,green);
 assert(otherDry>0&&Math.abs(otherWet/otherDry-1)<1e-8,'other oozes do not receive a swim bonus');
 function forward(actor,start,goal){
  const a={...actor,...start};walk(town,a,goal,.04,OOZE_PROFILES[actor.oozeColor].speed);
  return Math.hypot(a.x-start.x,a.y-start.y);
 }
 assert(forward(blue,{x:4.5,y:.5},{x:4.5,y:1.5})<wet,'moving over water on a bridge is not swimming');
}
console.log('PASS: settlers, Goblins, wildlife and other oozes favor bridge decks; blue ooze chooses water and moves 2×, dry land and bridge deck unchanged.');
