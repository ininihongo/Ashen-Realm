import assert from 'node:assert/strict';
const [cdp='http://127.0.0.1:19552',site='http://127.0.0.1:19551/preview/']=process.argv.slice(2);
const waitMs=ms=>new Promise(r=>setTimeout(r,ms));
const target=(await fetch(cdp+'/json').then(r=>r.json())).find(t=>t.type==='page');
const ws=new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject;});
const jobs=new Map();
let seq=0;
ws.onmessage=({data})=>{
 const message=JSON.parse(data),job=jobs.get(message.id);
 if(job){jobs.delete(message.id);message.error?job.reject(message.error):job.resolve(message.result);}
};
const call=(method,params={})=>new Promise((resolve,reject)=>{
 jobs.set(++seq,{resolve,reject});ws.send(JSON.stringify({id:seq,method,params}));
});
async function ev(expression){
 const r=await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});
 if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));
 return r.result.value;
}
async function until(e){
 for(let i=0;i<150;i++){if(await ev(e).catch(()=>false))return;await waitMs(100);}
 throw Error('Timeout '+e);
}
const key='nan-browser-preview:ember-realms-v1';
try{
 await call('Network.enable');
 await call('Page.enable');
 await call('Page.navigate',{url:site});
 await until('navigator.serviceWorker?.controller && document.getElementById("offlineStatus")?.textContent.includes("Ready for offline") && !!document.getElementById("solo")?.onclick');
 assert.equal(await ev('document.getElementById("live").hidden'),true);
 await ev('document.getElementById("options").click()');
 await ev('document.querySelector("[data-act=connections]").click()');
 assert.equal(await ev('document.getElementById("body").textContent.includes("Browser solo play")'),true);
 assert.equal(await ev('!!document.querySelector("#body a[href*=localhost]")'),false);
 await ev('document.getElementById("close").click()');
 await ev('document.getElementById("solo").click()');
 await until('document.getElementById("lobby").hidden');
 await until('!!localStorage.getItem('+JSON.stringify(key)+')');
 const original=await ev(`JSON.parse(localStorage.getItem('${key}')).seed`);
 const offline=async value=>call('Network.emulateNetworkConditions',{offline:value,latency:0,downloadThroughput:value?0:-1,uploadThroughput:value?0:-1});
 await offline(true);
 await call('Page.navigate',{url:'about:blank'});
 await until('location.href==="about:blank"');
 await call('Page.navigate',{url:site});
 await until('!!document.getElementById("resume")?.onclick && !document.getElementById("resume").hidden');
 assert.equal(await ev('navigator.onLine'),false);
 await ev('document.getElementById("resume").click()');
 await until('document.getElementById("lobby").hidden');
 assert.equal(await ev(`JSON.parse(localStorage.getItem('${key}')).seed`),original);
 assert.equal(await ev('localStorage.getItem("nan-living-frontier:ember-realms-v1")'),null);
 await call('Page.reload');
 await until('!!document.getElementById("exportRealm")?.onclick && !document.getElementById("lobby").hidden');
 const exported=await ev(`(()=>{let data;const create=URL.createObjectURL;URL.createObjectURL=blob=>{data=blob.text();return create(blob);};document.getElementById('exportRealm').click();URL.createObjectURL=create;return data;})()`);
 assert.equal(JSON.parse(exported).realm.seed,original);
 async function importText(text){
  await ev(`(()=>{ const input=document.getElementById('importRealmFile'), data=new DataTransfer();data.items.add(new File([${JSON.stringify(text)}],'save.json',{type:'application/json'}));input.files=data.files;input.dispatchEvent(new Event('change'));})()`);
 }
 await importText('{"v":1}');
 await until('document.getElementById("browserStatus").textContent.includes("Could not import")');
 assert.equal(await ev(`JSON.parse(localStorage.getItem('${key}')).seed`),original);
 await ev('confirm=()=>true');
 const valid=JSON.parse(exported);valid.realm.seed=(original+1)>>>0;
 await importText(JSON.stringify(valid));
 await until('document.getElementById("browserStatus").textContent.includes("Solo save imported")');
 await ev('document.getElementById("resume").click()');
 await until('document.getElementById("lobby").hidden');
 assert.equal(await ev(`JSON.parse(localStorage.getItem('${key}')).seed`),valid.realm.seed);
 await offline(false);
 console.log('PASS real Chromium: scoped cache, offline reopen, continued save, JSON round trip and invalid import isolation');
}finally{ws.close();}
