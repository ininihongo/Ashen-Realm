import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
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
const sim=process.argv[4]?pathToFileURL(process.argv[4]):new URL('./docs/realms/sim.mjs',import.meta.url);
const {createRealm,enableDirector}=await import(sim.href);
const s=createRealm(123,3),d=enableDirector(s,{combat:true});const p=s.players[2];
Object.assign(p,{x:.5,y:.5});d.lastSurvey=d.nextEvolution=d.nextEvent=1e8;
for(let y=-8;y<=7;y++)for(let x=-8;x<=7;x++)s.nodes[x+','+y]={kind:'clear',ready:0};
for(const k of ['0,0','-1,0','0,-1','-1,-1'])p.vision[k]=Array(16).fill(65535);
s.nodes['1,0']={kind:'tree',ready:0,amount:2,cap:2};
const saveKey='nan-browser-preview:ember-realms-v1';
try{
 await call('Network.enable');await call('Page.enable');
 await call('Emulation.setDeviceMetricsOverride',{width:460,height:850,deviceScaleFactor:1,mobile:true,screenWidth:460,screenHeight:850});
 await call('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
 await call('Page.navigate',{url:site});
 await until('!!document.getElementById("resume")?.onclick && !!navigator.serviceWorker?.controller');
 const {identifier}=await call('Page.addScriptToEvaluateOnNewDocument',{source:`localStorage.setItem('${saveKey}',${JSON.stringify(JSON.stringify(s))});localStorage.setItem('${saveKey}-view-style','"flat"');`});
 await call('Page.reload');
 await until('!!document.getElementById("resume")?.onclick && !document.getElementById("resume").hidden');
 await call('Page.removeScriptToEvaluateOnNewDocument',{identifier});
 await ev('document.getElementById("resume").click()');
 await until('document.querySelector(".touch-controls:not([hidden])")');
 await waitMs(500);
 const r=await ev('document.getElementById("map").getBoundingClientRect().toJSON()');
 const x=Math.round(r.x+r.width/2),y=Math.round(r.y+r.height/2);
 const from=Math.min(1.05,r.width/800),to=Math.max(36,Math.min(r.width/5.3,r.height/3.5)),scale=from*Math.pow(to/from,.64);
 const touch=(type,points)=>call('Input.dispatchTouchEvent',{type,touchPoints:points});
 const getPlayer=()=>ev(`(dispatchEvent(new Event('pagehide')),JSON.parse(localStorage.getItem('${saveKey}')).players[2])`);
 const wood=(await getPlayer()).pack.wood;
 const stick0={id:1,x:x-35,y:y+32},stick={...stick0,x:stick0.x+16},other={id:2,x:Math.round(x+scale),y};
 await touch('touchStart',[stick0]);await touch('touchMove',[stick]);
 await until('!document.querySelector(".touch-pad").hidden');
 await touch('touchStart',[stick,other]);
 const third={id:3,x:x-65,y:y-13};
 await touch('touchStart',[stick,other,third]);
 await touch('touchEnd',[third]);
 await until('document.getElementById("focus").textContent.startsWith("Terrain")');
 assert.equal(await ev('document.querySelector(".touch-pad").hidden'),false,'third finger selected ground without stopping movement');
 await touch('touchEnd',[other]);
 await waitMs(100);
 assert.equal(await ev('document.querySelector(".touch-pad").hidden'),false,'releasing a target finger did not stop the joystick');
 assert.equal((await getPlayer()).pack.wood,wood+1,'second finger gathered while moving');
 const after=await getPlayer();await waitMs(450);
 assert((await getPlayer()).x>after.x+.12,'primary joystick kept moving after the second finger release');
 await touch('touchEnd',[]);
 assert.equal(await ev('document.querySelector(".touch-pad").hidden'),true);
 const end=await getPlayer();await waitMs(190);assert(Math.abs((await getPlayer()).x-end.x)<.05,'releasing the joystick stopped movement');
 console.log('PASS real Chromium: one finger steers while two others select and gather independently');
}finally{ws.close();}
