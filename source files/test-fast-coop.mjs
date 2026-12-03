import assert from 'node:assert/strict';
import {realmPollInterval,realmPeerDelay,createRealmTransport,motionBuffer} from './public/realms/motion.mjs';
for(const local of [true,false]){
 const move=realmPollInterval({local,urgent:true}),peer=realmPollInterval({local,party:true});
 assert(move<100&&peer<=160&&realmPeerDelay(peer,local,false)<.12);
 assert(realmPollInterval({local,urgent:true,rtt:400})>=340);
}
let clock=0,calls=[],complete;
const m=motionBuffer(),transport=createRealmTransport({request:a=>{calls.push(a);return new Promise(r=>complete=r);},apply(){},motion:m,clock:()=>clock,local:true,hasPeers:()=>true});
transport.start('demo');
try{
 m.buffer(1,0,30);clock=64;
 const p=transport.poll();await Promise.resolve();assert.equal(calls.length,1);
 clock+=64;await transport.poll();assert.equal(calls.length,1,'never piles up status requests');
 const a=transport.send({action:'guard'},true);
 complete({ok:true,ack:calls[0].motion.id});await p;await Promise.resolve();
 assert.equal(calls[1].action,'guard','a command does not wait for the next poll timer');
 complete({ok:true});await a;
}finally{transport.close();}

process.env.EMBER_SELFTEST='1';
const {handler,DB}=await import('./worker/preview.mjs');
let now=Date.now();const old=Date.now;Date.now=()=>now;
let fullBytes=0,deltaBytes=0;
try{
 for(const local of [true,false]){
  const env={DB,ASHEN_SELF_HOSTED:local};const actor=local?'lan':'web';
  const call=async(who,args)=>{
   const r=await handler.fetch(new Request('https://fast-coop.example/api/realms',{method:'POST',headers:{
    'content-type':'application/json','oai-authenticated-user-id':actor+who},body:JSON.stringify(args)}),env);
   const raw=await r.text(),v=JSON.parse(raw);assert(v.ok,JSON.stringify(v));return v;
  };
  const initial=await call('host',{action:'create'});
  const host=(action,x)=>call('host',{key:initial.key,action,...x});
  const inv=await host('partyInvite',{kind:'player'});
  const room=initial.party.room;
  const guest=(action,x)=>call('guest',{room,action,...x});
  const joined=await guest('partyJoin',{token:inv.result.token,name:'Tester'});
  let v=joined; for(let i=0;i<18;i++){now+=320;v=await guest('status',{revision:v.revision});}
  const ack=v.revision;
  // Host and guest change the realm in succession, so their revisions differ.
  now+=90;
  await host('status',{revision:inv.revision,motion:{id:'host-1',path:[[1,-1,90]],active:true},aim:[0,-1]});
  now+=24;
  const update=await guest('status',{revision:ack});
  assert(update.patch&&!update.world);
  assert.equal(update.from,ack);
  assert.equal(update.patch.peers.put['2'].aimY,-1);
  const full=await guest('status',{});
  assert(full.world&&!full.patch,'missing baseline returns full state');
  deltaBytes+=Buffer.byteLength(JSON.stringify(update));
  fullBytes+=Buffer.byteLength(JSON.stringify(full));
  // A guest with a valid old baseline must not receive an invisible developer.
  await host('partyPerms',{targetRole:joined.role,permissions:['ghost'],aiAllowed:true});
  await host('partyGhost',{});
  now+=80;
  const hidden=await guest('status',{revision:full.revision});
  assert(!hidden.patch?.peers?.put?.['2']?.ghost,'filtered peer cache cannot leak ghost visibility');
 }
 assert(deltaBytes<fullBytes*.50,'interleaved player requests transmit less than half the full snapshot');
 console.log('PASS: LAN and online co-op use bounded rapid polling, keep actions ordered, and deliver peer movement across intervening revisions.');
 console.log('Interleaved replies: '+deltaBytes+' bytes as deltas vs '+fullBytes+' bytes as full snapshots (aggregate across both fixtures).');
}finally{Date.now=old;}
