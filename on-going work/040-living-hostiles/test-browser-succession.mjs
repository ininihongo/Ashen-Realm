import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
const port=Number(process.env.CHROME_PORT??9224),game=process.env.TEST_URL??'http://127.0.0.1:4193/';
const pause=ms=>new Promise(r=>setTimeout(r,ms));let tab;
for(let i=0;i<50;i++){try{tab=(await (await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(x=>x.type==='page');if(tab)break;}catch{}await pause(150);}
assert(tab,'Browser debugging target');
const ws=new WebSocket(tab.webSocketDebuggerUrl),pending=new Map(),errors=[];let id=0;
ws.addEventListener('message',event=>{
 const v=JSON.parse(event.data);
 if(v.id&&pending.has(v.id)){const [ok,fail]=pending.get(v.id);pending.delete(v.id);v.error?fail(Error(v.error.message)):ok(v.result);}
 if(v.method==='Runtime.exceptionThrown')errors.push(v.params.exceptionDetails.exception?.description??v.params.exceptionDetails.text);
});
await new Promise((ok,fail)=>{ws.addEventListener('open',ok,{once:true});ws.addEventListener('error',fail,{once:true});});
function send(method,params={}){return new Promise((ok,fail)=>{const n=++id;pending.set(n,[ok,fail]);ws.send(JSON.stringify({id:n,method,params}));});}
async function ev(expression){const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result.value;}
async function until(expression){for(let i=0;i<65;i++){if(await ev(expression))return;await pause(110);}throw Error('Expected '+expression+'; '+(await ev('document.body.innerText')).slice(0,1100));}
async function press(key,code=key){const windowsVirtualKeyCode=key==='Escape'?27:key==='Enter'?13:key.toUpperCase().charCodeAt(0);await send('Input.dispatchKeyEvent',{type:'keyDown',key,code,windowsVirtualKeyCode,...(key==='Enter'?{text:'\r',unmodifiedText:'\r'}:{})});await send('Input.dispatchKeyEvent',{type:'keyUp',key,code,windowsVirtualKeyCode});}
async function click(sel){const f=JSON.stringify(sel);await until('!!document.querySelector('+f+')?.offsetParent');await ev('document.querySelector('+f+').click()');}
async function tap(sel){
 const f=JSON.stringify(sel);
 const rect=await ev('(()=>{const el=document.querySelector('+f+');el.scrollIntoView({block:"nearest"});const r=el.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2};})()');
 await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[rect]});
 await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
}
async function snapshot(name){if(!process.env.SCREENSHOT_DIR)return;const v=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});writeFileSync(process.env.SCREENSHOT_DIR+'/'+name+'.png',Buffer.from(v.data,'base64'));}
try{
 await send('Page.enable');await send('Runtime.enable');await send('Emulation.setDeviceMetricsOverride',{mobile:false,width:1000,height:700,deviceScaleFactor:1});
 await send('Page.navigate',{url:game});await until('document.readyState==="complete"&&!!document.getElementById("solo")?.onclick');
 const key='nan-browser-preview:ember-realms-v1';
 const stage=async withAdvisor=>{
  const save=await ev(`(async()=>{const {createRealm,enableDirector}=await import('./realms/sim.mjs');
   const s=createRealm(453801,5);enableDirector(s);Object.assign(s.players[2],{name:'Fallen Knight',hp:0,pack:{gold:98}});
   if(${withAdvisor}){const n='ad1',f='claim1';s.buildings[f]={id:f,type:'flag',hp:100,owner:2,x:5,y:2,radius:.3,stock:{},advisor:n};s.people[n]={id:n,flag:f,name:'Sable',settled:true,advisor:{next:999},x:5.4,y:2.3,hp:62,food:100,water:100,mana:100,stamina:100,pack:{wood:2},quality:{},stats:{},buffs:{}};}
   return JSON.stringify(s);})()`);
  const {identifier}=await send('Page.addScriptToEvaluateOnNewDocument',{source:`${'localStorage.setItem('+JSON.stringify(key)+','+JSON.stringify(save)+');'}`});
  await send('Page.reload',{ignoreCache:true});await until('document.readyState==="complete"&&!!document.getElementById("resume")?.onclick');
  await send('Page.removeScriptToEvaluateOnNewDocument',{identifier});
  await click('#resume');
  await until('document.querySelector("#dialog").open && document.querySelector("#title").textContent==="Game over"');
  assert.equal(await ev('document.querySelector("#close").hidden'),true);
  await press('Escape');
  assert.equal(await ev('document.querySelector("#dialog").open'),true);
 };
 const saved=()=>ev(`JSON.parse(localStorage.getItem(${JSON.stringify(key)}))`);
 await stage(true);
 assert.match(await ev('document.querySelector("[data-choice=advisor]").textContent'),/Sable/);
 await click('[data-choice=advisor]');
 await until('!document.querySelector("#dialog").open');
 assert.equal((await saved()).players[2].name,'Sable');
 assert.equal((await saved()).players[2].pack.wood,2);
 assert.equal((await saved()).people.ad1,undefined);
 await stage(false);
 assert.equal(await ev('document.querySelector("[data-choice=advisor]")===null'),true);
 await click('[data-choice=new]');
 await until('!document.querySelector("#dialog").open');
 assert.equal((await saved()).seed,453801);
 assert.equal((await saved()).players[2].pack.gold,undefined);
 assert.equal((await saved()).players[2].life,1);
 assert.deepEqual(errors,[]);
 console.log('PASS: real browser shows the fatal modal, preserves state on reload, and supports both continuation choices.');
}finally{ws.close();}
