// Run with Node 24 and fresh Chromium CDP on port 19460; pass the actual
// old stable host root first, then isolated host roots (worker/ directly inside).
// Uses disposable data directories and localhost:4173, never real saves.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync} from 'node:fs';
import {once} from 'node:events';
const sleep=ms=>new Promise(r=>setTimeout(r,ms)),http='http://127.0.0.1:4173';
const ws=new WebSocket((await fetch('http://127.0.0.1:19460/json').then(r=>r.json()))[0].webSocketDebuggerUrl);
await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});const jobs=new Map();let id=0;
ws.onmessage=e=>{const o=JSON.parse(e.data);if(jobs.has(o.id)){const [r,j]=jobs.get(o.id);jobs.delete(o.id);o.error?j(o.error):r(o.result);}};
const call=(method,params={})=>new Promise((r,j)=>{jobs.set(++id,[r,j]);ws.send(JSON.stringify({id,method,params}));});
const ev=async expression=>(await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true})).result.value;
const wait=async(expr,diagnostic)=>{for(let i=0;i<150;i++){const x=await ev(expr).catch(()=>null);if(x)return x;await sleep(100);}throw Error(diagnostic);};
const installs=process.argv.slice(2); assert(installs.length>=2,'pass stable followed by isolated install roots');
const db=installs.map(()=>mkdtempSync('/tmp/nan-origin-db-'));let host=null;
async function stop(){
 if(!host)return;
 const child=host;host=null;
 if(child.exitCode===null&&child.signalCode===null){const end=once(child,'exit');child.kill();await end;}
}
async function begin(i){
 await stop();await call('Page.navigate',{url:'about:blank'});
 host=spawn(process.execPath,['worker/local-host.mjs'],{cwd:installs[i],env:{...process.env,ASHEN_PORT:'4173',ASHEN_DATA_DIR:db[i]},stdio:['ignore','pipe','inherit']});
 await Promise.race([once(host.stdout,'data').then(([x])=>assert.match(String(x),/ready/)),once(host,'exit').then(()=>{throw Error('host exited');})]);
 await call('Page.navigate',{url:http});
 await wait("location.port==='4173'&&typeof document.querySelector('#live')?.onclick==='function'",'page did not boot');
}
const currentKey=()=>ev("JSON.parse(localStorage.getItem('ember-realms-live-v1'))?.key");
const create=async()=>{await ev("document.querySelector('#live').click()");await wait("document.querySelector('#lobby')?.hidden",'create did not finish');};
const resume=async()=>{await ev("document.querySelector('#resume').click()");await wait("document.querySelector('#lobby')?.hidden",'Continue did not finish');};
try{
 await call('Page.enable');await begin(0);await create();
 const stable=await currentKey();assert.match(stable,/^[a-f0-9]{32}$/);
 const seats=[];
 for(const i of installs.keys()) if(i){
  await begin(i);
  assert(await ev("document.querySelector('#resume').hidden"),'fresh preview did not offer stable Continue');
  const seat=await ev("document.documentElement.dataset.previewStorage");
  assert.match(seat,/^ashen_preview_[a-f0-9]{16}$/);
  await create();assert.equal(await currentKey(),stable);
  const key=await ev('JSON.parse(localStorage.getItem('+JSON.stringify(seat+':ember-realms-live-v1')+')).key');
  assert.notEqual(key,stable);seats.push({seat,key});
 }
 assert.equal(new Set(seats.map(s=>s.seat)).size,seats.length);
 for(const i of [...installs.keys(),0]){
  await begin(i);assert.equal(await ev("document.querySelector('#resume').hidden"),false);
  await resume();assert.equal(await currentKey(),stable);
  if(i)assert.equal(await ev('JSON.parse(localStorage.getItem('+JSON.stringify(seats[i-1].seat+':ember-realms-live-v1')+')).key'),seats[i-1].key);
 }
 console.log('PASS: on the default localhost port, stable and all isolated installs keep distinct Continue selections and each resumed via its actual lobby button.');
}finally{await stop();ws.close();}
