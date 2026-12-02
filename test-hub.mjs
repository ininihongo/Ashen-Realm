import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validateHubQuests,hubQuestOffers} from './public/realms/campaign.mjs';
import {createRealm,enableDirector,applyRealm,advanceRealm} from './public/realms/sim.mjs';
const pack=JSON.parse(readFileSync('campaign/hub/quests.json','utf8'));
assert.equal(validateHubQuests(pack)?.quests.length,pack.quests.length);
assert(pack.quests.length>=8);
for(const edit of [
 p=>p.quests.push(p.quests[0]),p=>p.quests[0].quantity=1000,p=>p.quests[0].item='gold',
 p=>p.quests[0].script='never execute',p=>p.quests[1].distance=999,
 p=>p.quests[0].brief='\nMultiline injected text',p=>p.quests[0].id='__proto__'
]){const v=structuredClone(pack);edit(v);assert.equal(validateHubQuests(v),null);}
const s=createRealm(123,3),d=enableDirector(s),p=s.players[2];
s.localDialogue=true;
const n=s.people.n={id:'n',name:'Lantern Keeper',x:0,y:0,hp:100,settled:true,flag:'f',leader:true,pack:{gold:6}};
s.buildings.f={id:'f',type:'flag',flag:'f',x:0,y:0,radius:1,hp:100};p.pack.stone=9;
const offer=(quest)=>applyRealm(s,2,{action:'hubOffer',id:n.id,quest});
const qaction=(id,choice)=>applyRealm(s,2,{action:'npcQuest',id:'hub:'+id,choice});
const supply=pack.quests.find(q=>q.kind==='supplies'&&q.giver==='leader'),scout=pack.quests.find(q=>q.kind==='scout'&&q.giver==='leader');
assert(!offer(supply.id).ok);
d.hub={enabled:true,pack:validateHubQuests(pack)};
assert(!offer(pack.quests.find(q=>q.giver==='resident').id).ok,'respects assigned NPC role');
assert(hubQuestOffers(s,p,n).some(q=>q.id===supply.id));assert(offer(supply.id).ok);
assert(!offer(supply.id).ok,'one offer per hero');
assert(qaction(supply.id,'accept').ok);
d.hub.pack={...d.hub.pack,revision:'new',quests:[]};d.hub.enabled=false;
assert(qaction(supply.id,'finish').ok,'pinned quest is still playable with new pack or sync off');
assert.equal(p.pack.stone,4);
assert(!qaction(supply.id,'finish').ok,'no repeated payout');
d.hub={enabled:true,pack:validateHubQuests(pack)};
assert(offer(scout.id).ok);assert(qaction(scout.id,'accept').ok);
assert(!qaction(scout.id,'finish').ok);
const q=p.quests['hub:'+scout.id];Object.assign(p,q.target);advanceRealm(s,.2,[2]);assert(q.visited);
Object.assign(p,{x:0,y:0,inside:null});Object.assign(n,{x:0,y:0,inside:null});assert(qaction(scout.id,'finish').ok);
assert(d.journal.some(r=>r.type==='hub.quest_offered'));

process.env.EMBER_SELFTEST='1';
const {handler,DB}=await import('./worker/preview.mjs');
const env={DB,ASHEN_SELF_HOSTED:true};
const owner='hub-owner';
const api=(path,body,id=owner)=>handler.fetch(new Request('https://hub-test.example'+path,{method:'POST',
 headers:{'content-type':'application/json','oai-authenticated-user-id':id},body:JSON.stringify(body)}),env).then(x=>x.json());
const live=await api('/api/realms',{action:'create'});assert(live.ok);
const liveAction=(action,extra={})=>api('/api/realms',{key:live.key,action,...extra});
const pull=(force=false,id=owner)=>api('/api/campaign-source',{key:live.key,force},id);
const realFetch=globalThis.fetch,realDate=Date.now;
let count=0,offset=0,remote=pack,interrupt=null;
Date.now=()=>realDate()+offset;
try {
 globalThis.fetch=async(url)=>{
  count++;assert.match(url,/^https:\/\/raw\.githubusercontent\.com\/ininihongo\/Ashen-Realm\/main\/campaign\//);
  if(String(url).endsWith('/hub/quests.json'))return interrupt?interrupt():Response.json(remote);
  return new Response('',{status:404});
 };
 assert(!(await pull()).ok);assert.equal(count,0);
 assert(!(await api('/api/local-hub',{})).ok);assert.equal(count,0);
 assert((await liveAction('hubPreference',{enabled:true})).result.ok);
 assert(!(await pull(true,'unrelated-account')).ok);assert.equal(count,0);
 assert.equal((await pull(true)).revision,pack.revision);assert.equal(count,3);
 assert((await pull()).cached);assert.equal(count,3,'no repeated network requests');
 assert.equal((await liveAction('status')).world.director.hub.pack.quests.length,pack.quests.length);
 offset+=180_000;remote={...pack,revision:'smuggled',quests:[{...pack.quests[0],script:'not allowed'}]};
 const bad=await pull();assert(bad.ok&&bad.error&&bad.revision===pack.revision);
 offset+=180_000;remote={...pack,revision:'second-release',quests:pack.quests.slice(1)};
 assert.equal((await pull()).revision,'second-release');
 offset+=180_000;
 let unlock,pulling;
 const started=new Promise(res=>pulling=res);
 interrupt=()=>{pulling();return new Promise(res=>unlock=res);};
 const pending=pull();await started;
 assert((await liveAction('hubPreference',{enabled:false})).result.ok);
 unlock(Response.json(pack));
 assert(!(await pending).ok);
 const stopped=(await liveAction('status')).world.director.hub;
 assert.equal(stopped.enabled,false);assert.equal(stopped.pack.revision,'second-release');
 assert(!(await pull()).ok);
} finally {globalThis.fetch=realFetch;Date.now=realDate;}
console.log('PASS: data-only quest intake, physical progression, one-time rewards, opt-in, authorized host, throttled refresh, broken-payload rollback, updated catalog and safe disable during import.');
