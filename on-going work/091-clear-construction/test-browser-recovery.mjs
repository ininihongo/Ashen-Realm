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
const load=f=>import(pathToFileURL(resolve(process.env.APP,f)));
const {unwrapLocalState}=await load('worker/local-transfer.mjs');
const {doorPoint,blocked,roomAt}=await load('public/realms/sim.mjs');
const {wetPlacementTile}=await load('public/realms/world.mjs');
const playing='document.body.dataset.playing==="true"';
const enter=async c=>{await c.until('!!document.querySelector("#characterCreator")?.open');await c.click('#characterCreator button[type="submit"]');await c.until(playing);};
let db;
try{
 const a=await browser();await a.metrics(1030,740);await a.navigate(host);
 await a.click('#live');await enter(a);await a.until('document.querySelector("#dialog").open');await a.click('#close');
 const invitation=await a.ev(`fetch('/api/realms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'partyInvite',kind:'player',key:JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k=>k.endsWith('ember-realms-live-v1')))).key})}).then(r=>r.json()).then(r=>r.result)`);
 assert(invitation?.ok,invitation?.message);
 const b=await browser();await b.metrics(420,750,true);
 await b.navigate(host+'#party='+invitation.room+'.'+invitation.token+'.player');
 await b.ev('document.querySelector("#partyJoin input[name=name]").value="Guest"');
 await b.click('#partyJoin button');await enter(b);
 db=new DatabaseSync(process.env.DATA+'/worlds.sqlite');
 const get=()=>unwrapLocalState(db.prepare('SELECT state FROM rooms WHERE id=?').get(invitation.room).state);
 const initial=get(),s=initial.world;
 const records=Object.entries(s.players);
 assert.equal(records.length,2);
 const h=records.find(([r])=>r!=='2')[1],owner=s.players[2];
 let q;
 for(let y=-6;y<=9&&!q;y++)for(let x=-8;x<=8;x++)
  if(!wetPlacementTile(s,x,y)&&!wetPlacementTile(s,x+1,y)){q={x:x+.5,y:y+.5};break;}
 assert(q);
 const hut={...q,id:'legacyHut',type:'tent',radius:1.25,angle:0,hp:100,door:{hp:45,open:false,locked:true},stock:{},queue:[],qualities:{}};
 s.buildings={legacyHut:hut};s.foes={};s.people={};s.drops={};
 Object.assign(owner,doorPoint(hut),{inside:null,goal:null,clearanceMove:0});
 Object.assign(h,{x:q.x,y:q.y,inside:hut.id,goal:null,clearanceMove:0});
 assert(blocked(s,owner.x,owner.y));const ox=owner.x,oy=owner.y;
 db.prepare('UPDATE rooms SET state=?,revision=revision+1 WHERE id=?').run(JSON.stringify(initial),invitation.room);
 await b.tap('#openMenu');await b.tap('#unstuck');
 await b.until("document.querySelector('#notice').textContent.includes('You can still move')");
 assert.equal(get().world.players[h.role].clearanceMove,0,'guest can walk inside a normal locked room and cannot bypass it');
 await a.cmd('Page.bringToFront');await a.click('#openMenu');await a.click('#unstuck');
 await a.until("document.querySelector('#notice').textContent.includes('nearest clear space')");
 const newWorld=get().world,recovered=newWorld.players[2];
 assert.equal(recovered.clearanceMove,1);
 assert(!roomAt(newWorld,recovered.x,recovered.y)&&!blocked(newWorld,recovered.x,recovered.y));
 assert(Math.hypot(ox-recovered.x,oy-recovered.y)<3);
 assert.equal(newWorld.players[h.role].inside,hut.id);
 assert.equal(newWorld.players[h.role].clearanceMove,0);
 assert.deepEqual([...a.errors,...b.errors],[]);
 console.log('PASS in hosted browser with two seats: Field Menu button recovers an embedded hero and refuses to move their mobile guest out of a usable locked room.');
}finally{
 db?.close();for(const browserContextId of contexts)await send('Target.disposeBrowserContext',{browserContextId});ws.close();
}
