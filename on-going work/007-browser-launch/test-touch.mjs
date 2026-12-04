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
const game=process.argv[4]?pathToFileURL(process.argv[4]):new URL('../docs/realms/sim.mjs',import.meta.url);
const {createRealm,enableDirector}=await import(game.href);
const s=createRealm(123,3);enableDirector(s,{combat:true});const p=s.players[2];
Object.assign(p,{x:.5,y:.5});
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
 await ev(`localStorage.setItem('${saveKey}',${JSON.stringify(JSON.stringify(s))});localStorage.setItem('${saveKey}-view-style','"flat"');`);
 await call('Page.reload');
 await until('!!document.getElementById("resume")?.onclick && !document.getElementById("resume").hidden');
 await ev('document.getElementById("resume").click()');
 await until('document.querySelector(".touch-controls:not([hidden])")');
 await waitMs(600);
 const rect=await ev('document.getElementById("map").getBoundingClientRect().toJSON()');
 const [x,y]=[rect.x+rect.width/2,rect.y+rect.height/2].map(Math.round);
 const from=Math.min(1.05,rect.width/800),to=Math.max(36,Math.min(rect.width/5.3,rect.height/3.5)),scale=from*Math.pow(to/from,.64);
 const finger=(type,tx,ty)=>call('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'||type==='touchCancel'?[]:[{x:Math.round(tx),y:Math.round(ty),id:1}]});
 const tap=async (tx,ty)=>{await finger('touchStart',tx,ty);await finger('touchEnd');};
 const player=()=>ev(`(dispatchEvent(new Event('pagehide')),JSON.parse(localStorage.getItem('${saveKey}')).players[2])`);
 const wood=(await player()).pack.wood;
 await tap(x+scale,y);await waitMs(270);
 assert.equal((await player()).pack.wood,wood+1,'touch gathered only the tapped tree');
 await tap(x-90,y-5);await waitMs(220);
 const attacked=await player();
 assert(attacked.combatCue&&attacked.aimX<-.75,'tap on empty ground attacked in the tapped direction');
 assert.equal(attacked.pack.wood,wood+1,'a directional attack did not auto-gather from a nearby tree');
 await finger('touchStart',x-30,y+38);await finger('touchMove',x-120,y+38);
 await until('!document.querySelector(".touch-pad").hidden');
 await waitMs(580);await finger('touchEnd');
 const moved=await player();
 assert(moved.x<attacked.x-.15,'drag moved character left');
 await waitMs(250);
 assert(Math.abs((await player()).x-moved.x)<.05,'movement stops on release');
 assert.equal(await ev('document.querySelector(".touch-pad").hidden'),true);
 const menu=await ev('document.querySelector(".touch-menu-button").getBoundingClientRect().toJSON()');
 await tap(menu.x+menu.width/2,menu.y+menu.height/2);
 await until('!document.getElementById("touch-menu").hidden');
 const book=await ev('document.querySelector("[data-touch-action=spellbook]").getBoundingClientRect().toJSON()');
 await tap(book.x+book.width/2,book.y+book.height/2);
 await until('document.getElementById("dialog").open && document.getElementById("title").textContent==="Spellbook"');
 console.log('PASS Chromium mobile emulation: exact tap gathering, directional attack, joystick movement and release, shortcut popup');
}finally{ws.close();}
