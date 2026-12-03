import assert from 'node:assert/strict';
import {createRealm,enableDirector,enableSlowerClock,advanceRealm,applyRealm} from './public/realms/sim.mjs';
import {DAY,realmCalendarTime,realmClimate,realmPlantWeather,setRealmOptions} from './public/realms/world.mjs';
import {drawRealm} from './public/realms/render.mjs';
const close=(a,b)=>assert(Math.abs(a-b)<1e-7,`${a} != ${b}`);
function world(day,seed=123,opts={}){
 const s=createRealm(seed,3);
 s.time=day*DAY;enableDirector(s,{combat:true});enableSlowerClock(s);
 assert(setRealmOptions(s,opts).ok);
 return s;
}
for(const [day,season,year,seasonDay] of [[.2,'Spring',1,1],[4.2,'Summer',1,1],[8.2,'Fall',1,1],[12.2,'Winter',1,1],[15.7,'Winter',1,4],[16.2,'Spring',2,1],[20.2,'Summer',2,1]]){
 const s=world(day),c=realmClimate(s);
 assert.equal(c.season,season);assert.equal(c.year,year);assert.equal(c.day,seasonDay);assert.equal(c.length,4);
 assert.deepEqual(realmClimate(JSON.parse(JSON.stringify(s))),c);
}
const legacy=createRealm(200,3);legacy.time=DAY*12.8;
const expected=realmClimate(legacy);assert(enableSlowerClock(legacy));assert.deepEqual(realmClimate(legacy),expected);
const changing=world(9.35),old=realmClimate(changing),calendar=realmCalendarTime(changing);
assert(setRealmOptions(changing,{dayLengthMinutes:3,seasonLengthDays:2}).ok);
assert.equal(realmCalendarTime(changing),calendar);
assert.equal(realmClimate(changing).season,old.season);
assert.equal(realmClimate(changing).year,old.year);
close(realmClimate(changing).progress,old.progress);
assert.deepEqual(realmClimate(structuredClone(changing)),realmClimate(changing));
changing.time+=2*DAY;
assert.equal(realmClimate(changing).season,'Winter');
assert(setRealmOptions(changing,null).ok);assert.equal(realmClimate(changing).season,'Winter');
const seen=new Set(),dry={};
for(let j=0;j<256;j++){
 const s=world(j/4+.20), c=realmClimate(s);seen.add(c.kind);
 for(const k of ['kind','rain','wind','snow','fog','cloud','lightning','snowCover','temperature'])assert.equal(realmClimate(structuredClone(s))[k],c[k]);
 if(c.index===1&&c.rain>.55)dry.rain??=s;
 if(c.kind==='blizzard')dry.blizzard??=s;
}
for(const required of ['clear','overcast','breeze','fog','drizzle','rain','heavy','thunder','hail','heatwave','sleet','snow','blizzard','frost','icefog'])assert(seen.has(required),required);
assert.notDeepEqual(Array.from({length:24},(_,j)=>realmClimate(world(j/4+.22)).kind),Array.from({length:24},(_,j)=>realmClimate(world(j/4+.22,452)).kind));
for(const day of [4,8,12,16]){
 const a=realmClimate(world(day-.000001)),b=realmClimate(world(day+.000001));
 for(const k of ['snowCover','cloud','rain','snow','wind','fog'])assert(Math.abs(a[k]-b[k])<.0002,k+' should not pop at the season boundary');
}
assert(realmClimate(dry.blizzard).snow>1);
assert(realmClimate(dry.blizzard).wind>.7);
const calm=structuredClone(dry.blizzard);
assert(setRealmOptions(calm,{weatherIntensity:0,seasonalGrowth:0}).ok);
assert.equal(realmClimate(calm).weather,'Clear');
for(const k of ['cloud','rain','snow','wind','fog','lightning'])assert.equal(realmClimate(calm)[k],0);
assert.deepEqual(realmPlantWeather(calm),{food:1,regrow:1});
function berries(s){
 const p=s.players[2];p.x=.5;p.y=.5;p.pack.food=0;
 s.nodes['0,0']={kind:'bush',ready:0};
 const harvested=applyRealm(s,2,{action:'gather',target:'0,0'});assert(harvested.ok,harvested.message);
 return [p.pack.food,p.pack.fiber??0,s.nodes['0,0'].growEvery];
}
const summer=berries(world(6)),winter=berries(world(14));
assert.equal(summer[0],1);assert.equal(winter[0],1);assert.equal(summer[1],winter[1]);assert(summer[2]<winter[2],'summer bushes refill sooner, not with more food per click');
const storm=structuredClone(dry.rain),noRefill=structuredClone(dry.rain);
for(const s of [storm,noRefill]){
 s.nodes['0,0']={kind:'spring',ready:0};s.waters['0,0']={used:6};
 assert(setRealmOptions(s,{rainfall:s===storm?3:0,hazards:0,worldEvents:0}).ok);
 advanceRealm(s,.2,[2]);
}
assert(storm.waters['0,0'].used<noRefill.waters['0,0'].used,'actual rain should replenish a finite spring');
// Exercise the actual drawing entry point and distinguish weather particles from
// terrain art. The offscreen map records separately, like the browser canvas.
function recording(){
 const values=[],methods=new Proxy({},{
  get(o,k){if(k in o)return o[k];return(...args)=>{
   values.push([k,...args]);
   if(k==='createLinearGradient'||k==='createRadialGradient')return {addColorStop(){}};
  };},
  set(o,k,v){values.push([k,v]);o[k]=v;return true;}
 });
 return {values,methods};
}
const mapRecorder=recording();
function canvas(s,inside=false){
 const main=recording(),layer=mapRecorder,start=layer.values.length,p=s.players[2],cam={w:510,h:300,x:0,y:0,scale:24};
 p.inside=inside?'fixture':null;
 drawRealm({width:510,height:300,ownerDocument:{createElement:()=>({getContext:()=>layer.methods})}},main.methods,s,p,cam,null,new Map(),8);
 return {main:main.values,layer:layer.values.slice(start)};
}
const rainy=canvas(structuredClone(dry.rain)),snowy=canvas(structuredClone(dry.blizzard)),sheltered=canvas(structuredClone(dry.blizzard),true);
assert(rainy.main.some(([k,v])=>k==='strokeStyle'&&typeof v==='string'&&v.startsWith('rgba(166,206,224,')));
assert(snowy.main.some(([k,v])=>k==='fillStyle'&&typeof v==='string'&&v.startsWith('rgba(236,245,251,')));
assert(!sheltered.main.some(([k,v])=>k==='fillStyle'&&typeof v==='string'&&v.startsWith('rgba(236,245,251,')));
assert(snowy.layer.length>0&&rainy.layer.length>0);
console.log('PASS: all four seasons and year wrap, 15 repeatable weather states, seamless transitions, settings, reload, berry yields and regrowth, rain refill, canvas weather and shelter.');
