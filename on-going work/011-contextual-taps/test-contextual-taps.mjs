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
const {createRealm,enableDirector,doorPoint}=await import(sim.href);
const {reliefProject,reliefCenter,reliefHeight}=await import(new URL('terrain3d.mjs',sim).href);
const {realmVisualHeight}=await import(new URL('render3d.mjs',sim).href);
const s=createRealm(123,3),director=enableDirector(s,{combat:true});const p=s.players[2];
Object.assign(p,{x:.5,y:.5});if(s.players[1])Object.assign(s.players[1],{x:20,y:20});
director.lastSurvey=1e8;director.nextEvolution=1e8;director.nextEvent=1e8;
for(let y=-8;y<=7;y++)for(let x=-8;x<=7;x++)s.nodes[x+','+y]={kind:'clear',ready:0};
for(const k of ['0,0','-1,0','0,-1','-1,-1'])p.vision[k]=Array(16).fill(65535);
s.nodes['1,0']={kind:'tree',ready:0,amount:2,cap:2};
s.foes.test={id:'test',creature:'Goblin',x:-.8,y:.5,x0:-.8,y0:.5,hp:100,tier:1,event:'test-only',stamina:100};
s.people.resident={id:'resident',name:'Mira',x:.5,y:-1.05,hp:100,event:'test-only',stats:{},pack:{},town:null,inside:null};
const hut=s.buildings.hut={id:'hut',type:'tent',x:.5,y:2.13,radius:.69,facing:3,angle:-Math.PI/2,hp:100,door:{hp:45,open:false,locked:false}};
const door=doorPoint(hut);
const saveKey='nan-browser-preview:ember-realms-v1';
const state=()=>ev(`(dispatchEvent(new Event('pagehide')),JSON.parse(localStorage.getItem('${saveKey}')))`);
const finger=(type,x,y)=>call('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'||type==='touchCancel'?[]:[{x:Math.round(x),y:Math.round(y),id:1}]});
const tap=async({x,y})=>{await finger('touchStart',x,y);await finger('touchEnd');};
try{
 await call('Network.enable');await call('Page.enable');
 await call('Emulation.setDeviceMetricsOverride',{width:460,height:850,deviceScaleFactor:1,mobile:true,screenWidth:460,screenHeight:850});
 await call('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
 await call('Page.navigate',{url:site});
 await until('!!document.getElementById("resume")?.onclick && !!navigator.serviceWorker?.controller');
 for(const renderer of ['flat','relief']){
  const {identifier}=await call('Page.addScriptToEvaluateOnNewDocument',{source:`localStorage.setItem('${saveKey}',${JSON.stringify(JSON.stringify(s))});localStorage.setItem('${saveKey}-view-style','"${renderer}"');`});
  await call('Page.reload');
  await until('!!document.getElementById("resume")?.onclick && !document.getElementById("resume").hidden');
  await call('Page.removeScriptToEvaluateOnNewDocument',{identifier});
  await ev('document.getElementById("resume").click()');
  await until('document.querySelector(".touch-controls:not([hidden])")');
  await waitMs(240);
  await ev('for(let i=0;i<4;i++)document.getElementById("zoomIn").click()');await waitMs(520);
  const rect=await ev('document.getElementById("map").getBoundingClientRect().toJSON()');
  const from=Math.min(1.05,rect.width/800),to=Math.max(36,Math.min(rect.width/5.3,rect.height/3.5)),scale=from*Math.pow(to/from,.64+.046*4);
  const cam={w:rect.width,h:rect.height,x:p.x,y:p.y,scale};cam.h3=reliefCenter(s,cam,p);
  assert.equal(await ev('document.getElementById("map").dataset.renderer'),renderer==='relief'?'3d':'2d');
  const project=(o,rise=0)=>{
   const v=renderer==='flat'?{x:rect.width/2+(o.x-p.x)*scale,y:rect.height/2+(o.y-p.y)*scale}:
    reliefProject(cam,o.x,o.y,realmVisualHeight(s,o,rise));
   return {x:rect.x+v.x,y:rect.y+v.y};
  };
  const openMenu=async()=>{
   const m=await ev('document.querySelector(".touch-menu-button").getBoundingClientRect().toJSON()');
   await tap({x:m.x+m.width/2,y:m.y+m.height/2});await until('!document.getElementById("touch-menu").hidden');
  };
  const tapMenu=async key=>{
   const m=await ev(`document.querySelector('[data-touch-action="${key}"]').getBoundingClientRect().toJSON()`);
   await tap({x:m.x+m.width/2,y:m.y+m.height/2});
  };
  const empty={x:-2.5,y:-2.5};
  await tap(project(empty));await until('document.getElementById("focus").textContent.startsWith("Terrain")');
  assert.equal((await state()).players[2].combatCue,undefined,'empty ground never attacks');
  assert.equal(await ev('document.getElementById("dialog").open'),false,'ground is only selected');
  await openMenu();await tapMenu('useSelected');
  await until('document.getElementById("dialog").open && document.getElementById("title").textContent==="Terrain and water"');
  await ev('document.getElementById("close").click()');
  await tap(project(s.foes.test,.56));await waitMs(600);
  let after=await state();
  assert(after.players[2].combatCue&&after.players[2].aimX<-.75,'tapped enemy aimed the attack at that enemy');
  assert(after.foes.test.hp<100,'the selected foe took the hit');
  assert.equal(after.players[2].pack.wood,p.pack.wood,'enemy tap did not gather a nearby resource');
  await tap(project(s.people.resident,.56));
  await until('document.getElementById("dialog").open && document.getElementById("title").textContent==="Mira"');
  await ev('document.getElementById("close").click()');
  await tap(project(door,.35));await waitMs(140);
  assert.equal((await state()).buildings.hut.door.open,true,'tap opens the door');
  await tap(project(door,.35));await waitMs(140);
  assert.equal((await state()).buildings.hut.door.open,false,'second tap closes the door');
  const tree={x:1.5,y:.5};
  await tap(project(tree,.83));await waitMs(220);
  assert.equal((await state()).players[2].pack.wood,p.pack.wood+1,'touch still gathers the resource under the finger');
  const center=project({x:-.4,y:2.1});
  await finger('touchStart',center.x,center.y);await finger('touchMove',center.x-70,center.y);
  await until('!document.querySelector(".touch-pad").hidden');await waitMs(450);await finger('touchEnd');
  after=await state();assert(Math.hypot(after.players[2].x-p.x,after.players[2].y-p.y)>.15,'joystick still moves the hero');
  await waitMs(230);assert(Math.abs((await state()).players[2].x-after.players[2].x)<.05,'releasing stops movement');
  console.log('PASS contextual taps '+renderer+': ground select + use, exact enemy hit, talk, door toggle, exact resource gather, and joystick');
 }
}finally{ws.close();}
