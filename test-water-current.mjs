import assert from 'node:assert/strict';
import {createRealm,enableDirector} from './public/realms/sim.mjs';
import {enableOceanCycle} from './public/realms/hydrology.mjs';
import {tickVoxelTerrain,advanceVoxelWaves,placeLooseWater,writeVoxelSolid,wakeVoxel} from './public/realms/voxels.mjs';
import {splashWave} from './public/realms/waves.mjs';
import {cellKey,groundHeight,drawOceanWater,setRealmOptions,wallRun,marineWaterAt} from './public/realms/world.mjs';

const make=()=>{
 const s=createRealm(123,3);enableDirector(s);enableOceanCycle(s);
 setRealmOptions(s,{tideStrength:0,hazards:0,weatherIntensity:0});return s;
};
const sum=s=>Object.values(s.voxelWater??{}).reduce((n,v)=>n+v,0);
const water=(s,x,y,n)=>{
 assert(drawOceanWater(s,n));assert(placeLooseWater(s,x,y,n,false));
};
const terraform=(s,x,y,h)=>{
 const d=Math.round((h-groundHeight(s,x+.5,y+.5))*10);
 writeVoxelSolid(s,x,y,d);
};
const pulse=s=>{s.time+=.181;advanceVoxelWaves(s,[2],{wind:0});};
const volume=s=>assert.equal(sum(s),s.waterCycle.taken-s.waterCycle.returned);
const flow=s=>{s.time=Math.max(s.time,s.voxelFlow.next);return tickVoxelTerrain(s);};

{
 const s=make(),y=1;
 // The tile at x=16 straddles the 16-tile world seam and already
 // holds water. It can both give and receive in a single common pass.
 for(const [x,h] of [[15,1.24],[16,1],[17,.78],[18,.58]]){
  terraform(s,x,y,h);terraform(s,x,y-1,h+.42);terraform(s,x,y+1,h+.42);
 }
 terraform(s,14,y,2.33);terraform(s,19,y,1.7);
 water(s,15,y,5);water(s,16,y,3);water(s,17,y,2);water(s,18,y,1);
 const mirror=structuredClone(s);
 mirror.voxelFlow.front=Object.fromEntries(Object.entries(mirror.voxelFlow.front).reverse());
 const before=s.voxelWater['18,1'];
 const r=flow(s);flow(mirror);
 assert.deepEqual(s.voxelWater,mirror.voxelWater,'scheduling an adjacent source first does not change a connected flow pass');
 assert(r.water>=3&&s.voxelWater['18,1']>before,'three adjacent wet donors flow simultaneously through a chunk seam');
 volume(s);
 const snapshot=JSON.parse(JSON.stringify(s));
 for(let i=0;i<6;i++){flow(s);flow(snapshot);}
 assert.deepEqual(s.voxelWater,snapshot.voxelWater);volume(s);
}

{
 const s=make(),x=11,y=10;
 // A one-voxel column can spread into two truly separate dry outlets.
 terraform(s,x,y,1.6);
 terraform(s,x-1,y,.92);terraform(s,x+1,y,.90);
 terraform(s,x,y-1,2.27);terraform(s,x,y+1,2.25);
 water(s,x,y,2);
 flow(s);
 assert(s.voxelWater[cellKey(x-1,y)]&&s.voxelWater[cellKey(x+1,y)]);
 assert(!s.voxelWater[cellKey(x,y)],'dry gap separates the two split columns');
 volume(s);
}

{
 const y=8,s=make(),first=11,last=63,gate=32;
 Object.assign(s.players[2],{x:first+.5,y:y+.5});
 for(let x=first;x<=last;x++){
  terraform(s,x,y,.66);
  assert(!marineWaterAt(s,x,y));
  water(s,x,y,8);
 }
 const wall=wallRun({x:gate,y},{x:gate,y:y+2})[0];
 s.walls[wall.id]=wall;
 for(let i=0;i<100;i++){if(i%3===0)splashWave(s,first,y,4);pulse(s);}
 assert(!s.waterWaves.cells[cellKey(gate,y)],'a real gate blocks the connected pressure graph');
 delete s.walls[wall.id];s.mapRevision++;
 assert(s.players[2].x<last-41,'far end is beyond the previous hero-distance cutoff');
 let far=0,mid=0;
 for(let i=0;i<240;i++){
  if(i%3===0)splashWave(s,first,y,4);
  pulse(s);
  mid=Math.max(mid,Math.abs(s.waterWaves.cells[cellKey(36,y)]?.h??0));
  far=Math.max(far,Math.abs(s.waterWaves.cells[cellKey(54,y)]?.h??0));
 }
 assert(mid>.001&&far>.001,'after opening the gate a pressure pulse crosses multiple chunks outside fine detail');
 assert(!s.waterDetail?.[cellKey(54,y)],'the far end does not require local particles or rendering');
 for(let x=first;x<=last;x++)assert.equal(s.voxelWater[cellKey(x,y)],8,'a pressure wave cannot create or lose volume');
 volume(s);
}

console.log('PASS: simultaneous wet-neighbor transfers across chunks, deterministic scheduling, physically splitting voxels, conserved connected pressure across a reopened gate and distant rendering boundaries.');
