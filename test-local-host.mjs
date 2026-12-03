import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {once} from 'node:events';
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {syncCampaignSaves} from './worker/github-saves.mjs';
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
 const pal=await transfer('player');
 let invite=(await hostCmd('partyInvite',{kind:'player'})).result;
 const inviteRequest={action:'partyJoin',room,token:invite.token,home:pal,name:'Friend'};
 const joined=await cmd(guest,inviteRequest);assert(joined.ok,joined.error);
 assert.equal(joined.world.players[joined.role].pack.wood,source.world.players[2].pack.wood+20);
 assert(!(await cmd(stranger,inviteRequest)).ok);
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
 proc.kill();await once(proc,'exit');proc=launch(env);await ready(proc);
 const rejoined=await cmd(guest,{action:'status',room});assert(rejoined.ok,rejoined.error);
 assert((await hostCmd('status')).world.atlas.length===1);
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
