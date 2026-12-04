// Overhead speech uses real time and never becomes part of a world save.
export const SPEECH_LIMIT=180,SPEECH_FADE_MS=330;
const speechGraphemes=globalThis.Intl?.Segmenter?new Intl.Segmenter(undefined,{granularity:'grapheme'}):null;
function speechUnits(text){
 return speechGraphemes?Array.from(speechGraphemes.segment(text),q=>q.segment):Array.from(text);
}
export function cleanRealmSpeech(raw){
 if(typeof raw!=='string'||raw.length>1000)return null;
 const text=raw.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g,' ').replace(/\s+/gu,' ').trim();
 if(!text||speechUnits(text).length>SPEECH_LIMIT)return null;
 return text;
}
export function realmSpeechDuration(text){
 return Math.min(10_000,500*speechUnits(text.replace(/\s/gu,'')).length);
}
export function createRealmSpeechStore(){
 const rooms=new Map();let serial=0;
 function prune(r,now){
  r.rows=r.rows.filter(q=>q.end>now);
  for(const [id,set] of r.rate)if(set.at(-1)<=now-3000)r.rate.delete(id);
  for(const [key,at] of r.receipts)if(at<=now-14_000)r.receipts.delete(key);
 }
 return {
  has:room=>rooms.has(room),
  say(room,speaker,raw,now,nonce=null){
   const text=cleanRealmSpeech(raw);
   if(!text)return {ok:false,message:'Write a message of up to '+SPEECH_LIMIT+' characters.'};
   let r=rooms.get(room);
   if(!r){
    if(rooms.size>=48)rooms.delete(rooms.keys().next().value);
    r={rows:[],rate:new Map(),receipts:new Map()};rooms.set(room,r);
   }else{rooms.delete(room);rooms.set(room,r);}
   prune(r,now);
   const receipt=typeof nonce==='string'&&/^[a-z0-9-]{1,60}$/.test(nonce)?speaker+':'+nonce:null;
   if(receipt&&r.receipts.has(receipt))return {ok:true};
   const recent=(r.rate.get(speaker)??[]).filter(at=>at>now-3000);
   if(recent.length>=5)return {ok:false,message:'Give the other players a moment before sending again.'};
   r.rate.set(speaker,[...recent,now]);
   if(receipt)r.receipts.set(receipt,now);
   const id=++serial,hold=now+realmSpeechDuration(text);
   const mine=r.rows.filter(q=>q.speaker===speaker);
   if(mine.length>=6)r.rows.splice(r.rows.indexOf(mine[0]),1);
   r.rows.push({id,speaker,text,hold,end:hold+SPEECH_FADE_MS});
   if(r.rows.length>40)r.rows.shift();
   return {ok:true};
  },
  view(room,now,visible=()=>true){
   const r=rooms.get(room);if(!r)return [];
   prune(r,now);
   return r.rows.filter(q=>visible(q.speaker)).map(q=>({id:q.id,speaker:q.speaker,text:q.text,hold:q.hold-now,end:q.end-now}));
  }
 };
}
export function createRealmSpeechOverlay(layer){
 let rows=[],groups=new Map();
 function receive(payload,now){
  if(!Array.isArray(payload))return;
  const prior=new Map(rows.map(q=>[q.id,q]));
  rows=payload.slice(-40).flatMap(q=>{
   if(!q||!Number.isSafeInteger(q.id)||typeof q.speaker!=='string'||typeof q.text!=='string'||
      !Number.isFinite(q.hold)||!Number.isFinite(q.end)||q.end<=0)return [];
   const previous=prior.get(q.id);
   return [previous??{...q,hold:now+q.hold,end:now+q.end}];
  });
 }
 return {
  active:()=>!!(rows.length||groups.size),
  receive,
  clear(){rows=[];groups.clear();layer.replaceChildren();},
  frame(now,project,width,height){
   if(!rows.length&&!groups.size)return;
   rows=rows.filter(q=>q.end>now);
   const current=new Map();
   for(const q of rows){let row=current.get(q.speaker);if(!row)current.set(q.speaker,row=[]);row.push(q);}
   for(const [id,g] of groups)if(!current.has(id)){g.stack.remove();groups.delete(id);}
   for(const [id,list] of current){
    const p=project(id);if(!p){
     const g=groups.get(id);if(g)g.stack.hidden=true;
     continue;
    }
    let g=groups.get(id);
    if(!g){
     const stack=layer.ownerDocument.createElement('div');stack.className='speech-stack';stack.dir='auto';
     layer.append(stack);g={stack,bubbles:new Map()};groups.set(id,g);
    }
    g.stack.hidden=false;
    const max= Math.min(120,width*.34);
    g.stack.style.left=Math.round(Math.max(max,Math.min(width-max,p.x)))+'px';
    g.stack.style.top=Math.round(Math.max(24,Math.min(height-16,p.y)))+'px';
    g.stack.classList.toggle('speech-self-fp',!!p.firstPerson);
    const active=new Set(list.map(q=>q.id));
    for(const [key,b] of g.bubbles)if(!active.has(key)){b.remove();g.bubbles.delete(key);}
    for(const q of list){
     let b=g.bubbles.get(q.id);
     if(!b){
      b=layer.ownerDocument.createElement('div');b.className='speech-bubble';b.dir='auto';b.textContent=q.text;
      g.stack.append(b);g.bubbles.set(q.id,b);
     }
     b.style.opacity=now<=q.hold?'1':String(Math.max(0,(q.end-now)/SPEECH_FADE_MS));
    }
   }
  }
 };
}
