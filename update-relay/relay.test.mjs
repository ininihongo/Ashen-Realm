import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {verifyEnvelope} from '../on-going work/host-release-v2/host-launch.mjs';
import {announcePatch} from './announce.mjs';
import {createPatchRelay,normalizePatchAnnouncement} from './relay.mjs';
const token='04'.repeat(32),other='05'.repeat(32),origin='https://relay.example';
const store=()=>{const data=new Map();return {get:k=>data.get(k),put:(k,v)=>data.set(k,structuredClone(v))};};
const patch=version=>({version,patches:[{version,title:'Town Square',bullets:['Map improvements'],unknown:'discard'},{version:version-1,title:'Trade',bullets:['New routes']}],secret:'discard'});
const publish=(body,auth=token,contentType='application/json')=>new Request(origin+'/publish',{
 method:'POST',headers:{'Content-Type':contentType,...(auth===null?{}:{Authorization:'Bearer '+auth})},body:typeof body==='string'?body:JSON.stringify(body),
});
const read=async reader=>new TextDecoder().decode((await reader.read()).value);
const stream=(relay,last)=>relay.fetch(new Request(origin+'/events',{headers:{Origin:'https://ininihongo.github.io',...(last?{'Last-Event-ID':String(last)}:{})}}));
const normalize=patchBody=>JSON.parse(JSON.stringify(normalizePatchAnnouncement(patchBody)));

test('authenticates publication before reading input, bounds and validates data',async()=>{
 const relay=createPatchRelay({store:store(),token});
 const unauth=publish(patch(64),null);
 assert.equal((await relay.fetch(unauth)).status,401);
 assert.equal(unauth.bodyUsed,false);
 assert.equal((await relay.fetch(publish(patch(64),other))).status,401);
 assert.equal((await relay.fetch(publish(patch(64),token,'text/plain'))).status,415);
 assert.equal((await relay.fetch(publish('['+' '.repeat(33000)+']'))).status,400);
 assert.equal((await relay.fetch(publish({version:64,patches:[{version:62,title:'x',bullets:['y']}]}))).status,400);
 assert.equal((await relay.fetch(publish({version:64,patches:[{version:64,title:'x\ny',bullets:['y']}]}))).status,400);
 assert.equal((await relay.fetch(new Request(origin+'/publish'))).status,405);
 assert.equal((await relay.fetch(new Request(origin+'/unknown'))).status,404);
 assert.deepEqual(normalize(patch(64)),{version:64,patches:[{version:64,title:'Town Square',bullets:['Map improvements']},{version:63,title:'Trade',bullets:['New routes']}]});
});

test('pushes to all connected readers, persists, suppresses duplicates and replays only when needed',async()=>{
 const backing=store();
 const relay=createPatchRelay({store:backing,token,maxPeers:2});
 const one=await stream(relay),two=await stream(relay);
 assert.equal(one.headers.get('access-control-allow-origin'),'*');
 assert.match(one.headers.get('content-type'),/^text\/event-stream/);
 assert.equal((await stream(relay)).status,503);
 const first=one.body.getReader(),second=two.body.getReader();
 try{
  assert.match(await read(first),/: connected/);
  assert.match(await read(second),/: connected/);
  assert.deepEqual(await (await relay.fetch(publish(patch(64)))).json(),{ok:true,accepted:true,version:64});
  const firstNotice=await read(first),secondNotice=await read(second);
  assert.equal(firstNotice,secondNotice);
  assert.match(firstNotice,/id: 64\nevent: patch\n/);
  assert.deepEqual(JSON.parse(firstNotice.split('data: ')[1]),normalize(patch(64)));
  for(const n of [63,64])assert.deepEqual(await (await relay.fetch(publish(patch(n)))).json(),{ok:true,accepted:false,version:64});
  assert.deepEqual(await (await relay.fetch(publish(patch(65)))).json(),{ok:true,accepted:true,version:65});
  assert.match(await read(first),/id: 65\nevent: patch\n/);
  assert.match(await read(second),/id: 65\nevent: patch\n/);
 }finally{await Promise.all([first.cancel(),second.cancel()]);}
 const restarted=createPatchRelay({store:backing,token});
 const stale=(await stream(restarted,64)).body.getReader(),caughtUp=(await stream(restarted,65)).body.getReader();
 try{
  assert.match(await read(stale),/id: 65\nevent: patch\n/);
  assert.match(await read(caughtUp),/: connected/);
 }finally{await Promise.all([stale.cancel(),caughtUp.cancel()]);}
});

test('announcement waits for matching live browser and signed artifacts, then posts once',async()=>{
 const signedBytes=readFileSync(new URL('../on-going work/host-release-v2/feed/latest.json',import.meta.url)),sequence=verifyEnvelope(signedBytes).sequence;
 const notesBytes=Buffer.from(JSON.stringify(patch(sequence)));
 const configBytes=Buffer.from(JSON.stringify({url:origin}));
 const shellBytes=Buffer.from('const PATCH=123;\n');
 const relay=createPatchRelay({store:store(),token});
 const calls=[];
 let phase=0;
 const options={notesBytes,configBytes,shellBytes,signedBytes,sequence,relayUrl:origin,token,maxChecks:3,
  pause:async()=>{phase++;},network:async(url,options)=>{
   calls.push([url,options.method]);
   if(options.method==='POST'){
    assert.equal(phase,1);
    assert.equal(options.redirect,'error');
    assert.equal(url,origin+'/publish');
    assert.deepEqual(JSON.parse(options.body),normalize(patch(sequence)));
    return relay.fetch(new Request(url,options));
   }
   assert.equal(options.headers.Authorization,undefined);
   if(url.endsWith('/patch-history.json'))return new Response(notesBytes);
   if(url.endsWith('/patch-stream.json'))return new Response(configBytes);
   if(url.endsWith('/sw.js'))return new Response(phase===0?'old':shellBytes);
   if(url.endsWith('/latest.json'))return new Response(signedBytes);
   throw Error('Unexpected request');
  }};
 assert.deepEqual(await announcePatch(options),{version:sequence,accepted:true});
 assert.equal(calls.filter(([,method])=>method==='POST').length,1);
 assert.equal(calls.length,9);
 phase=0;calls.length=0;
 await assert.rejects(()=>announcePatch({...options,maxChecks:1}),/not all public yet/);
 assert.equal(calls.length,4);
 assert(!calls.some(([,method])=>method==='POST'));
 await assert.rejects(()=>announcePatch({...options,sequence:sequence+1}),/pinned release numbers/);
 await assert.rejects(()=>announcePatch({...options,relayUrl:'https://relay-alt.example'}),/must match/);
});

test('an unlisted maintenance build can be followed by a lower public notes number',async()=>{
 const signedBytes=readFileSync(new URL('../on-going work/host-release-v2/feed/latest.json',import.meta.url));
 const sequence=verifyEnvelope(signedBytes).sequence,notesSequence=sequence-1;
 const notesBytes=Buffer.from(JSON.stringify(patch(notesSequence)));
 const configBytes=Buffer.from(JSON.stringify({url:origin}));
 const shellBytes=Buffer.from('current shell');
 const relay=createPatchRelay({store:store(),token});
 const network=async(url,options)=>{
  if(options.method==='POST'){
   assert.deepEqual(JSON.parse(options.body),normalize(patch(notesSequence)));
   return relay.fetch(new Request(url,options));
  }
  if(url.endsWith('/patch-history.json'))return new Response(notesBytes);
  if(url.endsWith('/patch-stream.json'))return new Response(configBytes);
  if(url.endsWith('/sw.js'))return new Response(shellBytes);
  if(url.endsWith('/latest.json'))return new Response(signedBytes);
  throw Error('Unexpected request');
 };
 assert.deepEqual(await announcePatch({notesBytes,configBytes,shellBytes,signedBytes,sequence,notesSequence,relayUrl:origin,token,maxChecks:1,network}),{version:notesSequence,accepted:true});
});
