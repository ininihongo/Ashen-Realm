import assert from 'node:assert/strict';
import {createRealm,blocked,roomAt,enableDirector,advanceRealm,doorPoint} from './public/realms/sim.mjs';
import {beginBuildingQueries,endBuildingQueries,nearbyBuildings,resetBuildingQueries} from './public/realms/world.mjs';
import {regionMapStamp} from './public/realms/terrain3d.mjs';

const s=createRealm(123,3),p=s.players[2];enableDirector(s);
for(let i=0;i<80;i++){
 const x=8*(i%12)+.72,y=9*Math.floor(i/12)-28.8,id='lot'+i;
 s.buildings[id]={x,y,id,type:'house',radius:.9+i*.013,hp:i%8===3?0:100,angle:i*.31,door:{hp:45,open:!!(i%2)}};
}
const samples=[];
for(const b of Object.values(s.buildings))for(const dx of [0,.5,1,1.6,2])for(const dy of [0,-.36,1,1.6,2])samples.push([b.x+dx,b.y+dy]);
const resolve=([x,y])=>[blocked(s,x,y),roomAt(s,x,y)?.id??null];
const slow=samples.map(resolve);
beginBuildingQueries(s);
assert.deepEqual(samples.map(resolve),slow,'nearby collision and indoor queries match full scans at bucket borders');
const changed=s.buildings.extra={id:'extra',type:'house',x:-8.1,y:8.3,radius:1.2,hp:100};
resetBuildingQueries(s);
assert.equal(roomAt(s,changed.x,changed.y),changed,'site changes refresh the spatial index during a simulation tick');
changed.hp=0;assert.equal(roomAt(s,changed.x,changed.y),null,'destroyed structures no longer block before the next rebuild');
endBuildingQueries(s);

const stamp={},version=()=>regionMapStamp(stamp,s,p,-10,-10,10,10);
const initial=version();
s.nodes['150,105']={kind:'stump',ready:0};s.mapRevision++;
assert.equal(version(),initial,'distant activity cannot invalidate on-screen terrain');
s.footpaths['0,0']=1;s.mapRevision++;
const walked=version();assert(walked>initial,'a visible path still appears');
s.tileEarth={'2,0':-2};s.mapRevision++;
const dug=version();assert(dug>walked,'visible terrain edits immediately invalidate the mesh cache');
s.geology={version:1,revision:4};s.mapRevision++;
assert(version()>dug,'tectonic activity still updates geometry');
const visible=version();p.vision['9,9']=[1];p.fogRevision++;
assert.equal(version(),visible,'only fog in the viewport forces a redraw');
console.log('PASS: spatial queries preserve collisions, and distant work no longer rebuilds local geometry.');
