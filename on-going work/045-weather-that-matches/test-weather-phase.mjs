import assert from 'node:assert/strict';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=resolve(process.argv[2]??'public/realms');
const mod=name=>import(pathToFileURL(join(root,name+'.mjs')));
const {DAY,realmClimate}=await mod('world');
const {advanceWeatherEvents}=await mod('weather');
const {paintWorldPrecipitation}=await mod('precipitation');
const warm={seed:1,time:DAY*.5625}; // exact 13°C sleet in Preview 044
const at=(seed,day,options)=>realmClimate({seed,time:DAY*day,options});
const fixed=realmClimate(warm);
assert.equal(fixed.temperature,13);
assert.equal(fixed.kind,'rain');
assert.equal(fixed.front.kind,'rain');
assert.equal(fixed.snow,0);
assert.equal(fixed.hail,0);
assert(Math.abs(fixed.rain-.72)<1e-10,'melted snowfall contributes to rainfall');
assert.equal(fixed.snowCover,0,'warm sleet forecast must not create snow cover');

const found={};let previous=null,comparisons=0;
for(let seed=0;seed<15;seed++){
 const world={seed,time:0};previous=null;
 for(let step=0;step<16*192;step++){
  world.time=step*DAY/192;
  const c=realmClimate(world);
  if(c.temperature>=4){assert.equal(c.snow,0);assert(!['snow','blizzard','sleet','frost','icefog'].includes(c.kind));}
  if(c.temperature<0)assert.equal(c.rain,0,'frozen ordinary precipitation cannot add liquid rain');
  assert(c.snowCover>=0&&c.snowCover<=1);
  assert(c.rain>=0&&c.snow>=0&&c.hail>=0);
  assert.equal(c.front.kind,c.kind);
  assert.equal(c.weather,c.front.name);
  assert.equal(c.front.wet,c.rain+c.hail+c.snow>.025);
  if(c.kind==='sleet'){
   assert(c.rain>.025&&c.snow>.025);
   found.sleet??={...world};
  }
  if(c.kind==='hail'&&c.temperature>10)found.hail??={...world};
  if(c.kind==='blizzard')found.blizzard??={...world};
  if(c.temperature>2&&previous&&previous.snowCover>c.snowCover&&c.snowCover>.05)found.thaw??={...world};
  if(step%59===0){assert.deepEqual(realmClimate(structuredClone(world)),c);comparisons++;}
  previous=c;
 }
}
assert(comparisons>500);
for(const k of ['hail','sleet','blizzard','thaw'])assert(found[k],k);
for(const boundary of [1,4,8,12,16,253.25])for(const k of ['rain','snow','hail','snowCover']){
 assert(Math.abs(at(1,boundary-1e-6)[k]-at(1,boundary+1e-6)[k])<.0002,k+' should be continuous');
}
const off=realmClimate({...found.blizzard,options:{weatherIntensity:0}});
assert.equal(off.kind,'clear');assert.equal(off.front,null);
for(const k of ['rain','snow','hail','snowCover','wind','lightning'])assert.equal(off[k],0);

// The active chapter & campaign record keep the same seeded front through thaw.
const history=[],director={},emit=(_s,type,fields)=>history.push([type,fields]);
const unfixed={...fixed,front:{...fixed.front,kind:'sleet',name:'Sleet'}};
advanceWeatherEvents(warm,director,unfixed,emit);
const save=structuredClone(director);
advanceWeatherEvents(warm,save,fixed,emit);
advanceWeatherEvents(warm,save,fixed,emit);
assert.deepEqual(history.map(([t])=>t),['weather.started','weather.changed']);
assert.equal(save.weatherFront.kind,'rain');
assert.equal(history[0][1].event,history[1][1].event);

// Exercise particles on the actual render path: warm sleet draws rain only;
// real blizzards and warm thunderstorm hail still render their own effects.
function palette(world){
 const styles=[];
 const ctx=new Proxy({},{
  set(obj,k,v){if(k==='strokeStyle'||k==='fillStyle')styles.push(v);obj[k]=v;return true;},
  get(obj,k){return obj[k]??(()=>{});}
 });
 paintWorldPrecipitation(ctx,world,realmClimate(world),{x:0,y:0,w:800,h:450,scale:24},12,false);
 return styles.join(' ');
}
assert.match(palette(warm),/166,206,224/);
assert.doesNotMatch(palette(warm),/236,245,251|224,239,240/);
assert.match(palette(found.blizzard),/236,245,251/);
assert.match(palette(found.hail),/224,239,240/);
console.log('PASS: 13°C fixture, temperature/forecast/particles, warm hail, real blizzards, gradual thaw, disabled weather, and seeded campaign continuity.');
