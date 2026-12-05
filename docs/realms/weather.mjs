// Seeded passages, not independent slot rerolls. Each block owns its own bounded
// sequence, so looking at a late save never replays the intervening years.
export const REALM_WEATHER_SLOTS_PER_DAY=4;
const WEATHER_BLOCK=3;
const weatherWeights=Object.freeze([
 {clear:21,overcast:9,breeze:7,fog:7,drizzle:17,rain:24,heavy:4,thunder:2,hail:2,sleet:4,frost:3},
 {clear:35,overcast:9,breeze:9,fog:4,drizzle:10,rain:23,heavy:3,thunder:3,hail:1,heatwave:3},
 {clear:21,overcast:11,breeze:10,fog:12,drizzle:13,rain:22,heavy:3,thunder:2,hail:1,sleet:3,frost:2},
 {clear:14,overcast:9,breeze:5,sleet:7,snow:44,blizzard:2,frost:13,icefog:6}
]);
const weatherKinds=['clear','overcast','breeze','fog','drizzle','rain','heavy','thunder','hail','heatwave','sleet','snow','blizzard','frost','icefog'];
const dangerousWeather=new Set(['thunder','hail','heatwave','blizzard']);
const wetWeather=new Set(['drizzle','rain','heavy','thunder','hail','sleet','snow','blizzard']);
const weatherLabels={clear:'Clear skies',overcast:'Overcast',breeze:'Wind',fog:'Fog',drizzle:'Drizzle',rain:'Rain',
 heavy:'Heavy rain',thunder:'Thunderstorm',hail:'Hail',heatwave:'Heat wave',sleet:'Sleet',snow:'Snow',blizzard:'Blizzard',frost:'Frost',icefog:'Freezing fog'};

function weatherRandom(seed,x,y,salt){
 let h=(seed^Math.imul(x,0x9e3779b1)^Math.imul(y,0x85ebca77)^Math.imul(salt,0xc2b2ae3d))>>>0;
 h=Math.imul(h^(h>>>16),0x7feb352d);h=Math.imul(h^(h>>>15),0x846ca68b);
 return ((h^(h>>>16))>>>0)/4294967296;
}
function weatherMod(n,r){return (n%r+r)%r;}
function weatherSample(s,first,phaseOfDay,lastDanger){
 const phase=phaseOfDay((first+.5)/REALM_WEATHER_SLOTS_PER_DAY),season=Math.floor(phase),t=phase-season;
 const seasonWeights=weatherWeights[weatherMod(season,4)];
 // A shoulder front can cross a season seam without switching character.
 const shift=t>.88?1:t<.12?-1:0;
 const mix=shift>0?(t-.88)*2:shift<0?(.12-t)*2:0;
 const shoulder=weatherWeights[weatherMod(season+shift,4)];
 let choices=weatherKinds.map(kind=>({kind,weight:(seasonWeights[kind]??0)*(1-mix)+(shoulder[kind]??0)*mix}));
 if(lastDanger)choices=choices.filter(v=>!dangerousWeather.has(v.kind));
 let roll=weatherRandom(s.seed,first,503,19)*choices.reduce((n,v)=>n+v.weight,0);
 for(const {kind,weight} of choices){roll-=weight;if(roll<0)return kind;}
 return 'clear';
}
const weatherCache=new WeakMap();
export function weatherFrontForSlot(s,slot,phaseOfDay){
 slot=Math.max(0,Math.trunc(slot||0));
 const block=Math.floor(slot/WEATHER_BLOCK),start=block*WEATHER_BLOCK;
 const phase=[phaseOfDay((start+.5)/REALM_WEATHER_SLOTS_PER_DAY),phaseOfDay((start+2.5)/REALM_WEATHER_SLOTS_PER_DAY)];
 const key=[s.seed,phase[0],phase[1],block].join('/');
 let state=weatherCache.get(s);
 if(!state){state=new Map();weatherCache.set(s,state);}
 let entries=state.get(key);
 if(!entries){
  entries=[];
  let priorDanger=false;
  for(let first=start;first<start+WEATHER_BLOCK;){
   const kind=weatherSample(s,first,phaseOfDay,priorDanger),severe=dangerousWeather.has(kind),roll=weatherRandom(s.seed,first,521,51);
   // Ordinary systems last hours. The severe list stays both rare and short.
   const span=severe?1:roll<.22?3:roll<.73?2:1;
   const end=Math.min(start+WEATHER_BLOCK,first+span),angle=weatherRandom(s.seed,first,535,57)*Math.PI*2;
   const front=Object.freeze({id:'weather-'+first+'-'+kind,kind,name:weatherLabels[kind],severity:severe?'severe':kind==='heavy'?'strong':'ordinary',
    startSlot:first,endSlot:end,wet:wetWeather.has(kind),wind:Object.freeze({x:Math.cos(angle),y:Math.sin(angle)})});
   for(let k=first;k<end;k++)entries.push(front);
   priorDanger=severe;first=end;
  }
  if(state.size>=12)state.delete(state.keys().next().value);
  state.set(key,entries);
 }
 return entries[slot-start];
}

// Persist only the current front. The campaign journal already bounds history.
// Quiet conditions close an episode without adding a new weather report.
export function advanceWeatherEvents(s,d,climate,emit){
 const next=climate?.front?.kind!=='clear'?climate?.front??null:null;
 const prior=d.weatherFront??null;
 const details=f=>({event:f.id,kind:f.kind,name:f.name,severity:f.severity,startSlot:f.startSlot,endSlot:f.endSlot,wind:f.wind});
 if(prior?.id===next?.id){
  if(prior&&next&&(prior.kind!==next.kind||prior.wet!==next.wet||prior.severity!==next.severity)){
   d.weatherFront={...next,enteredAt:prior.enteredAt};
   if(prior.kind!==next.kind)emit(s,'weather.changed',{...details(next),previousKind:prior.kind,season:climate.season});
  }
  return null;
 }
 if(prior)emit(s,'weather.ended',{...details(prior),endingSlot:climate?.slot??prior.endSlot});
 d.weatherFront=next?{...next,enteredAt:s.time}:null;
 if(next)emit(s,'weather.started',{...details(next),season:climate.season});
 return {started:next,ended:prior};
}
