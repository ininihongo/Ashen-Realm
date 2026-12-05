// Requires a disposable Chromium profile with DevTools listening on CHROME_PORT,
// a local server for docs at PAGES_URL, and for multiplayer an isolated game host
// at HOST_URL. Never point this test at a personal profile or actual save folder.
import assert from 'node:assert/strict';


const port=Number(process.env.CHROME_PORT??9248);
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
  const windowsVirtualKeyCode={Enter:13,Escape:27,ArrowDown:40,Tab:9,F8:119,e:69," ":32}[key];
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
 const invite=await a.ev(`fetch('/api/realms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'partyInvite',kind:'player',key:JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k=>k.endsWith('ember-realms-live-v1')))).key})}).then(r=>r.json()).then(r=>r.result)`);
 assert(invite?.ok,invite?.message);
 const b=await browser();await b.metrics(1030,740);await b.navigate(host+'#party='+invite.room+'.'+invite.token+'.player');
 await b.ev('document.querySelector("#partyJoin input[name=name]").value="Alder"');await b.click('#partyJoin button');await enter(b);
 db=new DatabaseSync(process.env.DATA+'/worlds.sqlite');
 const read=()=>unwrapLocalState(db.prepare('SELECT state FROM rooms WHERE id=?').get(invite.room).state);
 const edit=fn=>{const q=read();fn(q.world);db.prepare('UPDATE rooms SET revision=revision+1,state=? WHERE id=?').run(JSON.stringify(q),invite.room);};
 const {heroBed}=await import(pathToFileURL(resolve(process.env.APP,'public/realms/sim.mjs')));
 edit(s=>{
  s.foes={};s.people={};s.drops={};s.buildings={};s.director.nextEvent=s.director.nextCampSeed=1e7;
  const h=s.buildings.h={type:'house',familyCot:true,id:'h',flag:'f',x:8.5,y:5.5,radius:1.2,hp:100,owner:2,stock:{},queue:[],qualities:{},door:{hp:45,open:true}};
  s.buildings.f={id:'f',type:'flag',flag:'f',x:5.5,y:5.5,owner:2,hp:100,stock:{},queue:[],qualities:{}};
  const p=s.players[2];Object.assign(p,{x:h.x,y:h.y,inside:h.id,houseHeight:0,houseRamp:null,goal:null,combat:null});
  const bed=heroBed(s,p);assert(bed);Object.assign(p,{x:bed.x,y:bed.y});
  s.drops.body={id:'body',x:p.x,y:p.y,inside:h.id,houseHeight:0,unclaimed:true,pack:{hide:2},corpse:{name:'Ash wolf',wild:'wolf',shape:'wolf',meat:2,angle:0,fadesAt:1e7}};
 });
 const reload=async()=>{await a.cmd('Page.bringToFront');await a.navigate(host);await a.click('#resume');await a.until(playing);await a.until(closed);await a.ev('document.querySelector("#map").focus()');};
 const api=async payload=>a.ev(`fetch('/api/realms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...${JSON.stringify(payload)},key:JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k=>k.endsWith('ember-realms-live-v1')))).key})}).then(r=>r.json()).then(r=>r.result)`);
 await reload();
 assert((await api({action:'sleep',mode:'hour'})).ok);
 await a.until('document.querySelector("#cancelAction").textContent==="Wake"&&!document.querySelector("#cancelAction").hidden');
 const p=()=>read().world.players[2],xy=()=>[p().x,p().y],start=xy();
 await a.cmd('Input.dispatchKeyEvent',{type:'keyDown',key:'d',code:'KeyD',windowsVirtualKeyCode:68});
 await wait(450);
 await a.cmd('Input.dispatchKeyEvent',{type:'keyUp',key:'d',code:'KeyD',windowsVirtualKeyCode:68});
 assert(p().rest);assert.deepEqual(xy(),start);
 await a.press('Escape');await a.until('document.querySelector("#cancelAction").textContent==="Cancel"');
 assert(!p().rest);
 const carry=async()=>{const r=await api({action:'carryCorpse',id:'body'});assert(r.ok,r.message);await a.until('!document.querySelector("#corpseCarryMenu")?.hidden && !!document.querySelector("#corpseCarryMenu")');};
 const landed=async()=>{
  for(let i=0;i<30&&p().bodyCarry;i++)await wait(100);
  const q=read().world.drops.body;
  assert(!p().bodyCarry,'Attack input did not drop the body');
  assert.deepEqual([q.x,q.y],xy());assert.equal(q.pack.hide,2);assert(!p().combat);
 };
 await carry();await a.press(' ','Space');await landed();
 await carry();await a.click('#openMenu');await a.click('#corpseCarryMenu');await landed();
 await carry();
 await a.ev(`(()=>{window.__btn=false;Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[{id:'standard virtual gamepad',index:0,connected:true,mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:17},(_,i)=>({pressed:i===7&&window.__btn,value:i===7&&window.__btn?1:0}))}]});})()`);
 await a.until('document.querySelector("#map").dataset.gamepad==="ready"');
 await a.ev('window.__btn=true');await landed();await a.ev('window.__btn=false');
 await a.metrics(480,750,true);
 await carry();
 // Software-rendered CI stalls several frames between CDP touch commands.
 // Deliver real PointerEvent objects in one page task to test the tap timing.
 await a.ev(`(()=>{const map=document.querySelector('#map'),r=map.getBoundingClientRect(),old=map.setPointerCapture;
  map.setPointerCapture=()=>{};
  try{for(const pointerId of [41,42])for(const type of ['pointerdown','pointerup']){
   map.dispatchEvent(new PointerEvent(type,{pointerId,pointerType:'touch',clientX:r.left+r.width*.55,clientY:r.top+r.height*.39,
    button:0,buttons:type==='pointerdown'?1:0,isPrimary:true,bubbles:true,cancelable:true}));
  }}finally{map.setPointerCapture=old;}
 })()`);
 await landed();
 assert.deepEqual(a.errors,[]);
 console.log('PASS Chromium: movement in bed, Escape recovery, Space, retained menu Drop, standard gamepad trigger and mobile double-tap.');
}finally{
 db?.close();for(const browserContextId of contexts)await send('Target.disposeBrowserContext',{browserContextId}).catch(()=>{});
 ws.close();
}
