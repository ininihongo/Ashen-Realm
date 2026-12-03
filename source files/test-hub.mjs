import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validateHubQuests,hubQuestOffers} from './public/realms/campaign.mjs';
import {createRealm,enableDirector,applyRealm,advanceRealm} from './public/realms/sim.mjs';
// The live importer enforces a byte cap before it sees the parsed JSON.
const hubMaxBytes=65_536;
const hubFile=readFileSync('campaign/hub/quests.json');
assert(hubFile.length<=hubMaxBytes,'Hub catalog is '+hubFile.length+' UTF-8 bytes; live clients accept at most '+hubMaxBytes+'.');
const pack=JSON.parse(hubFile.toString('utf8'));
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

// The same pinned quest should survive a death and a reload, even without the Hub.
const rs=createRealm(123,3),rd=enableDirector(rs),rp=rs.players[2];
rd.hub={enabled:true,pack:validateHubQuests(pack)};
rs.buildings.home={id:'home',type:'flag',x:0,y:0,hp:100};
rs.buildings.other={id:'other',type:'flag',x:4,y:0,hp:100};
const resident=(id,extra={})=>({id,name:id,x:0,y:0,hp:100,settled:true,flag:'home',pack:{gold:6},...extra});
rs.people.old=resident('old',{leader:true});
rs.people.next=resident('next',{leader:true,inside:'hall'});
rs.people.a=resident('a');
rs.people.foreign=resident('foreign',{leader:true,flag:'other'});
const perform=(s,id,choice)=>applyRealm(s,2,{action:'npcQuest',id:'hub:'+id,choice});
assert(applyRealm(rs,2,{action:'hubOffer',id:'old',quest:supply.id}).ok);
assert(perform(rs,supply.id,'accept').ok);
delete rp.quests['hub:'+supply.id].hubFlag; // Upgrade an existing save from the first Hub release.
rs.people.old.hp=0;rd.hub.enabled=false;
const loaded=JSON.parse(JSON.stringify(rs)),lp=loaded.players[2];
lp.pack.stone=9;
assert(!perform(loaded,supply.id,'finish').ok,'must meet the successor in the same space');
const pinned=lp.quests['hub:'+supply.id];
assert.equal(pinned.person,'next','local leader preferred over resident or another town');
assert.equal(pinned.hubFlag,'home');assert.equal(pinned.qty,supply.quantity);
assert.equal(lp.pack.stone,9);
Object.assign(lp,{inside:'hall',x:0,y:0});
assert(perform(loaded,supply.id,'finish').ok);
assert(!perform(loaded,supply.id,'finish').ok);
assert.equal(lp.pack.stone,9-supply.quantity);
assert.equal(loaded.director.journal.filter(r=>r.type==='hub.quest_reassigned').length,1);
assert.equal(loaded.director.journal.filter(r=>r.type==='quest.completed').length,1);

const ruined=structuredClone(rs),ruinedQuest=ruined.players[2].quests['hub:'+supply.id];
ruinedQuest.state='offered';ruinedQuest.hubFlag='home';
delete ruined.buildings.home;
assert.match(perform(ruined,supply.id,'accept').message,/settlement was lost/);
assert.equal(ruinedQuest.state,'failed');
assert.equal(ruined.director.journal.filter(r=>r.type==='hub.quest_failed').length,1);
assert(!perform(ruined,supply.id,'accept').ok);
assert.equal(ruined.director.journal.filter(r=>r.type==='hub.quest_failed').length,1);

const ticked=structuredClone(rs),inJournal=ticked.players[2].quests['hub:'+supply.id];
ticked.players[2].nextRefresh=0;
advanceRealm(ticked,.2,[2]);
assert.equal(inJournal.person,'next','the journal updates in play without trying turn-in first');
assert.equal(inJournal.state,'active');

const pending=structuredClone(rs),waiting=pending.players[2].quests['hub:'+supply.id];
waiting.state='offered';waiting.hubFlag='home';
delete pending.people.old;delete pending.people.next;delete pending.people.a;
assert.match(perform(pending,supply.id,'accept').message,/No one/);
assert.equal(waiting.state,'offered');assert.equal(waiting.hubWaiting,true);
pending.people.newcomer=resident('newcomer');
assert(perform(pending,supply.id,'accept').ok);
assert.equal(waiting.person,'newcomer');assert(!waiting.hubWaiting);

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
 // Valid JSON at the exact live byte boundary should import, but one extra byte
 // must preserve the last valid pack. Include a multibyte title to distinguish bytes from characters.
 const atBoundary={...structuredClone(remote),revision:'boundary'};
 atBoundary.quests[0].title+=' ✦';
 const encoded=JSON.stringify(atBoundary);
 const padded=encoded+' '.repeat(hubMaxBytes-Buffer.byteLength(encoded));
 offset+=180_000;interrupt=()=>Promise.resolve(new Response(padded));
 const exact=await pull();assert(exact.ok&&!exact.error,'exactly 64 KiB should import');assert.equal(exact.revision,'boundary');
 offset+=180_000;interrupt=()=>Promise.resolve(new Response(padded+' '));
 const oversize=await pull();assert(oversize.ok&&oversize.error&&oversize.revision==='boundary');
 offset+=180_000;
 let unlock,pulling;
 const started=new Promise(res=>pulling=res);
 interrupt=()=>{pulling();return new Promise(res=>unlock=res);};
 const pending=pull();await started;
 assert((await liveAction('hubPreference',{enabled:false})).result.ok);
 unlock(Response.json(pack));
 assert(!(await pending).ok);
 const stopped=(await liveAction('status')).world.director.hub;
 assert.equal(stopped.enabled,false);assert.equal(stopped.pack.revision,'boundary');
 assert(!(await pull()).ok);
} finally {globalThis.fetch=realFetch;Date.now=realDate;}
console.log('Hub release: '+pack.quests.length+' quests, '+hubFile.length+'/'+hubMaxBytes+' UTF-8 bytes.');
console.log('PASS: data-only quest intake, physical progression, one-time rewards, opt-in, authorized host, throttled refresh, broken-payload rollback, updated catalog and safe disable during import, settlement succession and loss.');
