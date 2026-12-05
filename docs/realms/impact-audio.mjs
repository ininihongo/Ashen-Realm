// Confirmed effects only. Input prediction, simulation, and save state do not
// depend on this player-local channel.
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const level=o=>o.inside?Math.max(0,Math.round(o.houseHeight??0)):0;
export const impactSpace=(a,b)=>(a.inside??null)===(b.inside??null)&&level(a)===level(b);
export const impactKind=f=>{
 if(f.sound===false||!f.impactId)return null;
 if(f.k==='townBell')return 'townBell';
 if(f.k==='townAlarm'||f.k==='watchMuster')return 'watchAlarm';
 if(f.k==='rally')return f.contact==='orc'?'orcRally':'goblinRally';
 if(f.contact==='guard'||f.contact==='shield')return f.k==='break'?'break':'block';
 if(f.contact==='door'||f.contact==='cover')return 'wood';
 if(f.contact==='gather')return f.material??'wood';
 if(f.k==='burst'||f.k==='magic')return 'magic';
 if(f.k==='heal'||f.k==='ward')return 'ward';
 return f.contact==='actor'?'hit':null;
};
export function createImpactReader(){
 let floor=0;
 const consumed=new Set();
 return {
  reset(id=0){floor=id;consumed.clear();},
  read(rows,latest,clock,eye,visible=()=>true){
   const results=[];
   // Keep a bounded watermark. Old network frames cannot replay after eviction.
   floor=Math.max(floor,(latest??0)-96);
   for(const id of consumed)if(id<=floor)consumed.delete(id);
   for(const f of rows){
    if(!f.impactId||f.impactId<=floor||consumed.has(f.impactId)||f.t>clock+.02)continue;
    consumed.add(f.impactId);
    const kind=impactKind(f),x=f.tx-eye.x,y=f.ty-eye.y;
    const distance=Math.hypot(x,y);
    if(kind&&clock-f.t<=.52&&distance<14&&impactSpace(f,eye)&&visible(f.tx,f.ty))
     results.push({kind,f,distance,x,y});
   }
   return results;
  }
 };
}
const palette={
 hit:[92,51,155,.13,'triangle',.66],wood:[167,56,420,.16,'triangle',.53],
 stone:[310,130,980,.12,'triangle',.66],foliage:[151,53,1390,.15,'sine',.78],water:[520,180,760,.17,'sine',.33],
 block:[770,370,1550,.20,'triangle',.42],break:[335,123,670,.18,'sawtooth',.40],
 magic:[230,64,820,.31,'sine',.63],ward:[540,880,680,.24,'sine',.20],
 orcRally:[138,107,490,.34,'sawtooth',.60],goblinRally:[324,229,970,.25,'sawtooth',.46],watchAlarm:[282,182,840,.28,'triangle',.48],townBell:[510,385,1800,.72,'sine',.62]
};
export function impactSettings(raw){
 return {muted:raw?.muted===true,volume:Number.isFinite(raw?.volume)?clamp(raw.volume,0,100):45};
}
export function createImpactAudio(Audio=globalThis.AudioContext??globalThis.webkitAudioContext){
 let ctx=null,master=null,noise=null,settings=impactSettings(),budgetAt=0,budget=0;
 return {
  settings(v){
   settings=impactSettings(v);
   if(master)master.gain.setTargetAtTime(settings.muted?0:settings.volume*.0036,ctx.currentTime,.028);
  },
  unlock(){
   if(!Audio||settings.muted)return;
   try{
    if(!ctx){
     ctx=new Audio();
     master=ctx.createGain();master.gain.value=settings.volume*.0036;master.connect(ctx.destination);
     noise=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*.38),ctx.sampleRate);
     const a=noise.getChannelData(0);let n=1359637;
     for(let i=0;i<a.length;i++){n=(Math.imul(n,1664525)+1013904223)>>>0;a[i]=(n/4294967295-.5)*2;}
    }
    if(ctx.state==='suspended')void ctx.resume().catch(()=>{});
   }catch{}
  },
  play(kind,strength=1,pan=0){
   const preset=palette[kind];
   if(!preset||ctx?.state!=='running'||settings.muted||settings.volume===0)return false;
   const at=ctx.currentTime;
   if(at-budgetAt>.12){budgetAt=at;budget=0;}
   if(budget++>=6)return false;
   const [pitch,tail,cut,life,type,mix]=preset,call=kind==='orcRally'||kind==='goblinRally'||kind==='watchAlarm';
   const output=ctx.createGain(),stereo=ctx.createStereoPanner?.();
   if(stereo){stereo.pan.value=clamp(pan,-.78,.78);output.connect(stereo);stereo.connect(master);}else output.connect(master);
   output.gain.value=clamp(strength,0,1)*.7;
   const osc=ctx.createOscillator(),tone=ctx.createGain();
   osc.type=type;osc.frequency.setValueAtTime(pitch,at);
   if(call){
    osc.frequency.exponentialRampToValueAtTime(pitch*1.28,at+life*.22);
    osc.frequency.exponentialRampToValueAtTime(pitch*.91,at+life*.48);
    osc.frequency.exponentialRampToValueAtTime(pitch*1.12,at+life*.65);
   }
   osc.frequency.exponentialRampToValueAtTime(tail,at+life);
   tone.gain.setValueAtTime(call?.015:.25*(1-mix)+.04,at);
   if(call){
    tone.gain.linearRampToValueAtTime(.20,at+life*.13);
    tone.gain.linearRampToValueAtTime(.055,at+life*.49);
    tone.gain.linearRampToValueAtTime(.145,at+life*.63);
   }
   tone.gain.exponentialRampToValueAtTime(.002,at+life);
   osc.connect(tone);tone.connect(output);
   const raw=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),grain=ctx.createGain();
   raw.buffer=noise;filter.type='bandpass';filter.frequency.value=cut;filter.Q.value=.65;
   grain.gain.setValueAtTime(.32*mix,at);grain.gain.exponentialRampToValueAtTime(.002,at+life*.75);
   raw.connect(filter);filter.connect(grain);grain.connect(output);
   osc.onended=()=>{output.disconnect();stereo?.disconnect();};
   osc.start(at);raw.start(at);osc.stop(at+life);raw.stop(at+life);
   return true;
  }
 };
}
