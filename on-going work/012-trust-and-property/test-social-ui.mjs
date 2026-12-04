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
const {createRealm,enableDirector,enableSlowerClock,enableRetribution,doorPoint}=await import(sim.href);
const s=createRealm(123,3),d=enableDirector(s,{combat:true});const p=s.players[2];
s.time=182;enableSlowerClock(s);enableRetribution(s);
Object.assign(p,{x:.5,y:.5});p.pack.lockpick=1;
d.lastSurvey=d.nextEvolution=d.nextEvent=1e8;
for(let y=-8;y<=7;y++)for(let x=-8;x<=7;x++)s.nodes[x+','+y]={kind:'clear',ready:0};
for(const k of ['0,0','-1,0','0,-1','-1,-1'])p.vision[k]=Array(16).fill(65535);
const flag=s.buildings.flag={id:'flag',type:'flag',flag:'flag',owner:2,x:4.5,y:4.5,hp:100,radius:.75,stock:{},wood:0};
const hut=s.buildings.hut={id:'hut',type:'tent',flag:'flag',x:.5,y:2.85,radius:1.5,facing:3,angle:-Math.PI/2,hp:100,door:{hp:45,open:false,locked:true}};
const door=doorPoint(hut);
s.people.mira={id:'mira',name:'Mira',flag:flag.id,settled:true,x:.5,y:-1.05,hp:100,event:'test-only',stats:{},pack:{},town:null,inside:null};
s.people.warden={id:'warden',name:'Warden',flag:flag.id,home:hut.id,inside:hut.id,...doorPoint(hut,-.75),hp:100,settled:true,bed:true,stats:{},pack:{},mealUntil:1e8};
const saveKey='nan-browser-preview:ember-realms-v1';
const state=()=>ev(`(dispatchEvent(new Event('pagehide')),JSON.parse(localStorage.getItem('${saveKey}')))`);
try{
 await call('Network.enable');await call('Page.enable');
 await call('Emulation.setDeviceMetricsOverride',{width:460,height:850,deviceScaleFactor:1,mobile:true,screenWidth:460,screenHeight:850});
 await call('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
 await call('Page.navigate',{url:site});
 await until('!!document.getElementById("resume")?.onclick && !!navigator.serviceWorker?.controller');
 const {identifier}=await call('Page.addScriptToEvaluateOnNewDocument',{source:`localStorage.setItem('${saveKey}',${JSON.stringify(JSON.stringify(s))});localStorage.setItem('${saveKey}-view-style','"flat"');`});
 await call('Page.reload');await until('!!document.getElementById("resume")?.onclick && !document.getElementById("resume").hidden');
 await call('Page.removeScriptToEvaluateOnNewDocument',{identifier});
 await ev('document.getElementById("resume").click()');await waitMs(600);
 await ev('for(let i=0;i<4;i++)document.getElementById("zoomIn").click()');await waitMs(400);
 const r=await ev('document.getElementById("map").getBoundingClientRect().toJSON()');
 const from=Math.min(1.05,r.width/800),to=Math.max(36,Math.min(r.width/5.3,r.height/3.5)),scale=from*Math.pow(to/from,.64+.046*4);
 async function tap(x,y){
  await call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:Math.round(r.x+r.width/2+(x-p.x)*scale),y:Math.round(r.y+r.height/2+(y-p.y)*scale),id:1}]});
  await call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 }
 await tap(s.people.mira.x,s.people.mira.y);
 await until('document.getElementById("title").textContent==="Mira"');
 assert.equal(await ev('document.getElementById("body").textContent.includes("Personal favor: 0 / 100")'),true);
 assert.equal(await ev('[...document.querySelectorAll("#body button")].find(b=>b.textContent==="Invite to party").disabled'),true);
 await ev('document.querySelector("[data-act=talkPage][data-kind=gift]").click()');
 await ev('document.querySelector("[data-act=residentGift][data-item=food]").click()');
 await until('document.getElementById("body").textContent.includes("already gave them a gift")');
 assert.equal((await state()).players[2].pack.food,p.pack.food-1);
 assert((await state()).players[2].residentFavor.mira.favor>0);
 await ev('document.getElementById("close").click()');
 await tap(door.x,door.y);
 await until('document.getElementById("title").textContent==="Locked door"');
 assert.equal(await ev('!!document.querySelector("[data-act=doorChoice][data-mode=strike]")'),true);
 await ev('document.querySelector("[data-act=doorChoice][data-mode=knock]").click()');
 await until('document.getElementById("body").textContent.includes("has come to the door")');
 assert((await state()).buildings.hut.door.locked);
 await ev('document.querySelector("[data-act=converse][data-id=warden]").click()');
 await until('document.getElementById("title").textContent==="Warden"');
 await ev('document.getElementById("close").click()');
 await tap(door.x,door.y);
 await until('document.getElementById("title").textContent==="Locked door"');
 await ev('document.querySelector("[data-act=doorChoice][data-mode=pick]").click()');
 await until('!document.getElementById("dialog").open');
 const unlocked=await state();
 assert.equal(unlocked.players[2].pack.lockpick??0,0);
 assert.equal(unlocked.buildings.hut.door.locked,false);
 assert.equal(unlocked.buildings.hut.door.open,false);
 await tap(door.x,door.y);await waitMs(180);
 assert.equal((await state()).buildings.hut.door.open,true);
 console.log('PASS real Chromium touch: favor and gift UI, locked-door choices, resident physically answers, pick consumes then door opens on tap');
}finally{ws.close();}
