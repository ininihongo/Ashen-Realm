import assert from 'node:assert/strict';
import {createRealm,enableDirector,enableSlowerClock,advanceRealm,applyRealm,isNight,predictRealmStep} from './public/realms/sim.mjs';
import {DAY,realmClockPace,realmCalendarTime,realmDayLength,tideLevel} from './public/realms/world.mjs';

const close=(a,b)=>assert(Math.abs(a-b)<1e-7,`${a} != ${b}`);
const fixture=()=>{
 const s=createRealm(123,3);
 enableDirector(s,{combat:true});
 s.director.nextEvent=1e8;s.director.nextCampSeed=1e8;
 return s;
};
{
 const s=fixture();s.time=DAY*8+120;const old=s.time;
 s.people.sample={mealUntil:old+60,nextHit:old+.67};
 s.known.sample={last:old-20};
 s.director.wars={sample:{state:'truce',after:old+DAY}};
 s.director.alliances={sample:{until:old+DAY*2}};
 s.director.towns={test:{giftAgain:old+50,nextGrowth:old+64}};
 assert.equal(realmClockPace(s),1);assert.equal(realmDayLength(s),DAY);assert(!isNight(s));
 const tideBefore=tideLevel(s);
 assert(enableSlowerClock(s));assert.equal(realmCalendarTime(s),old);close(tideLevel(s),tideBefore);
 assert.equal(s.people.sample.mealUntil,old+300);
 assert.equal(s.people.sample.nextHit,old+.67);
 assert.equal(s.known.sample.last,old-100);
 assert.equal(s.director.wars.sample.after,old+DAY*5);
 assert.equal(s.director.alliances.sample.until,old+DAY*10);
 assert.equal(s.director.towns.test.giftAgain,old+250);
 assert.equal(s.director.towns.test.nextGrowth,old+128);
 s.time+=95;assert(!isNight(s));
 s.time+=5;assert(isNight(s));close(realmCalendarTime(s),old+20);
 s.time=old+DAY*5;
 assert.equal(realmDayLength(s),900);close(realmCalendarTime(s),old+DAY);
 const loaded=JSON.parse(JSON.stringify(s));assert(!enableSlowerClock(loaded));close(realmCalendarTime(loaded),realmCalendarTime(s));
}
{
 const rapid=fixture(),slow=fixture();enableSlowerClock(slow);
 for(const s of [rapid,slow]){
  const p=s.players[2];p.x=0;p.y=0;p.aimX=1;p.aimY=0;p.stamina=60;p.mana=50;
  const f={id:'mark',x:1.3,y:0,x0:1.3,y0:0,creature:'Practice rival',hp:150,maxHp:150,tier:1,dead:false,stats:{},stamina:100,mana:100,buffs:{},pack:{},quality:{},nextHit:0,event:'practice-freeze'};
  s.foes.mark=f;assert(applyRealm(s,2,{action:'attack'}).ok);
  advanceRealm(s,.20,[2]);assert.equal(f.hp,150);advanceRealm(s,.10,[2]);assert(f.hp<150);
  assert(!applyRealm(s,2,{action:'attack'}).ok);
  advanceRealm(s,1.3,[2]);assert(applyRealm(s,2,{action:'attack'}).ok);
  predictRealmStep(s,p,0,1,.15);
 }
 close(rapid.players[2].y,slow.players[2].y);
 close(rapid.players[2].stamina,slow.players[2].stamina);
 close(rapid.players[2].mana,slow.players[2].mana);
 close((100-rapid.players[2].food)/5,100-slow.players[2].food);
 close((100-rapid.players[2].water)/5,100-slow.players[2].water);
 close(rapid.time,slow.time);close((rapid.time-30)/5,realmCalendarTime(slow)-30);
 assert.equal(rapid.foes.mark.hp,slow.foes.mark.hp);
}
{
 // Verify the same bundled backend enables the new clock for portable hosts,
 // but not the previously published sites running without the local flag.
 process.env.EMBER_SELFTEST='1';
 const {handler,DB}=await import('./worker/preview.mjs');
 const make=(env)=>handler.fetch(new Request('https://example.test/api/realms',{
  method:'POST',headers:{'content-type':'application/json','oai-authenticated-user-id':'clock-test'},
  body:JSON.stringify({action:'create'})
 }),{DB,...env}).then(r=>r.json());
 const local=await make({ASHEN_SELF_HOSTED:true}),cloud=await make({});
 assert(local.ok&&cloud.ok);
 assert.equal(realmClockPace(local.world),5);
 assert.equal(realmClockPace(cloud.world),1);
 assert.equal(realmCalendarTime(local.world),realmCalendarTime(cloud.world));
}
console.log('PASS: 15-minute local days, unchanged date/time on migration, day/night and tides, saved clock, survival cadence, and unchanged walking/combat/stamina/mana.');
