import assert from 'node:assert/strict';
const cdp='http://127.0.0.1:19562',game='https://127.0.0.1:19560',portal='https://127.0.0.1:19561';
const targets=()=>fetch(cdp+'/json').then(r=>r.json());
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function session(t){
 const ws=new WebSocket(t.webSocketDebuggerUrl);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});const jobs=new Map();let id=0;
 ws.onmessage=e=>{const o=JSON.parse(e.data);if(jobs.has(o.id)){const [r,j]=jobs.get(o.id);jobs.delete(o.id);o.error?j(o.error):r(o.result);}};
 const call=(method,params={})=>new Promise((r,j)=>{jobs.set(++id,[r,j]);ws.send(JSON.stringify({id,method,params}));});
 const ev=async expression=>(await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true})).result.value;
 const until=async expression=>{for(let i=0;i<100;i++){if(await ev(expression).catch(()=>false))return;await pause(100);}throw Error(expression);};
 return {call,ev,until,close:()=>ws.close()};
}
const a=await session((await targets()).find(t=>t.type==='page'));
let auth,b;
try{
 await a.call('Page.navigate',{url:portal+'/fake-session'});
 await a.until('location.search.includes("authorization=done")');
 await a.call('Page.navigate',{url:game});
 await a.until('!!document.getElementById("solo")?.onclick && document.body.textContent.includes("Connect GitHub")');
 await a.ev('document.getElementById("solo").click()');
 await a.until('document.getElementById("lobby").hidden');
 const name='nan-browser-preview:ember-realms-v1';
 const seed=await a.ev(`JSON.parse(localStorage.getItem('${name}')).seed`);
 await a.call('Page.reload');
 await a.until('document.querySelector("#lobby button")?.isConnected && !!document.getElementById("resume")?.onclick && document.body.textContent.includes("Connect GitHub")');
 await a.ev('[...document.querySelectorAll("button")].find(e=>e.textContent==="Connect GitHub").click()');
 let target;
 for(let i=0;i<60&&!target;i++){target=(await targets()).find(t=>t.url.startsWith(portal+'/?channel='));if(!target)await pause(100);}
 assert(target,'game opened a dedicated backup popup');
 b=await session(target);
 await b.until('!!document.getElementById("continue")?.onclick && document.getElementById("install").href.includes("github.com/apps")');
 await b.ev('document.getElementById("continue").click()');
 await b.until('!document.getElementById("repos").hidden');
 await b.ev('document.getElementById("select").click()');
 await b.until('!document.getElementById("controls").hidden');
 await b.ev('document.getElementById("backup").click()');
 await b.until('document.getElementById("message").textContent.includes("Backed up to mock/solo-backup")');
 await a.ev(`(()=>{let a=JSON.parse(localStorage.getItem('${name}'));a.seed=${(seed+1)>>>0};localStorage.setItem('${name}',JSON.stringify(a));confirm=()=>true;})()`);
 await b.ev('document.getElementById("restore").click()');
 await a.until('!![...document.querySelectorAll("button")].find(v=>v.textContent==="Review GitHub Restore"&&!v.hidden)');
 assert.equal(await a.ev(`JSON.parse(localStorage.getItem('${name}')).seed`),(seed+1)>>>0);
 await a.ev('[...document.querySelectorAll("button")].find(v=>v.textContent==="Review GitHub Restore").click()');
 assert.equal(await a.ev(`JSON.parse(localStorage.getItem('${name}')).seed`),seed);
 console.log('PASS real Chromium two HTTPS origins: optional popup, private repo selection, backup, then confirmed restore with no overwrite before confirmation');
}finally{b?.close();auth?.close();a.close();}
