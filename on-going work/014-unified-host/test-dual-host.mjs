import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {request} from 'node:http';

const dir=mkdtempSync(join(tmpdir(),'nan-public-test-')),
 local='http://127.0.0.1:'+String(21000+Math.floor(Math.random()*12000)),
 edge='https://fixture-test.trycloudflare.com',lanIp='192.168.56.8',fail=join(dir,'fail');
const bin=join(dir,'tunnel'), shim=join(dir,'edge.mjs'), target=join(dir,'target');
function routed(location,{method='GET',headers={},body}={}) {
 return new Promise((ok,fail)=>{
  const r=request(location,{method,headers},response=>{
   const chunks=[];response.on('data',b=>chunks.push(b));response.on('end',()=>ok({status:response.statusCode,headers:response.headers,text:Buffer.concat(chunks).toString()}));
  });r.on('error',fail);r.end(body);
 });
}
writeFileSync(bin,`#!/bin/sh
for arg do port="$arg"; done
printf '%s' "$port" > "$ASHEN_TEST_TARGET"
if test -f "$ASHEN_TEST_FAIL"; then echo "ERR temporary test DNS failure: no such host" >&2; exit 1; fi
echo "| ${edge} |"
exec sleep 90
`,{mode:0o700});
writeFileSync(shim,`import {request} from 'node:http'; import {readFileSync} from 'node:fs';
import os from 'node:os'; import {syncBuiltinESMExports} from 'node:module';
os.networkInterfaces=()=>({'Test Wi-Fi':[{family:'IPv4',internal:false,address:'192.168.56.8'}]});syncBuiltinESMExports();
globalThis.fetch=(url,opts)=>new Promise((ok,fail)=>{
 const target=readFileSync(process.env.ASHEN_TEST_TARGET,'utf8');
 const u=new URL(url);
 if(u.origin!=='${edge}')return fail(Error('No live edge in fixture'));
 const r=request(target+u.pathname,{headers:{host:u.hostname,...opts.headers}},res=>{
  const b=[];res.on('data',c=>b.push(c));res.on('end',()=>ok(new Response(Buffer.concat(b),{status:res.statusCode})));
 });r.on('error',fail);r.end();
});
`);
writeFileSync(fail,'1');
const proc=spawn(process.execPath,['--import',shim,'worker/local-host.mjs','--dual'],{env:{...process.env,ASHEN_PORT:new URL(local).port,ASHEN_DATA_DIR:join(dir,'saves'),ASHEN_TEST_TARGET:target,ASHEN_TEST_FAIL:fail,ASHEN_TUNNEL_BIN:bin,ASHEN_SAVE_REPOSITORY:'',ASHEN_GITHUB_TOKEN:''},stdio:['ignore','pipe','inherit']});
proc.stdout.pipe(process.stdout);
try{
 let info;
 async function awaitState(state,limit=100){
  for(let i=0;i<limit;i++){
   try{info=JSON.parse((await routed(local+'/api/internet-link')).text);if(info.state===state)return info;}catch{}
   await new Promise(r=>setTimeout(r,100));
  }
  throw Error('Expected '+state+'; got '+JSON.stringify(info));
 }
 const start=await awaitState('starting');
 assert.deepEqual(start.lan,[{name:'Test Wi-Fi',address:lanIp}]);
 const hostEarly=await routed(local+'/');
 const hc=hostEarly.headers['set-cookie'][0].split(';')[0];
 const port=new URL(local).port,lanOrigin='http://'+lanIp+':'+port,lanHost=lanIp+':'+port;
 const overLan=(path='/',params={})=>routed(local+path,{...params,headers:{...params.headers,host:lanHost}});
 const earlyGuest=await overLan(),earlyCookie=earlyGuest.headers['set-cookie'][0].split(';')[0];
 const params=(data,cookie,origin)=>({method:'POST',headers:{origin,cookie,'content-type':'application/json'},body:JSON.stringify(data)});
 const localApi=async data=>JSON.parse((await routed(local+'/api/realms',params(data,hc,local))).text);
 const g=await localApi({action:'create'});assert(g.ok,g.error);const room=g.party.room,h=a=>localApi({...a,key:g.key});
 const lanInvite=await h({action:'partyInvite',kind:'player'});
 const lanApi=async data=>JSON.parse((await overLan('/api/realms',params({room,...data},earlyCookie,lanOrigin))).text);
 const lan=await lanApi({action:'partyJoin',token:lanInvite.result.token,name:'On Wi-Fi'});
 assert(lan.ok,lan.error);
 const failed=await awaitState('failed');
 assert.match(failed.reason,/resolve Cloudflare/);
 assert.equal((await overLan('/api/internet-link')).status,404);
 assert.equal((await routed(local+'/api/internet-link',{method:'POST',headers:{origin:'https://other.example',cookie:hc}})).status,403);
 assert.equal((await lanApi({action:'status'})).role,lan.role);
 rmSync(fail);
 const retry=await routed(local+'/api/internet-link',{method:'POST',headers:{origin:local,cookie:hc}});
 assert.equal(retry.status,200);
 await awaitState('ready');
 assert.equal(info?.origin,edge);
 const inside=readFileSync(target,'utf8');
 const guest=(path='/',params={})=>routed(inside+path,{...params,headers:{host:new URL(edge).hostname,'cf-connecting-ip':'198.51.100.2',...params.headers}});
 assert.equal((await routed(inside+'/')).status,403);
 assert.equal((await guest('/api/internet-ready')).status,404);
 const page=await routed(local+'/'),external=await guest();
 assert.match(external.text,/data-internet-guest="true"/);
 assert(!page.text.includes('data-internet-guest'));
 assert.match(external.headers['set-cookie'][0],/Secure/);
 const lc=page.headers['set-cookie'][0].split(';')[0],pc=external.headers['set-cookie'][0].split(';')[0];
 assert.notEqual(lc.split('=')[0],pc.split('=')[0]);
 const remoteRaw=(data,cookie=pc,origin=edge)=>guest('/api/realms',params(data,cookie,origin));
 const remote=async data=>JSON.parse((await remoteRaw(data)).text);
 const i=await h({action:'partyInvite',kind:'player'});assert(i?.result?.ok,i?.result?.message);
 const token=i.result.token;
 assert.equal((await remoteRaw({action:'create'})).status,403);
 assert.equal((await guest('/api/local-settings')).status,404);
 assert.equal((await guest('/api/local-stage',{method:'POST'})).status,404);
 assert.equal((await guest('/api/campaign-source')).status,404);
 assert.equal((await remoteRaw({action:'status',room},lc)).status,403);
 assert.equal((await remoteRaw({action:'status',room,key:g.key})).status,403);
 assert.equal((await remoteRaw({action:'status',room},pc,'https://other.example')).status,403);
 assert.equal((await remoteRaw({action:'status',room})).status,403);
 assert.equal((await remote({action:'partyJoin',room,token:'f'.repeat(32)})).ok,false);
 const j=await remote({action:'partyJoin',room,token,name:'Remote friend'});
 assert(j.ok&&j.role>=3,j.error);
 assert.equal((await remote({action:'status',room})).role,j.role);
 assert((await remote({action:'status',room,motion:{id:'guestwalk',active:true,path:[[1,0,90]]}})).ok);
 assert((await h({action:'status'})).party.players.some(p=>p.name==='Remote friend'));
 assert((await lanApi({action:'status'})).world.players[j.role],'LAN guest sees the internet guest in the same world');
 assert((await remote({action:'status',room})).world.players[lan.role],'internet guest sees the LAN guest');
 const fresh=(await guest()).headers['set-cookie'][0].split(';')[0];
 const second=JSON.parse((await remoteRaw({action:'partyJoin',room,token},fresh)).text);
 assert.equal(second.ok,false);
 await h({action:'partyBan',targetRole:j.role});
 assert((await remote({action:'status',room})).accessRevoked);
 if(process.env.BROWSER_CDP){
  const cdp=process.env.BROWSER_CDP;
  const target=(await fetch(cdp+'/json').then(r=>r.json())).find(t=>t.type==='page');
  const ws=new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});
  try{
   let seq=0;const pending=new Map();
   ws.onmessage=e=>{const m=JSON.parse(e.data),c=pending.get(m.id);if(c){pending.delete(m.id);c(m.result);}};
   const call=(method,params)=>new Promise(r=>{pending.set(++seq,r);ws.send(JSON.stringify({id:seq,method,params}));});
   const ev=async expression=>(await call('Runtime.evaluate',{expression,returnByValue:true})).result?.value;
   const until=async expr=>{for(let k=0;k<100;k++){if(await ev(expr))return;await new Promise(r=>setTimeout(r,150));}throw Error('Browser missed '+expr);};
   await call('Page.navigate',{url:local+'/'});
   await until("!!document.querySelector('#live')?.onclick");
   await ev("document.querySelector('#live').click()");
   await until("!!document.querySelector('[data-act=partyOpen]')");
   await ev("document.querySelector('[data-act=partyOpen]').click()");
   await until("!!document.querySelector('#hostInviteVia')");
   await ev("document.querySelector('[data-act=partyLinkPlayer]').click()");
   await until("document.querySelector('#createdPartyLink')?.value?.startsWith('http://192.168.56.8:')");
   await ev("(()=>{const s=document.querySelector('#hostInviteVia');s.value='internet';s.dispatchEvent(new Event('change',{bubbles:true}));document.querySelector('[data-act=partyLinkPlayer]').click();})()");
   await until("document.querySelector('#createdPartyLink')?.value?.startsWith('https://fixture-test.trycloudflare.com/#party=')");
   console.log('PASS: Chromium host UI chooses and produces the correct address for both invite types, without rewriting links.');
  }finally{ws.close();}
 }
 console.log('PASS: LAN joins while the relay fails and stays connected; manual retry recovers HTTPS, then both guests see each other in one world. Invalid/reused invites and public admin access rejected.');
} finally{
 // In a normal Windows console Ctrl+C stops the launcher and its child.
 proc.kill();await new Promise(r=>proc.once('exit',r));rmSync(dir,{recursive:true,force:true});
}
