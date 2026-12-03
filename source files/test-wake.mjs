import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
process.env.EMBER_SELFTEST='1';
const {handler,DB}=await import('./worker/preview.mjs');
const env={DB},tasks=[],ctx={waitUntil:p=>tasks.push(p)};
const request=(path,who,body)=>handler.fetch(new Request('https://realm.example'+path,{method:'POST',
 headers:{'Content-Type':'application/json',...(who?{'oai-authenticated-user-id':who}:{})},body:JSON.stringify(body)}),env,ctx).then(r=>r.json());
const game=(who,body)=>request('/api/realms',who,body);
const rpc=(who,method,params)=>request('/mcp',who,{id:1,jsonrpc:'2.0',method,params});
const h=await game('owner',{action:'create'}),realm=h.party.room,key=h.key;
const act=a=>game('owner',{...a,key});
assert((await rpc(null,'initialize')).result.capabilities.events);
assert.equal((await rpc(null,'server/discover')).result.resultType,'complete');
const queue=who=>rpc(who,'tools/call',{name:'ashen_radio_queue',arguments:{realm}}).then(r=>JSON.parse(r.result.content[0].text));
assert.equal((await queue(null)).code,'site_sign_in_missing');
assert.equal((await queue('stranger')).code,'realm_not_available_to_this_account');
assert.equal((await queue('owner')).code,'wake_disabled');
assert.equal((await rpc(null,'events/list')).result.events[0].name,'realm.radio.requested');
const auth={mode:'webhook',url:'https://chatgpt.com/test-radio',secret:'whsec_'+Buffer.alloc(32,45).toString('base64')};
const want={name:'realm.radio.requested',arguments:{realm},delivery:auth};
assert((await rpc('owner','events/subscribe',want)).error);
assert(!(await act({action:'partyWake',enabled:true})).result.ok);
await act({action:'dmMode',mode:'manual'});
assert((await act({action:'partyWake',enabled:true})).result.ok);
assert((await rpc(null,'events/subscribe',want)).error);
assert((await rpc('guest','events/subscribe',want)).error);
assert((await rpc('owner','events/subscribe',{...want,delivery:{...auth,url:'https://chatgpt.com.evil.example/callback'}})).error);
const original=globalThis.fetch,received=[];let verify=0,fail=1;
try{
 globalThis.fetch=async (url,o)=>{
  assert.equal(url,auth.url);assert.equal(o.redirect,'error');
  const id=o.headers['webhook-id'],time=o.headers['webhook-timestamp'];
  assert.equal(o.headers['webhook-signature'],'v1,'+createHmac('sha256',Buffer.alloc(32,45)).update(id+'.'+time+'.'+o.body).digest('base64'));
  assert(!o.body.includes(key)&&!o.body.includes(h.invite));
  const p=JSON.parse(o.body);
  if(p.type==='verification'){verify++;return Response.json({challenge:p.challenge});}
  received.push(p);
  assert.deepEqual(Object.keys(p.data).sort(),['category','realm','request']);
  assert.equal(p.data.realm,realm);
  if(fail-- >0)return new Response(null,{status:500});
  return new Response(null,{status:204});
 };
 const sub=await rpc('owner','events/subscribe',want);assert(sub.result?.id&&sub.result.refreshBefore);
 assert.equal((await rpc('owner','events/subscribe',want)).result.id,sub.result.id);
 assert.equal(verify,1);
 assert.deepEqual(await queue('owner'),{ok:true,subscribed:true,pending:[]});
 const q=await act({action:'chat',text:'Can you hear the river?',nonce:'q1'});assert(q.result.ok);
 assert.equal(tasks.length,1);
 await Promise.all(tasks.splice(0));
 assert.equal(received.length,2);
 assert.equal(received[0].eventId,received[1].eventId);
 assert.equal(received[0].data.category,'dialogue');
 assert.deepEqual((await queue('owner')).pending,[{request:received[0].data.request,category:'dialogue'}]);
 const tool=(account,p)=>rpc(account,'tools/call',{name:'ashen_radio_request',arguments:{realm,request:received.at(-1).data.request,...p}}).then(r=>JSON.parse(r.result.content[0].text));
 assert(!(await tool('guest',{action:'read'})).ok);
 assert.equal((await tool('owner',{action:'read'})).text,'Can you hear the river?');
 assert((await tool('owner',{action:'reply',text:'Clear as a bell.'})).ok);
 assert.equal((await queue('owner')).pending.length,0);
 assert(!(await tool('owner',{action:'reply',text:'Repeat.'})).ok);
 assert((await act({action:'status'})).world.director.reports.some(v=>v.text==='Clear as a bell.'));
 const dev=await act({action:'partyEvent',text:'A small fictional earthquake, please.'});assert(dev.result.ok);
 await Promise.all(tasks.splice(0));
 assert.equal(received.at(-1).data.category,'event');
 assert((await tool('owner',{action:'resolve',kind:'earthquake'})).ok);
 assert(!(await tool('owner',{action:'resolve',kind:'earthquake'})).ok);
 assert((await act({action:'partyWake',enabled:false})).result.ok);
 await act({action:'chat',text:'After opt out.'});assert.equal(tasks.length,0);
 assert.equal((await rpc('owner','events/unsubscribe',want)).error,undefined);
 assert((await act({action:'partyWake',enabled:true})).result.ok);
 await act({action:'chat',text:'After unsubscribing.'});
 await Promise.all(tasks.splice(0));assert.equal(received.length,3);
}finally{globalThis.fetch=original;}
globalThis.fetch=async (url,o)=>{
 assert.equal(url,'https://callbacks.us.openai.com/events');
 return Response.json({challenge:JSON.parse(o.body).challenge});
};
try{assert((await rpc('owner','events/subscribe',{...want,delivery:{...auth,url:'https://callbacks.us.openai.com/events'}})).result?.id);}finally{globalThis.fetch=original}
console.log('PASS: Worker MCP Events catalog, signed callback challenge, bounded retry, owner and realm gates, minimal event, authorized and idempotent in-game resolution, disable and unsubscribe.');
