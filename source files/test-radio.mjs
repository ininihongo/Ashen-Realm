import assert from 'node:assert/strict';
import {radioContext,radioMutation} from './public/realms/radio.mjs';
import {createRealm,enableDirector,applyAutomaticRadio} from './public/realms/sim.mjs';

process.env.EMBER_SELFTEST='1';
const {handler,DB}=await import('./worker/preview.mjs');
const env={DB}, configured={DB,ASHEN_MODEL_ENABLED:'yes',ASHEN_OPENAI_API_KEY:'fixture-not-a-real-credential'};
const request=(p,body,auth=env,ctx)=>handler.fetch(new Request('https://realm.example'+p,{method:'POST',
headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),auth,ctx).then(x=>x.json());
const play=(a,b,ctx)=>request('/api/realms',a,b,ctx);
const first=await play({action:'create'});assert(!first.modelReady);
const mode=await play({key:first.key,action:'dmMode',mode:'model'});assert(!mode.result.ok);
const local=await play({key:first.key,action:'chat',text:'Can you hear me?',nonce:'message'});
assert.equal(local.world.director.reports.filter(r=>r.kind==='reply'&&r.source==='local').length,1);
assert(!JSON.stringify(local).includes(configured.ASHEN_OPENAI_API_KEY));
const tasks=[];
const original=globalThis.fetch;
try {
 let calls=0,resolve;
 const wait=new Promise(r=>resolve=r);
 globalThis.fetch=async(url,options)=>{
  calls++;assert.equal(url,'https://api.openai.com/v1/responses');
  const b=JSON.parse(options.body);
  assert.equal(b.store,false);assert.equal(b.text.format.strict,true);assert(!b.input.includes(first.key));
  assert.equal(b.max_output_tokens,320);
  await wait;
  return Response.json({status:'completed',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify({reply:'The beacon is lit. I hear you.',job:null,decision:null,quest_kind:null,quest_title:null,quest_text:null})}]}]});
 };
 const room=await play({action:'create'},configured);assert(room.modelReady);
 await play({key:room.key,action:'dmMode',mode:'model'},configured);
 const one=await play({key:room.key,action:'chat',text:'Calling across the frontier.',nonce:'one'},configured,{waitUntil:p=>tasks.push(p)});
 assert.equal(tasks.length,1);assert(one.world.director.reports.some(r=>r.radioPending&&!r.reply));
 const repeat=await play({key:room.key,action:'chat',text:'Calling across the frontier.',nonce:'one'},configured,{waitUntil:p=>tasks.push(p)});
 assert.equal(tasks.length,1);assert.equal(repeat.world.director.reports.length,1);
 const throttle=await play({key:room.key,action:'chat',text:'Second hail.',nonce:'two'},configured,{waitUntil:p=>tasks.push(p)});
 assert(throttle.world.director.reports.some(r=>r.kind==='reply'&&r.source==='local'));
 resolve();await Promise.all(tasks);
 const done=await play({key:room.key,action:'status'},configured);
 assert(done.world.director.reports.some(r=>r.text==='The beacon is lit. I hear you.'&&r.source==='model'));
 assert.equal(calls,1);
}finally{globalThis.fetch=original;}
{
 const s=createRealm(123);const d=enableDirector(s);d.radioMode='local';
 s.people.a={id:'a',name:'Aster',home:'home',flag:'flag',job:'forge',settled:true,hp:100,x:0,y:0};
 s.buildings.forge={type:'smith'};
 d.reports=[{id:'r1',kind:'question',person:'a',text:'What can you make?'}];d.serial=1;
 const c=radioContext(s,'r1');
 assert.equal(radioMutation(c,{reply:'I make armor.',job:'bank',quest_kind:'hunt',quest_title:'An invented war',quest_text:'Send raiders.'}).job,null);
 assert.equal(radioMutation(c,{reply:'I make armor.',decision:'accepted'}).acceptedDecision,null);
 assert(applyAutomaticRadio(s,'r1'));assert(d.reports.at(-1).text.includes('forge'));
}
console.log('PASS: local fallback, explicit per-realm opt-in, hosted model radio behind a server secret, nonblocking request, one reply, throttling and campaign validation.');
