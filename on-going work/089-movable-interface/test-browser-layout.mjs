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
 await cmd('Page.enable');await cmd('Runtime.enable');await cmd('Page.bringToFront');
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
  const windowsVirtualKeyCode={Enter:13,Escape:27,ArrowDown:40,Tab:9,F8:119}[key];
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
const edit="document.body.classList.contains('layout-editing')";
const ver="document.querySelector('.lobby-history-list .lobby-patch-version')?.textContent";
const rect=(c,id)=>c.ev(`(()=>{const r=document.querySelector(${JSON.stringify(id)}).getBoundingClientRect();return [r.left,r.top,r.right,r.bottom]})()`);
const playing='document.body.dataset.playing==="true"';
const enter=async (c,selector='#solo')=>{await c.click(selector);await c.until('!!document.querySelector("#characterCreator")?.open');await c.click('#characterCreator button[type="submit"]');await c.until(playing);};
const mouse=async(c,sel,dx,dy)=>{
 const [l,t,r,b]=await rect(c,sel),x=(l+r)/2,y=(t+b)/2;
 await c.cmd('Input.dispatchMouseEvent',{type:'mousePressed',x,y,button:'left',buttons:1,clickCount:1});
 await c.cmd('Input.dispatchMouseEvent',{type:'mouseMoved',x:x+dx,y:y+dy,button:'left',buttons:1});
 await c.cmd('Input.dispatchMouseEvent',{type:'mouseReleased',x:x+dx,y:y+dy,button:'left',buttons:0,clickCount:1});
};
const touch=async(c,sel,dx,dy)=>{
 const [l,t,r,b]=await rect(c,sel),x=(l+r)/2,y=(t+b)/2;
 await c.cmd('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y,id:1}]});
 await c.cmd('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+dx,y:y+dy,id:1}]});
 await c.cmd('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
};
try{
 const c=await browser();await c.metrics(1100,780);await c.navigate(pages);
 await c.until('!!navigator.serviceWorker.controller');assert.equal(await c.ev(ver),'088');
 await enter(c);
 await c.cmd('Page.navigate',{url:'about:blank'});await c.until('location.href==="about:blank"');
 symlinkSync(process.env.NEW_DOCROOT,process.env.PAGE_SYMLINK+'.new','dir');renameSync(process.env.PAGE_SYMLINK+'.new',process.env.PAGE_SYMLINK);
 await c.navigate(pages);
 for(let i=0;i<3;i++){if(await c.ev('navigator.serviceWorker.getRegistration().then(r=>r.update()).then(()=>true).catch(()=>false)'))break;await wait(450);}
 await c.until('navigator.serviceWorker.getRegistration().then(r=>!!r.waiting)||'+ver+'==="089"');
 await c.cmd('Page.navigate',{url:'about:blank'});await c.until('location.href==="about:blank"');await c.navigate(pages);
 await c.until(ver+'==="089"');await c.click('#resume');await c.until(playing);
 const old=await rect(c,'#heroHud');await c.press('F8');await c.until(edit);
 assert.equal(await c.ev('document.querySelectorAll("[data-layout-panel]").length'),8);
 await mouse(c,'#heroHud .layout-grip',240,115);
 const moved=await rect(c,'#heroHud');assert(moved[0]>old[0]+200&&moved[1]>old[1]+100);
 await c.press('F8');assert(!await c.ev(edit));assert.deepEqual(await rect(c,'#heroHud'),moved);
 assert(await c.ev("JSON.parse(localStorage.getItem('nan-interface-layout-v1'))?.hero[0]>0"),'HUD drag persisted before navigation');
 await c.click('#openMenu');await c.click('#pack');await c.until("document.querySelector('#dialog').open");
 const dialog=await rect(c,'#dialog');await c.press('F8');await c.until(edit);
 await mouse(c,'#dialog .layout-grip',105,85);
 await wait(60);const bag=await rect(c,'#dialog');assert(bag[0]>dialog[0]+15&&bag[1]>dialog[1]+45,JSON.stringify({dialog,bag}));
 await c.press('Escape');assert(!await c.ev(edit));assert(await c.ev("document.querySelector('#dialog').open"));
 await c.click('#close');await c.click('#openMenu');await c.click('#spellbook');
 assert(!await c.ev("document.querySelector('#dialog').style.translate"),'spellbook keeps a separate anchor');
 await c.click('#close');await c.click('#openMenu');await c.click('#pack');await wait(70);
 assert.deepEqual(await rect(c,'#dialog'),bag);await c.click('#close');
 await c.cmd('Network.enable');
 await c.cmd('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
 await c.navigate(pages);await c.click('#resume');await c.until(playing);await wait(70);
 assert.deepEqual(await rect(c,'#heroHud'),moved);
 await c.metrics(390,740,true);await wait(110);
 const narrower=await rect(c,'#heroHud');assert(narrower[0]>=0&&narrower[2]<=390&&narrower[3]<=740);
 await c.tap('#layoutToggle');await c.until(edit);
 const combat=await rect(c,'.combat-tools');
 await touch(c,'.combat-tools .layout-grip',-110,-160);
 const combatMoved=await rect(c,'.combat-tools');assert(combatMoved[1]<combat[1]-120,JSON.stringify({combat,combatMoved}));
 await c.tap('#layoutToggle');assert(!await c.ev(edit));
 await c.tap('#openMenu');await c.tap('#pack');await c.until("document.querySelector('#dialog').open");
 await c.tap('#layoutSheet');await c.until(edit);await wait(65);
 const mobileBag=await rect(c,'#dialog');
 await touch(c,'#dialog .layout-grip',-12,-43);
 assert((await rect(c,'#dialog'))[1]<mobileBag[1]-16);
 await c.tap('#layoutSheet');await c.tap('#close');
 await c.metrics(760,430,true);await wait(90);const horizontal=await rect(c,'.combat-tools');
 assert(horizontal[0]>=0&&horizontal[2]<=760&&horizontal[3]<=430);
 assert.deepEqual(c.errors,[]);
 console.log('PASS desktop F8 and mouse, saved per-menu and HUD positions, offline return, touch drag and rotation bounds');
 if(host){
  const g=await browser();
  await g.cmd('Page.addScriptToEvaluateOnNewDocument',{source:`
    window.padTest={axes:[0,0,0,0],button:-1,reads:0};
    Object.defineProperty(navigator,'getGamepads',{value:()=>{window.padTest.reads++;return [{
     connected:true,mapping:'standard',index:0,id:'Standard Gamepad',axes:window.padTest.axes,
     buttons:Array.from({length:17},(_,i)=>({pressed:i===window.padTest.button,value:Number(i===window.padTest.button)}))
    }];}});`});
  await g.metrics(1024,720);await g.navigate(host);await enter(g,'#live');await g.until("document.querySelector('#dialog').open");await g.click('#close');await g.until("!document.querySelector('#dialog').open");
  await g.until("document.querySelector('#map').dataset.gamepad==='ready'");
  const push=async i=>{
   const before=await g.ev('window.padTest.button='+i+';window.padTest.reads');
   await g.until('window.padTest.reads>'+before);
   const after=await g.ev('window.padTest.button=-1;window.padTest.reads');
   await g.until('window.padTest.reads>'+after);
  };
  await push(9);await g.until("!document.querySelector('#gameMenu').hidden");
  // Start at the real menu's focused button, then use the same focus and accept path as a console.
  await g.ev("document.querySelector('#layoutMenu').focus()");await push(0);await g.until(edit);
  assert.equal(await g.ev("document.querySelector('[data-layout-selected=true]')?.dataset.layoutPanel"),'field');
  await push(5);assert.equal(await g.ev("document.querySelector('[data-layout-selected=true]')?.dataset.layoutPanel"),'hero');
  const before=await rect(g,'#heroHud');await g.ev('window.padTest.axes=[1,.35,0,0]');await wait(800);await g.ev('window.padTest.axes=[0,0,0,0]');
  assert((await rect(g,'#heroHud'))[0]>before[0]+18);
  await push(0);assert(!await g.ev(edit));
  assert(await g.ev("JSON.parse(localStorage.getItem('nan-interface-layout-v1')).hero[0]>0"));
  assert.deepEqual(g.errors,[]);
  console.log('PASS dedicated edition with standard gamepad buttons: unlock through menu, select, nudge and lock');
 }
}finally{
 for(const browserContextId of contexts)await send('Target.disposeBrowserContext',{browserContextId});
 ws.close();
}
