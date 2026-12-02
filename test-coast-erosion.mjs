import assert from 'node:assert/strict';
import {createRealm,enableDirector} from './public/realms/sim.mjs';
import {enableOceanCycle} from './public/realms/hydrology.mjs';
import {tickVoxelTerrain,placeLooseWater,writeVoxelSolid,advanceVoxelWaves} from './public/realms/voxels.mjs';
import {splashWave} from './public/realms/waves.mjs';
import {annexWorld,cellKey,chunkAt,groundHeight,marineWaterAt,terrain,setRealmOptions,nativeWaterAt,drawOceanWater,returnOceanWater,waterSurfaceLevel} from './public/realms/world.mjs';
import {RELIEF_VERTICAL,reliefHeight,reliefWater} from './public/realms/terrain3d.mjs';

const close=(a,b)=>assert(Math.abs(a-b)<1e-8,`${a} != ${b}`);
const make=(seed=123)=>{
 const s=createRealm(seed,3);enableDirector(s);enableOceanCycle(s);
 assert(setRealmOptions(s,{dayLengthMinutes:3,tideStrength:0,hazards:0,weatherIntensity:0}).ok);return s;
};
const bed=(s,x,y)=>groundHeight(s,x+.5,y+.5);
const sum=o=>Object.values(o??{}).reduce((a,b)=>a+b,0);
const load=s=>sum(Object.fromEntries(Object.entries(s.sedimentLoad??{}).map(([k,v])=>[k,v.units])));
const soil=s=>assert.equal(sum(s.sedimentBed)+load(s),0,'earth removed equals sediment suspended or deposited');
const wet=s=>assert.equal(sum(s.voxelWater),s.waterCycle.taken-s.waterCycle.returned);
function timeStep(s,dt=.42){s.time+=dt;return tickVoxelTerrain(s);}
function put(s,x,y,n){assert(drawOceanWater(s,n));assert(placeLooseWater(s,x,y,n,false));}
function removeWater(s,x,y,n){assert(placeLooseWater(s,x,y,-n,false));returnOceanWater(s,n);}
const light=hex=>parseInt(hex.slice(1,3),16)*.21+parseInt(hex.slice(3,5),16)*.72+parseInt(hex.slice(5,7),16)*.07;
const tint=(s,x,y)=>{
 const colors=[];reliefWater({tri:(a,b,c,color)=>colors.push(light(color))},s,x,y,undefined,null,null,false);
 assert(colors.length);return sum(colors)/colors.length;
};

{
 const s=make();let samples=0,worst=0;
 for(let y=-135;y<=135;y++)for(let x=-135;x<=135;x++){
  const kind=terrain(s,x,y);
  if(kind!=='ocean')continue;
  for(const [u,v] of [[x+1,y],[x-1,y],[x,y+1],[x,y-1]]){
   if(terrain(s,u,v)!=='sand')continue;
   samples++;worst=Math.max(worst,Math.abs(bed(s,u,v)-bed(s,x,y)));
  }
 }
 assert(samples>200&&worst<.12,'natural beaches have a gentle per-tile grade across sampled coasts');
 assert.equal(nativeWaterAt(s,-26,0),0,'sculpted river valleys still do not spawn water');
 // Building-grade/picking/physics all read the same geometry, including silt.
 const h=bed(s,2,2);s.sedimentBed={'2,2':-1};s.mapRevision++;
 close(bed(s,2,2),h-.01);close(reliefHeight(s,2.5,2.5),(h-.01)*RELIEF_VERTICAL);
}

function channel(){
 const s=make();s.tileEarth={};const {x,y}={x:0,y:0};
 for(const [u,v] of [[x-1,y],[x,y-1],[x,y+1]])writeVoxelSolid(s,u,v,2);
 writeVoxelSolid(s,x+1,y,-2);
 return s;
}
{
 const shallow=channel();
 for(const [x,y] of [[0,-1],[1,-1],[0,1],[1,1],[-1,0],[2,0]])writeVoxelSolid(shallow,x,y,20);
 put(shallow,1,0,10);
 const before=waterSurfaceLevel(shallow,1,0),bright=tint(shallow,1,0);
 put(shallow,0,0,13);
 timeStep(shallow);
 assert((shallow.voxelWater['1,0']??0)>10,'real runoff can travel onto a tile with a lower existing wet surface');
 close(waterSurfaceLevel(shallow,1,0)-before,(shallow.voxelWater['1,0']-10)*.10);
 assert(tint(shallow,1,0)<bright,'a deeper stack renders visibly darker than one full block');
 wet(shallow);
}
{
 const s=make(),still=make();put(still,0,0,1);
 for(const [x,y] of [[0,-1],[-1,0],[1,0],[0,1]])writeVoxelSolid(still,x,y,2);
 for(let j=0;j<50;j++)timeStep(still,4.2);
 assert(!still.sedimentBed&&!still.sedimentLoad,'still water never moves soil');
 let shore;
 for(let y=-96;y<=96&&!shore;y++)for(let x=-128;x<=128&&!shore;x++){
  if(terrain(s,x,y)!=='ocean'||!marineWaterAt(s,x,y)||terrain(s,x+1,y)!=='sand')continue;
  const level=bed(s,x+1,y);
  if(level>=0&&level<.09&&[[x+2,y],[x+1,y-1],[x+1,y+1]].every(([u,v])=>terrain(s,u,v)!=='ocean'))shore={x,y};
 }
 assert(shore);
 const {x,y}=shore,k=cellKey(x+1,y);
 writeVoxelSolid(s,x,y,-3);
 for(const [u,v] of [[x-1,y],[x,y-1],[x,y+1]]){if(!marineWaterAt(s,u,v))writeVoxelSolid(s,u,v,8);}
 for(const [u,v] of [[x+2,y],[x+1,y-1],[x+1,y+1]])writeVoxelSolid(s,u,v,8);
 put(s,x+1,y,1);
 for(let i=0;i<14;i++)splashWave(s,x,y,4);
 s.time+=.18;
 advanceVoxelWaves(s,[],{wind:0});
 assert.equal(s.voxelWater[k],2,'a crest adds one conserved, collectible unit to the connected wet beach');
 assert(!s.sedimentBed,'a single wave cannot instantly remove soil');wet(s);
}

function runCurrent(s){
 if((s.voxelWater?.['0,0']??0)<2)put(s,0,0,1);
 if((s.voxelWater['0,0']??0)<2)put(s,0,0,1);
 timeStep(s);
 for(const [k,n] of Object.entries(s.voxelWater))if(k!=='0,0')removeWater(s,...k.split(',').map(Number),n);
}
{
 const s=channel(),h=bed(s,0,0),r=bed(s,1,0);
 for(let i=0;i<128;i++)runCurrent(s);
 assert(!s.sedimentBed,'the channel is unchanged even after many repeated transfers');wet(s);
 const copy=JSON.parse(JSON.stringify(s));
 for(let i=0;i<900&&!s.sedimentBed?.['0,0'];i++){runCurrent(s);runCurrent(copy);}
 assert.equal(s.sedimentBed?.['0,0'],-1,'long-running current abrades by one hundredth, not an entire layer');
 close(bed(s,0,0),h-.01);
 assert.equal(load(s),1,'physical flow carried soil to the downstream tile');soil(s);wet(s);
 assert.deepEqual(s.sedimentBed,copy.sedimentBed);
 assert.deepEqual(s.sedimentLoad,copy.sedimentLoad);
 timeStep(s,25);assert.equal(load(s),0);close(bed(s,1,0),r+.01);soil(s);
 const host=make(713),annex=annexWorld(host,copy);
 assert(annex.ok,annex.message);
 const {x,y}=annex.offset;
 assert.equal(host.sedimentBed[cellKey(x,y)],-1);
 assert.equal(host.sedimentLoad[cellKey(x+1,y)].units,1);
 assert.equal(host.sedimentLoad[cellKey(x+1,y)].at-host.time,copy.sedimentLoad['1,0'].at-copy.time);
 soil(host);
}

for(const protectedBy of ['stone','road','foundation','protected claim','disabled']){
 const s=channel();
 if(protectedBy==='stone')writeVoxelSolid(s,0,0,1,'stone');
 if(protectedBy==='road')s.roads['0,0']='stone';
 if(protectedBy==='foundation')s.buildings.house={id:'house',type:'house',x:.5,y:.5,radius:1,hp:15};
 if(protectedBy==='protected claim'){
  s.claims[cellKey(...chunkAt(0,0))]='flag';
  s.buildings.flag={id:'flag',type:'flag',x:0,y:0,radius:1,hp:15,generated:true};
 }
 if(protectedBy==='disabled')assert(setRealmOptions(s,{voxelDynamics:0}).ok);
 for(let i=0;i<1000;i++)runCurrent(s);
 assert(!s.sedimentBed?.['0,0'],`${protectedBy} must not be eroded`);soil(s);wet(s);
}
console.log('PASS: smoother natural shore and dry stream channels, water flows over wet tiles, stacked water blocks darken, slow conserving erosion, silt deposits, save/annex, and protected ground.');
