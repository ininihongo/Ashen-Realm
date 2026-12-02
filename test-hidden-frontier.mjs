import assert from 'node:assert/strict';
import {createRealm,enableDirector,enableLivingFrontier,advanceRealm,explored,isNight} from './public/realms/sim.mjs';
import {distance} from './public/realms/world.mjs';

const s=createRealm(123,3),d=enableDirector(s,{combat:true}),hero=s.players[2];
s.localDialogue=true;
enableLivingFrontier(s);
d.nextEvolution=d.nextEvent=1e8; // Isolate ordinary resident work from randomly timed campaigns.
advanceRealm(s,.2,[2]);
const chart=structuredClone(hero.vision),spawn={x:hero.x,y:hero.y};
let town;
for(let i=0;i<150&&!town;i++){
 advanceRealm(s,.2,[2]);
 town=Object.values(d.towns).find(t=>t.regional&&distance(spawn,t)>150);
}
assert(town,'a native settlement far beyond recording or render range is populated without traveling');
assert.equal(Object.keys(d.towns).length,5,'initial prewarming is limited to the starter district plus two native towns');
assert.deepEqual(hero.vision,chart,'town population does not reveal the chart');
assert(!explored(hero,town.x,town.y));
assert(!d.journal.some(e=>e.town===town.id&&e.type==='town.discovered'),'new state is not a player discovery');

const depot=town.structures.map(id=>s.buildings[id]).find(b=>b.type==='store'&&b.stock.food>0&&b.stock.water>0);
const workers=town.roster.map(id=>s.people[id]).filter(n=>n.job);
assert(workers.length>1&&depot&&town.structures.some(id=>s.buildings[id].access),'the far-off town has real workplaces, residents and street access');
const mine=town.structures.map(id=>s.buildings[id]).find(b=>b.type==='mine');
const miner=workers.find(n=>n.job===mine?.id);
assert(miner,'the native town has a staffed mine');
Object.assign(miner,{x:mine.x,y:mine.y,inside:mine.id,workAt:s.time+.35}); // A nearly completed normal shift.
const positions=workers.map(n=>({x:n.x,y:n.y})),worker=workers.find(n=>n!==miner);
assert(!isNight(s),'fixture advances during the workday');
worker.mealUntil=s.time-1;
const {food,water}=depot.stock;
advanceRealm(s,1.5,[2]);
assert.equal(depot.stock.food,food-1,'ordinary offscreen resident actually consumes food from the depot');
assert.equal(depot.stock.water,water-1,'ordinary offscreen resident actually consumes water from the depot');
assert(miner.pack.stone>0||Object.values(s.drops).some(d=>d.flag===town.flag&&d.pack.stone>0),'a normal mining shift yields stone behind the fog');
assert(workers.some((n,i)=>n!==miner&&distance(n,positions[i])>.4),'offscreen workers walk through the world');
assert.deepEqual({x:hero.x,y:hero.y},spawn,'the hero never left the starting clearing');
assert.deepEqual(hero.vision,chart);

const reloaded=JSON.parse(JSON.stringify(s));
const prior=Object.keys(reloaded.director.towns);
const ref=reloaded.people[workers[0].id],position={x:ref.x,y:ref.y};
advanceRealm(reloaded,.6,[2]);
assert.deepEqual(Object.keys(reloaded.director.towns),prior,'resuming does not create duplicate towns');
assert.equal(reloaded.buildings[depot.id].stock.food,food-1);
assert.deepEqual(reloaded.players[2].vision,chart);
assert(reloaded.people[worker.id].mealUntil>s.time);
assert(distance(ref,position)<4,'resident remains in the physical town on restore');
console.log('PASS: bounded towns populate without exploration, preserve fog, and run physical resident work and resource use across saves.');
