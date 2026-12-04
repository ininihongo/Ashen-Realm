import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {once} from 'node:events';
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {gzipSync,gunzipSync} from 'node:zlib';
import {syncCampaignSaves} from './worker/github-saves.mjs';
import {createImpactReader} from './public/realms/impact-audio.mjs';
import {checkTransfer} from './worker/local-transfer.mjs';

const dir=mkdtempSync(join(tmpdir(),'ashen-host-test-')),other=mkdtempSync(join(tmpdir(),'ashen-other-host-'));
const port=18000+Math.floor(Math.random()*10000),base='http://127.0.0.1:'+port;
const env={...process.env,ASHEN_PORT:String(port),ASHEN_DATA_DIR:dir,ASHEN_SAVE_REPOSITORY:'',ASHEN_GITHUB_TOKEN:''};
const otherEnv={...env,ASHEN_PORT:String(port+10000),ASHEN_DATA_DIR:other};
const launch=(e)=>spawn(process.execPath,['worker/local-host.mjs'],{env:e,stdio:['ignore','pipe','inherit']});
async function ready(child){
 await Promise.race([once(child.stdout,'data').then(([s])=>assert.match(String(s),/ready/)),once(child,'exit').then(()=>{throw Error('Local host failed');})]);
}
const route=async (b,cookie,body,path='/api/realms',origin=b,extra={})=>
 fetch(b+path,{method:'POST',headers:{origin,cookie,'Content-Type':'application/json',...extra},body:JSON.stringify(body)}).then(r=>r.json());
const identity=async b=>{const r=await fetch(b);assert.match(await r.text(),/data-edition="self-hosted"/);return r.headers.get('set-cookie').split(';')[0];};
let proc=launch(env),fresh;
try{
 await ready(proc);fresh=launch(otherEnv);await ready(fresh);
 const b=base, b2='http://127.0.0.1:'+otherEnv.ASHEN_PORT;
 const host=await identity(b),guest=await identity(b),stranger=await identity(b),foreign=await identity(b2);
 const cmd=(cookie,body)=>route(b,cookie,body);
 const game=await cmd(host,{action:'create'}),source=await route(b2,foreign,{action:'create'});
 assert(game.ok&&game.world.localDialogue&&game.party.canInvite&&!game.invite);
 assert.equal(game.world.biomeEcology,1,'new hosted worlds enable the ecology layer');
 assert(Object.keys(game.world.frontier?.sites??{}).length>=2&&Object.keys(game.world.roads).length>20,'standalone host includes starter communities and roads');
 const settings=(cookie,body,origin=b)=>route(b,cookie,body,'/api/local-settings',origin);
 const backupStatus=()=>fetch(b+'/api/local-settings',{headers:{cookie:host}}).then(r=>r.json());
 assert.deepEqual(await backupStatus(),{ok:true,configured:false,repository:null,last:null,saving:false,checking:false});
 assert.equal((await fetch(b+'/api/local-settings')).status,403);
 assert(!(await settings(host,{action:'sync'})).ok);
 assert(!(await settings(host,{action:'disconnect'},'https://elsewhere.example')).ok);
 assert.match((await settings(host,{action:'connect',repository:'https://elsewhere.example/repo',token:'ignored'})).error,/GitHub repository/);
 assert((await settings(host,{action:'disconnect'})).ok);
 const hostCmd=(action,more)=>cmd(host,{action,key:game.key,...more});
 const foreignCmd=(action,more)=>route(b2,foreign,{action,key:source.key,...more});
 let r=await hostCmd('chat',{text:'unused'});assert(!r.result.ok);
 const forged=await route(b,stranger,{action:'status',key:game.key},'/api/realms',b,{'oai-authenticated-user-id':'local:'+host.split('=')[1].split('.')[0]});
 assert(!forged.ok);
 assert(!(await route(b,host,{action:'create'},'/api/realms','https://wrong.example')).ok);
 const room=game.party.room;
 assert((await foreignCmd('partyStock',{targetRole:2,item:'wood',amount:20})).result.ok);
 async function transfer(kind){
  const x=await route(b2,foreign,{kind,key:source.key},'/api/local-transfer');
  assert.equal(x.format,'ashen-transfer-v1');assert.throws(()=>checkTransfer(JSON.stringify(x),'0'.repeat(64)));
  const stage=(fingerprint)=>route(b,host,{file:JSON.stringify(x),fingerprint},'/api/local-stage');
  assert(!(await stage('0'.repeat(64))).ok);
  const result=await stage(x.sender);
  assert(result.ok,result.error);assert.equal(result.kind,kind);
  assert.match(result.code,/^[a-f0-9]{32}$/);assert.equal((await stage(x.sender)).code,result.code);
  return result.code;
 }
 assert((await foreignCmd('partyStock',{targetRole:2,item:'scrollLance',amount:1})).result.ok);
 assert((await foreignCmd('partyStock',{targetRole:2,item:'wand',amount:1})).result.ok);
 assert((await foreignCmd('learnSpell',{spell:'lance'})).result.ok);
 assert((await foreignCmd('readySpell',{spell:'lance'})).result.ok);
 assert((await foreignCmd('equip',{item:'wand'})).result.ok);
 const pal=await transfer('player');
 let invite=(await hostCmd('partyInvite',{kind:'player'})).result;
 const inviteRequest={action:'partyJoin',room,token:invite.token,home:pal,name:'Friend'};
 const joined=await cmd(guest,inviteRequest);assert(joined.ok,joined.error);
 assert.equal(joined.world.players[joined.role].pack.wood,source.world.players[2].pack.wood+20);
 assert(!(await cmd(stranger,inviteRequest)).ok);
 assert.deepEqual(joined.world.players[joined.role].learnedSpells,['lance']);
 assert.equal(joined.world.players[joined.role].readySpell,'lance');
 const cast=await cmd(guest,{action:'spell',room,spell:'lance',aim:[0,1]});
 assert(cast.ok&&cast.result.ok,cast.result?.message??cast.error);
 assert.equal(cast.world.players[joined.role].combatCue.range,12);
 assert(cast.world.players[joined.role].mana<90);
 const watch=await hostCmd('status');
 assert.equal(watch.world.players[joined.role].combatCue.range,12);
 assert((await hostCmd('partyStock',{targetRole:joined.role,item:'salmonberry',amount:1})).result.ok);
 const provisions=await cmd(guest,{action:'packForage',room,item:'salmonberry'});
 assert(provisions.result.ok,provisions.result.message);
 assert.equal(provisions.world.players[joined.role].pack.salmonberry,undefined);
 assert.equal((await cmd(guest,{action:'status',room})).world.players[joined.role].pack.food,joined.world.players[joined.role].pack.food+1);

 const look=await cmd(guest,{action:'status',room,aim:[-.6,.8]});
 assert.equal(look.world.players[joined.role].aimX,-.6);
 const remote=(await hostCmd('status')).world.players[joined.role];
 assert.equal(remote.aimX,-.6);assert.equal(remote.aimY,.8);
 assert.equal(remote.x,joined.world.players[joined.role].x);assert.equal(remote.y,joined.world.players[joined.role].y);
 assert(!(await cmd(guest,{action:'partyStock',room,targetRole:2,item:'wood',amount:1})).result.ok);
 assert((await hostCmd('partyPerms',{targetRole:joined.role,permissions:['ghost','kick','event'],aiAllowed:true})).result.ok);
 assert((await cmd(guest,{action:'partyGhost',room})).result.ok);
 assert((await hostCmd('status')).world.players[joined.role].ghost);
 assert((await cmd(guest,{action:'partyEvent',room,mode:'direct',kind:'earthquake'})).result.ok);
 assert(!(await cmd(guest,{action:'partyKick',room,targetRole:2})).result.ok);
 const world=await transfer('world');
 invite=(await hostCmd('partyInvite',{kind:'world'})).result;
 const joinedWorld=await cmd(stranger,{action:'partyJoin',room,token:invite.token,home:world,name:'Another traveler'});
 assert(joinedWorld.ok,joinedWorld.error);
 const a=await hostCmd('partyAnnex',{targetRole:joinedWorld.role,approve:true});
 assert(a.result.ok,a.result.message);assert(a.world.atlas.length===1);
 assert(!(await cmd(stranger,{action:'status',key:world})).ok);
 // Actual SQLite state and login survive process restart.
 proc.kill();await once(proc,'exit');
 {
  // Seed only an inn and an innkeeper in this disposable server save. Keep
  // the real joined profiles, cookies, and all original party authorization.
  const seed=new DatabaseSync(join(dir,'worlds.sqlite'));
  const row=seed.prepare('SELECT id,state FROM rooms WHERE p2=?').get(game.key);
  const g=JSON.parse(row.state.startsWith('gz:')?gunzipSync(Buffer.from(row.state.slice(3),'base64')).toString():row.state);
  const w=g.world,p=w.players[joined.role],host=w.players[2],x=p.x,y=p.y;
  w.buildings.fixtureInn={id:'fixtureInn',type:'tavern',flag:'fixtureInnFlag',radius:2,x,y,hp:100,facing:0,stock:{food:1}};
  w.buildings.fixtureInnFlag={id:'fixtureInnFlag',type:'flag',flag:'fixtureInnFlag',owner:2,radius:.5,x:x-5,y:y-5,hp:100,stock:{}};
  w.people.fixtureKeeper={id:'fixtureKeeper',name:'Innkeeper',job:'fixtureInn',flag:'fixtureInnFlag',x:x-.3,y,inside:'fixtureInn',hp:100,settled:true,pack:{},mealUntil:w.time+120};
  w.foes.fixtureTarget={id:'fixtureTarget',creature:'Test contact',event:'fixturePause',x:x+.68,y,inside:'fixtureInn',hp:300,maxHp:300,pack:{},buffs:{},quality:{},nextHit:0};
  Object.assign(p,{ghost:false,inside:'fixtureInn',weapon:'quarterstaff',nextHit:0,combat:null,combatCue:null,aimX:1,aimY:0,pack:{...p.pack,gold:10}});host.inside=null;host.x=x-6;host.y=y;
  g.at=Date.now();
  seed.prepare('UPDATE rooms SET state=? WHERE id=?').run('gz:'+gzipSync(JSON.stringify(g)).toString('base64'),row.id);
  seed.close();
 }
 proc=launch(env);await ready(proc);
 const rejoined=await cmd(guest,{action:'status',room});assert(rejoined.ok,rejoined.error);
 assert((await hostCmd('status')).world.atlas.length===1);
 const sale={action:'tavernBuy',id:'fixtureInn',item:'food'};
 assert(!(await hostCmd('tavernBuy',{id:'fixtureInn',item:'food'})).result.ok,'cannot buy from outside the tavern');
 const foodBefore=rejoined.world.players[joined.role].pack.food;
 const bought=await cmd(guest,{...sale,room});assert(bought.result.ok,bought.result.message);
 assert.equal(bought.world.players[joined.role].pack.gold,7);
 assert.equal(bought.world.players[joined.role].pack.food,foodBefore+1);
 assert.equal((await hostCmd('status')).world.buildings.fixtureInn.stock.gold,3);
 assert(!(await cmd(guest,{...sale,room})).result.ok,'sold-out purchase is not charged');
 assert.equal((await cmd(guest,{action:'status',room})).world.players[joined.role].pack.gold,7);
 console.log('PASS: Joined HTTP/SQLite player buys a serving, host sees the till, remote and sold-out sales are rejected.');
 const gReader=createImpactReader(),hReader=createImpactReader();
 gReader.reset(bought.world.impactSerial??0);hReader.reset(bought.world.impactSerial??0);
 const swing=await cmd(guest,{action:'attack',room,aim:[1,0]});assert(swing.result.ok,swing.result.message);
 assert.equal(swing.world.foes.fixtureTarget.hp,300,'wire action keeps authoritative wind-up');
 let delivered;
 for(let i=0;i<15&&!delivered?.world.fx.some(f=>f.contact==='actor'&&f.inside==='fixtureInn');i++){
  await new Promise(r=>setTimeout(r,45));delivered=await cmd(guest,{action:'status',room});
 }
 const hit=delivered.world.fx.find(f=>f.contact==='actor'&&f.inside==='fixtureInn');assert(hit?.impactId>0);
 assert(delivered.world.foes.fixtureTarget.hp<300);
 const deliver=w=>gReader.read(w.fx,w.impactSerial,w.time,w.players[joined.role]).filter(q=>q.f.impactId===hit.impactId);
 assert.equal(deliver(delivered.world).length,1);assert.equal(deliver(delivered.world).length,0);
 const hFrame=(await hostCmd('status')).world;
 assert(hFrame.fx.some(f=>f.impactId===hit.impactId));
 assert.equal(hReader.read(hFrame.fx,hFrame.impactSerial,hFrame.time,hFrame.players[2]).length,0,'host outdoors does not hear the inn contact');
 console.log('PASS: two HTTP seats receive one confirmed contact ID; only the player inside hears the impact.');

 assert((await hostCmd('partyBan',{targetRole:joinedWorld.role})).result.ok);
 assert(!(await cmd(stranger,{action:'status',room})).ok);
 const db=new DatabaseSync(join(dir,'worlds.sqlite'));
 const fakeEnv={ASHEN_SAVE_REPOSITORY:'fixture/private-save',ASHEN_GITHUB_TOKEN:'fixture-token'};
 let payload=null,calls=0;
 const fake=async(url,opt)=>{
  calls++;assert.match(url,/^https:\/\/api.github.com\/repos\/fixture\/private-save/);
  if(!url.includes('/contents/'))return Response.json({private:true});
  if(opt.method==='PUT'){payload=JSON.parse(opt.body);return Response.json({ok:true});}
  if(payload){const blob=Buffer.from(payload.content,'base64');return Response.json({sha:createHash('sha1').update('blob '+blob.length+'\0').update(blob).digest('hex')});}
  return new Response(null,{status:404});
 };
 const backup=await syncCampaignSaves(db,'f'.repeat(24),fakeEnv,fake);
 assert(backup.ok&&backup.written===1,JSON.stringify(backup));
 const archived=Buffer.from(payload.content,'base64').toString();
 assert(archived.includes('world.annexed')&&archived.includes('"players"')&&!archived.includes(game.key)&&!archived.includes(host.split('=')[1]));
 assert.equal((await syncCampaignSaves(db,'f'.repeat(24),fakeEnv,fake)).unchanged,1);
 calls=0;assert(!(await syncCampaignSaves(db,'f'.repeat(24),fakeEnv,async()=>{calls++;return Response.json({private:false});})).ok);assert.equal(calls,1);
 db.close();
 console.log('PASS: Local HTTP host, tamper-proof browser identity, cross-install hero and world invites, host annex, per-player developer powers, ghost visibility, moderation, restart persistence, GitHub backup and public-repo rejection.');
}finally{
 for(const child of [proc,fresh])if(child&&child.exitCode===null&&child.signalCode===null){child.kill();await once(child,'exit');}
 rmSync(dir,{recursive:true,force:true});rmSync(other,{recursive:true,force:true});
}

// One oversized world must never block another private checkpoint or replace its older archive.
for(const oversizedFirst of [true,false]){
 const archive=new DatabaseSync(':memory:');
 try{
  archive.exec('CREATE TABLE rooms (id TEXT, revision INTEGER, updated INTEGER, state TEXT)');
  const big='r'+'c'.repeat(32),small='r'+'a'.repeat(32);
  const add=archive.prepare('INSERT INTO rooms VALUES (?,1,?,?)');
  // The limit is encoded bytes, not the number of text characters or bytes on SQLite disk.
  const bigState='gz:'+gzipSync(JSON.stringify({world:{region:'é'.repeat(4_000_001)}})).toString('base64');
  add.run(big,oversizedFirst?2:1,bigState);
  add.run(small,oversizedFirst?1:2,JSON.stringify({world:{seed:941,journal:['founded the village']}}));
  const query='SELECT state FROM rooms ORDER BY id';
  const original=archive.prepare(query).all(),paths=[];
  let stored=null;
  const fetchFixture=async (url,opts)=>{
   paths.push([url,opts.method??'GET']);
   if(!url.includes('/contents/'))return Response.json({private:true});
   assert(url.endsWith('/'+small+'.json'),'no remote access to the previous checkpoint of the oversized world');
   if(opts.method==='PUT'){stored=Buffer.from(JSON.parse(opts.body).content,'base64');return Response.json({ok:true});}
   if(stored)return Response.json({sha:createHash('sha1').update('blob '+stored.length+'\0').update(stored).digest('hex')});
   return new Response(null,{status:404});
  };
  const env={ASHEN_SAVE_REPOSITORY:'fixture/private-save',ASHEN_GITHUB_TOKEN:'fixture-only'};
  const first=await syncCampaignSaves(archive,'f'.repeat(24),env,fetchFixture);
  assert.deepEqual([first.ok,first.partial,first.written,first.unchanged,first.skipped],[false,true,1,0,1]);
  assert.match(first.message,/1 uploaded, 0 unchanged, 1 skipped/);
  assert.equal(paths[0][0],'https://api.github.com/repos/fixture/private-save');
  assert.equal(paths.length,3);
  assert.equal(JSON.parse(stored.toString()).world.seed,941);
  const again=await syncCampaignSaves(archive,'f'.repeat(24),env,fetchFixture);
  assert.deepEqual([again.partial,again.written,again.unchanged,again.skipped],[true,0,1,1]);
  assert.deepEqual(archive.prepare(query).all(),original,'backup does not change either original save');
  archive.prepare('DELETE FROM rooms WHERE id=?').run(small);
  const prev=paths.length, skipped=await syncCampaignSaves(archive,'f'.repeat(24),env,fetchFixture);
  assert.deepEqual([skipped.ok,skipped.partial,skipped.written,skipped.unchanged,skipped.skipped],[false,false,0,0,1]);
  assert.equal(paths.length,prev+1,'only the destination privacy check when all realms exceed the limit');
 }finally{archive.close();}
}
console.log('PASS: oversized private backups are isolated, earlier archives and local saves are preserved, and counts show partial results in either order.');

// User-editable dialogue is data-only and retains the last known good version.
process.env.EMBER_SELFTEST='1';
const {handler,DB}=await import('./worker/preview.mjs');
const localEnv={DB,ASHEN_SELF_HOSTED:true};
const owner='fixture-account';
const direct=(path,a)=>handler.fetch(new Request('https://example.test'+path,{method:'POST',headers:{'content-type':'application/json','oai-authenticated-user-id':owner},body:JSON.stringify(a)}),localEnv).then(r=>r.json());
const x=await direct('/api/realms',{action:'create'}),old=globalThis.fetch;
try{
 assert((await direct('/api/realms',{action:'hubPreference',key:x.key,enabled:true})).result.ok);
 globalThis.fetch=async url=>String(url).endsWith('/hub/quests.json')?Response.json({schema:1,revision:'fixture-quests',quests:[]}):String(url).endsWith('/conversations.json')?
  Response.json({schema:1,revision:'test-2',replies:{gift:'Our town thanks you.'}}):
  Response.json({schema:1,revision:'fixture-hooks',hooks:[]});
 assert((await direct('/api/campaign-source',{key:x.key})).ok);
 const row=await direct('/api/realms',{action:'status',key:x.key});
 assert.equal(row.world.director.catalog.conversations.replies.gift,'Our town thanks you.');
 assert.equal(row.world.director.catalog.conversations.revision,'test-2');
}finally{globalThis.fetch=old;}
console.log('PASS: Local host downloads and retains a validated GitHub conversation pack.');
