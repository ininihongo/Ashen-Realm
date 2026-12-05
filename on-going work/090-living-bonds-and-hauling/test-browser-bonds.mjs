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
  const windowsVirtualKeyCode={Enter:13,Escape:27,ArrowDown:40,Tab:9,F8:119,e:69}[key];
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


import {DatabaseSync} from 'node:sqlite';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
const {unwrapLocalState}=await import(pathToFileURL(resolve(process.env.APP,'worker/local-transfer.mjs')));
const playing='document.body.dataset.playing==="true"';
const closed='!document.querySelector("#dialog").open';
const waitTitle=(c,title)=>c.until('document.querySelector("#dialog").open&&document.querySelector("#title").textContent==='+JSON.stringify(title));
const enter=async c=>{await c.until('!!document.querySelector("#characterCreator")?.open');await c.click('#characterCreator button[type="submit"]');await c.until(playing);};
let db;
try{
 const a=await browser();await a.metrics(1030,740);await a.navigate(host);
 await a.click('#live');await enter(a);await a.until('document.querySelector("#dialog").open');await a.click('#close');await a.until(closed);
 const i=await a.ev(`fetch('/api/realms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'partyInvite',kind:'player',key:JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k=>k.endsWith('ember-realms-live-v1')))).key})}).then(r=>r.json()).then(r=>r.result)`);
 assert(i?.ok,i?.message);
 const b=await browser();await b.metrics(1030,740);await b.navigate(host+'#party='+i.room+'.'+i.token+'.player');
 await b.ev('document.querySelector("#partyJoin input[name=name]").value="Alder"');
 await b.click('#partyJoin button');await enter(b);
 db=new DatabaseSync(process.env.DATA+'/worlds.sqlite');
 const v=unwrapLocalState(db.prepare('SELECT state FROM rooms WHERE id=?').get(i.room).state);
 const pairs=Object.entries(v.world.players);assert.equal(pairs.length,2);
 for(const [j,[,p]] of pairs.entries())Object.assign(p,{x:5.4+j*.45,y:6.5,aimX:1,aimY:0,goal:null,inside:null});
 v.world.buildings={};v.world.people={};v.world.foes={};v.world.drops={};
 db.prepare('UPDATE rooms SET state=?,revision=revision+1 WHERE id=?').run(JSON.stringify(v),i.room);
 await a.cmd('Page.bringToFront');await a.navigate(host);await a.click('#resume');await a.until(playing);
 await a.ev('document.querySelector("#map").focus()');await a.press('e','KeyE');await waitTitle(a,'Player interaction');
 assert(await a.ev("document.querySelector('[data-act=socialOffer][data-kind=faction]')!==null"));
 await a.click('[data-act=socialOffer][data-kind=friend]');
 await a.until("document.querySelector('#body').textContent.includes('Awaiting a reply')");
 await b.cmd('Page.bringToFront');await b.click('#openMenu');await b.until("document.querySelector('#friendsMenu').textContent.includes('1 new')");
 await b.click('#friendsMenu');await waitTitle(b,'Friends');await b.click('[data-act=socialReply][data-accept=yes]');
 await b.until("document.querySelector('#body').textContent.includes('Remove friend')");
 await a.cmd('Page.bringToFront');await a.click('#close');await a.click('#openMenu');await a.click('#friendsMenu');await waitTitle(a,'Friends');
 await a.until("document.querySelector('#body').textContent.includes('Alder')");
 assert(await a.ev("document.querySelector('#body').textContent.includes('Online')"));
 await a.click('#close');await a.until(closed);
 const loaded=unwrapLocalState(db.prepare('SELECT state FROM rooms WHERE id=?').get(i.room).state);
 const p=loaded.world.players[2];
 for(const [id,q] of Object.entries(loaded.world.players))if(id!=='2'){q.x=p.x+5;q.y=p.y;}
 loaded.world.drops.haul={id:'haul',x:p.x+.85,y:p.y,pack:{hide:1},unclaimed:true,corpse:{name:'Ash wolf',wild:'wolf',shape:'wolf',meat:1,angle:0,fadesAt:100000}};
 db.prepare('UPDATE rooms SET state=?,revision=revision+1 WHERE id=?').run(JSON.stringify(loaded),i.room);
 await wait(900);await a.ev('document.querySelector("#map").focus()');await a.press('e','KeyE');await waitTitle(a,'Ash wolf · loot');
 await a.click('[data-act=carryCorpse]');await a.until(closed);
 await a.click('#openMenu');await a.until("document.querySelector('#gameMenu button:not([hidden])').closest('#gameMenu').textContent.includes('Put down body')");
 const btn=await a.ev("[...document.querySelectorAll('#gameMenu button')].find(b=>b.textContent==='Put down body').id");
 await a.click('#'+btn);
 await a.until("document.querySelector('#gameMenu').hidden");
 assert.equal(unwrapLocalState(db.prepare('SELECT state FROM rooms WHERE id=?').get(i.room).state).world.players[2].bodyCarry,undefined);
 assert.deepEqual([...a.errors,...b.errors],[]);
 console.log('PASS browser hosted co-op: E opens player interactions, typed actions and private offer badges, guest accepts and friends show online; pick up and put down a real body.');
}finally{
 db?.close();for(const browserContextId of contexts)await send('Target.disposeBrowserContext',{browserContextId});ws.close();
}
