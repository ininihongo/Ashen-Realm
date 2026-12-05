import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=resolve(process.argv[2]),load=n=>import(pathToFileURL(resolve(root,n+'.mjs')));
const {createRealm,enableDirector,applyRealm,takeSurfaceWater}=await load('sim');
const {waterAt,waterHarvestInfo,nativeWaterAt,looseWaterAt,waterSurfaceLevel,waterCapacity,terrain,setRealmOptions,VOXEL_HEIGHT}=await load('world');
const {realmWorldCard}=await load('field-guide');
const {placeLooseWater}=await load('voxels');
assert.equal(VOXEL_HEIGHT,.1);
function arena(gen=5){
 const s=createRealm(404,gen),guest=s.players[1];enableDirector(s,{combat:true});s.players[1]=guest;
 const p=s.players[2];p.pack={};guest.pack={};
 for(const a of [p,guest])Object.assign(a,{x:5.5,y:5.5,aimX:1,aimY:0});
 for(let x=2;x<10;x++)for(let y=2;y<10;y++)s.nodes[x+','+y]={kind:'clear'};
 assert(setRealmOptions(s,{harvestYield:3}).ok);
 return {s,p,guest};
}
const gather=(s,role,key='6,5',mode='scoop')=>applyRealm(s,role,{action:'gather',target:key,mode,aim:[1,0]});
for(const gen of [1,5]){
 const {s,p,guest}=arena(gen);
 assert(placeLooseWater(s,6,5,3,false));
 const source={sel:'node',id:'6,5',x:6.5,y:5.5,kind:'water'};
 const card=realmWorldCard(s,p,source,source,{resourceNodeAt:()=>({kind:'grass',amount:8,cap:8})});
 assert.deepEqual(card.stats,[['Water available','0.3'],['Draws left',3]],'water inspection does not report submerged flora');
 const bed=3;
 const flows=[];
 for(let i=0;i<3;i++){
  const before=waterHarvestInfo(s,6,5);
  assert.equal(before.draws,bed-i);
  assert.equal(before.amount,(bed-i)/10);
  flows.push(waterSurfaceLevel(s,6,5,1));
  const r=gather(s,i===1?1:2);assert(r.ok,r.message);
 }
 assert(flows.every((v,i)=>Math.abs(v-(1+(bed-i)/10))<1e-7),'scooping shrinks physical standing surface by 0.1');
 assert.equal(waterSurfaceLevel(s,6,5,1),null);
 assert.equal(waterAt(s,6,5),0);assert.equal(p.pack.water,2);assert.equal(guest.pack.water,1);
 assert(!gather(s,1).ok,'depleted pool cannot be gathered');
 assert(!gather(s,2,'1e21,3').ok);
 assert(!takeSurfaceWater(s,1e21,3));
}
{
 const {s,p,guest}=arena();
 s.nodes['6,5']={kind:'spring',ready:0};
 s.waterFeeds={'6,5':2};
 assert(waterCapacity(s,6,5)>=2);assert.equal(terrain(s,6,5)==='ocean',false);
 assert(placeLooseWater(s,6,5,1,false));
 assert.equal(waterHarvestInfo(s,6,5).type,'spring');
 p.x=-10;assert(!gather(s,2).ok);assert.equal(waterAt(s,6,5),3);
 p.x=5.5;assert(gather(s,2).ok);
 assert.equal(looseWaterAt(s,6,5),0);assert.equal(nativeWaterAt(s,6,5),2,'standing water debited before native reserves');
 const restored=structuredClone(s);
 assert.equal(waterHarvestInfo(restored,6,5).amount,.2);
 assert(gather(restored,1).ok);assert(gather(restored,2).ok);
 assert.equal(restored.waterFeeds['6,5'],0);
 assert(!gather(restored,1).ok);
 assert.equal(restored.players[1].pack.water,1);assert.equal(restored.players[2].pack.water,2);
 const o={sel:'node',id:'6,5',x:6.5,y:5.5,kind:'spring'};
 const card=realmWorldCard(restored,p,o,o,{resourceNodeAt:()=>null});
 assert.equal(card.title,'Spring');assert(card.description.includes('Dry'));assert.deepEqual(card.stats,[['Water available','0.0'],['Draws left',0]]);
}
console.log('PASS: exact decimal draws, dry exhaustion, physical depth, finite native + mobile stock, legacy parity, range rejection, shared depletion and reload.');
