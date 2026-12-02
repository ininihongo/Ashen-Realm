import assert from 'node:assert/strict';
import {advanceWeatherEvents,weatherFrontForSlot,REALM_WEATHER_SLOTS_PER_DAY} from './public/realms/weather.mjs';
import {DAY,realmClimate,setRealmOptions} from './public/realms/world.mjs';
import {advanceRealm,createRealm,enableDirector} from './public/realms/sim.mjs';

const phase=day=>day/4;
const frequencies={rain:0,snow:0,severe:0,winterSevere:0,thunder:0,blizzard:0};
const expected=new Set(['clear','overcast','breeze','fog','drizzle','rain','heavy','thunder','hail','heatwave','sleet','snow','blizzard','frost','icefog']);
const seen=new Set();
let longFront=0;
for(let seed=0;seed<36;seed++){
 const s={seed},parts=new Map();
 for(let slot=0;slot<256;slot++){
  const front=weatherFrontForSlot(s,slot,phase),winter=Math.floor(slot/16)%4===3;
  assert(front.startSlot<=slot&&slot<front.endSlot);
  if(!parts.has(front.id))parts.set(front.id,front);
  else assert.deepEqual(parts.get(front.id),front);
  assert.deepEqual(front,weatherFrontForSlot(JSON.parse(JSON.stringify(s)),slot,phase));
  assert(Math.abs(Math.hypot(front.wind.x,front.wind.y)-1)<1e-12);
  seen.add(front.kind);
  if(front.kind==='rain'||front.kind==='drizzle')frequencies.rain++;
  if(front.kind==='snow')frequencies.snow++;
  if(front.severity==='severe'){
   assert.equal(front.endSlot-front.startSlot,1);
   frequencies.severe++;if(winter)frequencies.winterSevere++;
  }else if(front.endSlot-front.startSlot>1)longFront++;
  if(front.kind==='thunder')frequencies.thunder++;
  if(front.kind==='blizzard')frequencies.blizzard++;
 }
}
assert.deepEqual(seen,expected);
assert(frequencies.rain>6*frequencies.severe,'rain and drizzle should be far more common than all severe types combined');
assert(frequencies.snow>10*frequencies.winterSevere,'normal snow should dominate winter warnings');
assert(frequencies.thunder>0&&frequencies.blizzard>0,'rare weather still happens');
assert(longFront>500,'fronts persist through multiple clock slots');
assert(weatherFrontForSlot({seed:123},8e8,phase).id);
const first=weatherFrontForSlot({seed:123},0,phase);
const someClear=weatherFrontForSlot({seed:123},Array.from({length:60},(_,i)=>i).find(i=>weatherFrontForSlot({seed:123},i,phase).kind==='clear'),phase);
assert.notEqual(first.kind,'clear');
const events=[],s={seed:123,time:0};
const emit=(w,type,args)=>events.push({type,args,time:w.time});
const clock={front:first,slot:first.startSlot,season:'Spring'};
const state={};
assert(advanceWeatherEvents(s,state,clock,emit).started);
assert.equal(state.weatherFront.id,first.id);
assert.equal(advanceWeatherEvents(s,state,clock,emit),null,'repeat ticks cannot duplicate the start');
const restored=JSON.parse(JSON.stringify(state));
assert.equal(advanceWeatherEvents({...s,time:10},restored,clock,emit),null,'reload preserves previous front');
assert(advanceWeatherEvents({...s,time:11},restored,{front:someClear,slot:someClear.startSlot},emit).ended);
assert.equal(restored.weatherFront,null);
assert.deepEqual(events.map(e=>e.type),['weather.started','weather.ended']);
assert.equal(events[0].args.event,events[1].args.event);
assert.equal(events[0].args.kind,first.kind);

// Exercise the actual campaign tick and climate sampling, not just the planner.
const realm=createRealm(123,3);const director=enableDirector(realm);
assert(setRealmOptions(realm,{weatherIntensity:1,worldEvents:0,hazards:0,hunger:0,thirst:0}).ok);
const climate=realmClimate(realm);
assert(climate.front&&climate.front.kind===climate.kind);
assert.equal(climate.front.id,first.id);
advanceRealm(realm,.2,[2]);advanceRealm(realm,.2,[2]);
assert.equal(director.journal.filter(e=>e.type==='weather.started').length,1);
const save=JSON.parse(JSON.stringify(realm));
advanceRealm(save,.15,[2]);
assert.equal(save.director.journal.filter(e=>e.type==='weather.started').length,1);
assert(setRealmOptions(save,{weatherIntensity:0}).ok);
assert.equal(realmClimate(save).front,null);
advanceRealm(save,.15,[2]);advanceRealm(save,.15,[2]);
assert.equal(save.director.journal.filter(e=>e.type==='weather.ended').length,1);
assert.equal(realmClimate(save).weather,'Clear');
assert.equal(REALM_WEATHER_SLOTS_PER_DAY,4);
assert(DAY>0);
console.log('PASS: seeded multi-slot weather fronts; ordinary rain and snow dominate, severe events are rare; integrated climate and campaign chronicle survive save/reload and close on disabled weather.');
