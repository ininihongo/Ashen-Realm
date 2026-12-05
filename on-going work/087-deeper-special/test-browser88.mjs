// Requires a disposable Chromium profile with DevTools listening on CHROME_PORT,
// a local server for docs at PAGES_URL, and for multiplayer an isolated game host
// at HOST_URL. Never point this test at a personal profile or actual save folder.
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';

const port=Number(process.env.CHROME_PORT??9248);
const pages=process.env.PAGES_URL??'http://127.0.0.1:4218/';
const host=process.env.HOST_URL;
const profile=await (await fetch('http://127.0.0.1:'+port+'/json/version')).json();
const ws=new WebSocket(profile.webSocketDebuggerUrl),commands=new Map(),errors=new Map();
let serial=0;
const wait=ms=>new Promise(r=>setTimeout(r,ms));
await new Promise((ok,fail)=>{ws.addEventListener('open',ok,{once:true});ws.addEventListener('error',fail,{once:true});});
ws.addEventListener('message',event=>{
 const m=JSON.parse(event.data);
 if(m.id&&commands.has(m.id)){
  const [ok,fail]=commands.get(m.id);commands.delete(m.id);m.error?fail(Error(m.error.message)):ok(m.result);
 }
 if(m.method==='Runtime.exceptionThrown'&&errors.has(m.sessionId))
  errors.get(m.sessionId).push(m.params.exceptionDetails.exception?.description??m.params.exceptionDetails.text);
});
const send=(method,params={},sessionId)=>new Promise((resolve,reject)=>{
 const id=++serial;commands.set(id,[resolve,reject]);ws.send(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})}));
});
const contexts=[];
async function browser(){
 const {browserContextId}=await send('Target.createBrowserContext');
 contexts.push(browserContextId);
 const {targetId}=await send('Target.createTarget',{url:'about:blank',browserContextId});
 const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true});
 errors.set(sessionId,[]);
 const cmd=(method,args)=>send(method,args,sessionId);
 await cmd('Page.enable');await cmd('Runtime.enable');
 const ev=async expression=>{
  const r=await cmd('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true,userGesture:true});
  if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);
  return r.result.value;
 };
 const until=async (expression,label=expression)=>{
  for(let i=0;i<80;i++){if(await ev(expression))return;await wait(125);}
  throw Error('Waiting for '+label+'; '+(await ev('document.body?.innerText??""')).slice(0,1250));
 };
 const click=async selector=>{
  const q=JSON.stringify(selector);
  await until('!!document.querySelector('+q+')?.offsetParent',selector);
  return ev('document.querySelector('+q+').click()');
 };
 const tap=async selector=>{
  const q=JSON.stringify(selector);
  await until('!!document.querySelector('+q+')?.offsetParent',selector);
  const pt=await ev(`(()=>{const el=document.querySelector(${q});el.scrollIntoView({block:'nearest'});const r=el.getBoundingClientRect();return{x:r.x+r.width*.5,y:r.y+r.height*.5};})()`);
  await cmd('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[pt]});
  await cmd('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 };
 const press=async (key,code=key)=>{
  const windowsVirtualKeyCode={Enter:13,Escape:27,ArrowDown:40,Tab:9}[key];
  await cmd('Input.dispatchKeyEvent',{type:'keyDown',key,code,windowsVirtualKeyCode});
  await cmd('Input.dispatchKeyEvent',{type:'keyUp',key,code,windowsVirtualKeyCode});
 };
 const navigate=async url=>{
  for(let attempt=0;attempt<3;attempt++){
   await cmd('Page.navigate',{url});
   try{await until('document.readyState==="complete"&&!!document.getElementById("solo")?.onclick','title screen initialized');return;}
   catch(e){if(attempt===2)throw e;}
  }
 };
 const metrics=async (width,height,mobile=false)=>{
  await cmd('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile});
  if(mobile)await cmd('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
 };
 return {cmd,ev,until,click,tap,press,navigate,metrics,errors:errors.get(sessionId)};
}
import {renameSync,symlinkSync} from 'node:fs';
const ver="document.querySelector('.lobby-history-list .lobby-patch-version')?.textContent";
const key="nan-browser-preview:ember-realms-v1",save=`JSON.parse(localStorage.getItem("${key}"))`;
try{
 const c=await browser();await c.metrics(1060,720);await c.navigate(pages);
 await c.until('!!navigator.serviceWorker.controller');assert.equal(await c.ev(ver),'086');
 await c.click('#solo');await c.until('!!document.querySelector("#characterCreator")?.open');
 await c.click('#characterCreator button[type="submit"]');
 await c.until(save+'?.players?.[2]?.appearance');
 const look=await c.ev(save+'?.players?.[2]?.appearance');
 await c.cmd('Page.navigate',{url:'about:blank'});await c.until('location.href==="about:blank"');
 symlinkSync(process.env.NEW_DOCROOT,process.env.PAGE_SYMLINK+'.new','dir');renameSync(process.env.PAGE_SYMLINK+'.new',process.env.PAGE_SYMLINK);
 await c.navigate(pages);
 await c.ev(`(()=>{const w=${save},p=w.players[2];p.stats.endurance=25;
  p.specialPicks=['endurance-1','endurance-4','endurance-7','endurance-12'];
  p.specialSlots=['endurance-12',null,null];localStorage.setItem("${key}",JSON.stringify(w));return true})()`);
 await c.ev('navigator.serviceWorker.getRegistration().then(r=>r.update()).then(()=>true)');
 await c.until('navigator.serviceWorker.getRegistration().then(r=>!!r.waiting)||'+ver+'==="087"');
 await c.cmd('Page.navigate',{url:'about:blank'});await c.until('location.href==="about:blank"');await c.navigate(pages);
 await c.until(ver+'==="087"');
 await c.cmd('Network.enable');await c.cmd('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
 await c.click('#resume');await c.until('document.body.dataset.playing==="true"');
 assert(await c.ev("!!document.querySelector('#abilityBar [data-special=endurance-12]')"));
 await c.click('#openMenu');await c.click('#special');
 assert.deepEqual(await c.ev("[...document.querySelectorAll('.special-grid')].map(e=>e.children.length)"),[3,5,7,3]);
 assert.equal(await c.ev("getComputedStyle(document.querySelector('[data-cols=\"7\"]')).gridTemplateColumns.split(' ').length"),7);
 assert.equal(await c.ev("document.querySelectorAll('.special-unknown').length"),15);
 await c.click('[data-act=specialTab][data-stat=endurance]');
 assert.equal(await c.ev("document.querySelectorAll('.special-unknown').length"),0);
 assert.equal(await c.ev("document.querySelectorAll('.special-known').length"),4);
 await c.metrics(390,680,true);
 await c.tap('[data-act=specialLearn][data-id=endurance-18]');
 assert.equal(await c.ev("document.querySelectorAll('.special-known').length"),5);
 assert.equal(await c.ev("getComputedStyle(document.querySelector('[data-cols=\"7\"]')).gridTemplateColumns.split(' ').length"),3);
 assert.deepEqual(await c.ev(save+'?.players?.[2]?.appearance'),look);
 assert.equal(await c.ev(save+'?.players?.[2]?.specialSlots[0]'),'endurance-12');
 assert.deepEqual(c.errors,[]);
 console.log('PASS actual previous cached build upgrades offline; 3/5/7/3, responsive wrapping, old move retained and new expert perk learned by touch.');
}finally{
 for(const browserContextId of contexts)await send('Target.disposeBrowserContext',{browserContextId});
 ws.close();
}
