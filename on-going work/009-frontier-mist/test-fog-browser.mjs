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
import {pathToFileURL} from 'node:url';
const simulation=process.argv[4]?pathToFileURL(process.argv[4]).href:new URL('./docs/realms/sim.mjs',import.meta.url).href;
const {createRealm,enableDirector}=await import(simulation);
const s=createRealm(123,3);enableDirector(s,{combat:true});
const p=s.players[2];p.x=p.y=.5;
for(let j=-3;j<=3;j++)for(let i=-3;i<=3;i++)p.vision[i+','+j]=Array(16).fill(i===1&&j===0?255:65535);
for(let y=-63;y<=63;y++)for(let x=-63;x<=63;x++)if((x-y)%4===0)s.nodes[x+','+y]={kind:'tree',ready:0,amount:2,cap:2};
for(let i=0;i<72;i++){
 const id='fog-qa-'+i;
 s.people[id]={id,x:12+i%24,y:Math.floor(i/24)*9-9,name:'Survey resident',hp:50,event:'test-only'};
}
const saveKey='nan-browser-preview:ember-realms-v1';
try{
 await call('Network.enable');await call('Page.enable');
 await call('Emulation.setDeviceMetricsOverride',{width:1360,height:960,deviceScaleFactor:1,mobile:false});
 await call('Page.navigate',{url:site});
 await until('!!document.getElementById("resume")?.onclick && !!navigator.serviceWorker?.controller');
 await ev(`localStorage.setItem('${saveKey}',${JSON.stringify(JSON.stringify(s))});localStorage.setItem('${saveKey}-distance-fog','"off"');`);
 await call('Page.reload');
 await until('!!document.getElementById("resume")?.onclick && !document.getElementById("resume").hidden');
 await ev('document.getElementById("resume").click()');
 await until('document.getElementById("map").dataset.terrainVertices');
 const metrics=()=>ev('({...document.getElementById("map").dataset})');
 const noFog=await metrics();
 await ev('document.getElementById("display").click();document.querySelector("[name=distanceFog]").value="low";document.getElementById("displayForm").requestSubmit();');
 await until('document.getElementById("map").dataset.distanceFog==="low"');
 await ev('document.getElementById("close").click()');
 const low=await metrics();
 assert(Number(low.nearbyActors)<Number(noFog.nearbyActors),JSON.stringify({low,noFog}));
 assert(Number(low.terrainVertices)<Number(noFog.terrainVertices),JSON.stringify({low,noFog}));
 await ev('document.getElementById("display").click();document.querySelector("[name=worldView]").value="flat";document.getElementById("displayForm").requestSubmit();');
 await until('document.getElementById("map").dataset.renderer==="2d"');
 await ev('document.getElementById("close").click()');
 await ev('document.getElementById("zoomOut").click();document.getElementById("zoomOut").click()');
 await waitMs(300);
 const shadow=await ev(`(()=>{const c=document.getElementById('map'),b=c.getBoundingClientRect(),z=Math.min(1.05,b.width/800)*Math.pow(Math.max(36,Math.min(b.width/5.3,b.height/3.5))/Math.min(1.05,b.width/800),.548),ctx=c.getContext('2d'),spot=(x,y)=>Array.from(ctx.getImageData(Math.floor(c.width/2+x*z),Math.floor(c.height/2+y*z),1,1).data);return {known:spot(25,-5),unknown:spot(25,6)};})()`);
 assert(shadow.unknown[0]<55&&shadow.known[0]>75,JSON.stringify(shadow));

 const capture=await call('Page.captureScreenshot',{format:'png'});
 const fs=await import('node:fs');fs.writeFileSync('/tmp/nan-fog009/classic-fog.png',Buffer.from(capture.data,'base64'));
 assert.equal((await metrics()).distanceFog,'low');
 await ev('for(let i=0;i<20;i++)document.getElementById("zoomOut").click()');
 await until('document.getElementById("map").dataset.distanceFog==="off"');
 console.log('PASS browser: distance-fog toggle, local geometry/actors culled, flat fog, strategic view preserved',JSON.stringify({backend:low.backend,actors:[noFog.nearbyActors,low.nearbyActors],terrainVertices:[noFog.terrainVertices,low.terrainVertices]}));
}finally{ws.close();}
