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
  await cmd('Page.navigate',{url});
  await until('document.readyState==="complete"&&!!document.getElementById("solo")?.onclick','title screen initialized');
 };
 const metrics=async (width,height,mobile=false)=>{
  await cmd('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile});
  if(mobile)await cmd('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
 };
 return {cmd,ev,until,click,tap,press,navigate,metrics,errors:errors.get(sessionId)};
}
const open='!!document.getElementById("characterCreator")?.open';
const playing='document.body.dataset.playing==="true"';
const pic=`(()=>{let hash=2166136261;for(const c of document.querySelector("#characterCreator canvas").toDataURL())hash=Math.imul(hash^c.charCodeAt(0),16777619);return hash>>>0;})()`;
const payload=(a)=>JSON.stringify(a);
const setLook=(client,appearance)=>client.ev(`(()=>{const look=${payload(appearance)};
 for(const [key,value] of Object.entries(look)){
  const el=document.getElementById('heroLook-'+key);el.value=String(value);el.dispatchEvent(new Event('input',{bubbles:true}));
 }
 return Object.fromEntries([...document.querySelectorAll('#characterCreator select')].map(e=>[e.name,e.value]));
})()`);
const localSave='JSON.parse(localStorage.getItem("nan-browser-preview:ember-realms-v1"))';
const hostLook={hair:'locks',head:'square',body:'athletic',height:190,gender:'male',skin:'umber'};
const freshLook={hair:'ponytail',head:'angular',body:'broad',height:195,gender:'female',skin:'deep'};

async function recordNetwork(c){
 await c.ev(`(()=>{
  window.characterPackets=[];const forward=window.fetch.bind(window);
  window.fetch=async (uri,options)=>{
   if(!String(uri).endsWith('/api/realms')||!options?.body)return forward(uri,options);
   const req=JSON.parse(options.body);if(!['create','partyJoin'].includes(req.action))return forward(uri,options);
   const packet={req};characterPackets.push(packet);
   try{
    const r=await forward(uri,options);
    packet.http=r.status;
    void r.clone().json().then(v=>{packet.res=v;},e=>{packet.error=e.name+': '+e.message;});
    return r;
   }catch(e){packet.error=e.name+': '+e.message;throw e;}
  };
 })()`);
}
async function entered(c,label){
 try{await c.until(playing,label);await c.until('!!characterPackets[0]?.res','realm request receives a response');}
 catch(e){
  const why=await c.ev(`JSON.stringify(characterPackets.map(p=>({action:p.req.action,http:p.http,error:p.error,result:p.res?.error??p.res?.result?.message??p.res?.ok})))`);
  throw Error(e.message+'\nConnection diagnostics: '+why);
 }
}
async function hostRealm(c,appearance){
 await recordNetwork(c);
 await c.click('#live');await c.until(open);
 assert.equal(await c.ev('characterPackets.length'),0,'opening the wizard does not create a hosted realm');
 await setLook(c,appearance);await c.click('#characterCreatorEnter');await entered(c,'hosted realm starts');
 const v=await c.ev('characterPackets[0]');
 assert.equal(v.req.action,'create');assert.deepEqual(v.req.appearance,appearance);
 assert.deepEqual(v.res.world.players[2].appearance,appearance);
 return v.res.key;
}
async function makeInvite(c,code){
 return c.ev(`(async()=>{
 const r=await fetch('/api/realms',{method:'POST',headers:{'Content-Type':'application/json'},
   body:JSON.stringify({action:'partyInvite',key:${JSON.stringify(code)},kind:'player'})});
 const j=await r.json();if(!j.ok)throw Error(j.error??j.result?.message??'Invite failed');
 return j.result.short;
})()`);
}
try{
 const local=await browser();await local.metrics(1100,800);await local.navigate(pages);
 await local.click('#solo');await local.until(open);
 assert.equal(await local.ev('document.activeElement.id'),'heroLook-hair');
 assert.equal(await local.ev('document.querySelectorAll("#characterCreator select").length'),6);
 assert.equal(await local.ev(localSave),null,'opening the wizard does not create a solo save');
 assert.equal(await local.ev('document.querySelector("#characterCreator canvas").hidden'),false,'live world model present');
 const initial=await local.ev(pic);
 await local.press('ArrowDown');
 assert.notEqual(await local.ev(pic),initial,'native keyboard selection changes the actual model');
 await local.click('#characterCreatorReset');assert.equal(await local.ev(pic),initial);
 await local.click('#characterCreatorShuffle');assert.notEqual(await local.ev(pic),initial);
 await local.press('Escape');await local.until('!'+open);
 assert.equal(await local.ev('document.activeElement.id'),'solo','Escape returns focus to the launching button');
 assert.equal(await local.ev(localSave),null,'cancelled wizard does not write a save');
 await local.cmd('Page.bringToFront');
 await local.ev(`(()=>{
  const buttons=Array.from({length:16},()=>({pressed:false,value:0}));
  window.testPad=(i,pressed)=>Object.assign(buttons[i],{pressed,value:Number(pressed)});
  Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[{index:0,id:'Fixture pad',connected:true,mapping:'standard',axes:[0,0,0,0],buttons}]});
 })()`);
 await local.until('document.getElementById("map").dataset.gamepad==="ready"');
 await local.click('#solo');await local.until(open);
 const oldHair=await local.ev('document.querySelector("#heroLook-hair").value');
 await local.ev('testPad(15,true)');
 await local.until('document.querySelector("#heroLook-hair").value!=='+JSON.stringify(oldHair),'D-pad right changes appearance');
 await local.ev('testPad(15,false);testPad(1,true)');await local.until('!'+open,'controller B returns to title');
 await local.ev('testPad(1,false);delete navigator.getGamepads');
 await local.metrics(380,720,true);await local.tap('#solo');await local.until(open);
 const rect=await local.ev('JSON.parse(JSON.stringify(document.getElementById("characterCreator").getBoundingClientRect()))');
 assert(rect.left>=0&&rect.right<=380&&rect.top>=0&&rect.bottom<=720,'wizard fits a phone viewport');
 const enter=await local.ev('document.getElementById("characterCreatorEnter").getBoundingClientRect().toJSON()');
 assert(enter.top>=0&&enter.bottom<=720,'Enter is visible in the mobile viewport without scrolling');
 await local.metrics(360,520,true);
 const short=await local.ev('document.getElementById("characterCreatorEnter").getBoundingClientRect().toJSON()');
 assert(short.top>=0&&short.bottom<=520,'Enter remains visible on very short screens');
 await local.metrics(380,720,true);
 await setLook(local,freshLook);
 const front=await local.ev(pic);
 await local.tap('[aria-label="Rotate preview right"]');
 await local.until(pic+'!=='+front,'touch rotates the model');
 if(process.env.CHARACTER_SCREENSHOT)writeFileSync(process.env.CHARACTER_SCREENSHOT,Buffer.from((await local.cmd('Page.captureScreenshot',{format:'png'})).data,'base64'));
 await local.tap('#characterCreatorEnter');await local.until(playing,'solo realm starts after touch confirmation');
 assert.deepEqual(await local.ev(localSave+'.players[2].appearance'),freshLook);
 await local.navigate(pages);await local.tap('#resume');await local.until(playing);
 assert.equal(await local.ev(open),false,'Continue does not run character creation');
 assert.deepEqual(await local.ev(localSave+'.players[2].appearance'),freshLook);
 assert.deepEqual(local.errors,[]);
 console.log('PASS: Pages Start Selection/Cancel, native keyboard and controller controls, randomize/reset, mobile touch/rotation/commit, and unchanged Continue.');

 // An earlier save uses a stable first appearance without imposing the editor.
 const legacy=await browser();await legacy.navigate(pages);
 await legacy.ev(`(async()=>{
  const {createRealm}=await import('./realms/sim.mjs');const s=createRealm(893244,6),p=s.players[2];
  delete p.appearance;p.gender='male';
  localStorage.setItem('nan-browser-preview:ember-realms-v1',JSON.stringify(s));
 })()`);
 await legacy.navigate(pages);await legacy.click('#resume');await legacy.until(playing);
 await legacy.ev('window.dispatchEvent(new Event("pagehide"))');
 assert.equal(await legacy.ev(open),false);
 const upgraded=await legacy.ev(localSave+'.players[2].appearance');
 assert.equal(upgraded?.gender,'male');
 await legacy.navigate(pages);await legacy.click('#resume');await legacy.until(playing);
 await legacy.ev('window.dispatchEvent(new Event("pagehide"))');
 assert.deepEqual(await legacy.ev(localSave+'.players[2].appearance'),upgraded);
 assert.deepEqual(legacy.errors,[]);
 console.log('PASS: uncustomized legacy hero is sealed once with established gender and resumes without a wizard.');

 if(host){
  const owner=await browser();await owner.navigate(host);
  const code=await hostRealm(owner,hostLook);
  const first=await makeInvite(owner,code),second=await makeInvite(owner,code);
  assert.match(first,/^p[A-Za-z0-9_-]{16}$/);assert.match(second,/^p[A-Za-z0-9_-]{16}$/);
  await owner.navigate(host);await owner.click('#resume');await owner.until(playing);
  assert.equal(await owner.ev(open),false,'host Continue does not ask for a new appearance');
  assert.deepEqual(owner.errors,[]);
  const guest=await browser();await guest.navigate(host+'#join='+first);await recordNetwork(guest);
  await guest.click('#partyJoin button[type="submit"],#partyJoin button.prim');await guest.until(open);
  assert.equal(await guest.ev('characterPackets.length'),0,'guest is not created before confirmation');
  await setLook(guest,freshLook);await guest.click('#characterCreatorEnter');await entered(guest,'fresh guest enters');
  const join=await guest.ev('characterPackets[0]');
  assert.deepEqual(join.req.appearance,freshLook);assert.deepEqual(join.res.world.players[join.res.role].appearance,freshLook);
  assert.deepEqual(guest.errors,[]);
  const staged=await owner.ev(`(async()=>{
   const out=await fetch('/api/local-transfer',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({key:${JSON.stringify(code)},kind:'player'})});
   const file=await out.text();if(!out.ok)throw Error(file);
   const r=await fetch('/api/local-stage',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({file,fingerprint:JSON.parse(file).sender})});
   const prepared=await r.json();if(!prepared.ok)throw Error(prepared.error);
   return prepared.code;
  })()`);
  assert.match(staged,/^[a-f0-9]{32}$/);
  const transfer=await browser();await transfer.navigate(host+'#join='+second);
  await recordNetwork(transfer);
  await transfer.ev('document.querySelector("#partyJoin input[name=home]").value='+JSON.stringify(staged));
  await transfer.click('#partyJoin button[type="submit"],#partyJoin button.prim');
  await entered(transfer,'an imported guest enters');
  const imported=await transfer.ev('characterPackets[0]');
  assert.equal(imported.req.home,staged);assert.equal(Object.hasOwn(imported.req,'appearance'),false);
  assert.equal(await transfer.ev(open),false,'importing a hero skips character creation');
  assert.deepEqual(imported.res.world.players[imported.res.role].appearance,hostLook);
  assert.deepEqual(transfer.errors,[]);
  console.log('PASS: real host create + Continue, fresh invited guest creator, authenticated saved hero transfer skipped wizard and kept look.');
 }
}finally{
 for(const browserContextId of contexts)await send('Target.disposeBrowserContext',{browserContextId}).catch(()=>{});
 ws.close();
}
