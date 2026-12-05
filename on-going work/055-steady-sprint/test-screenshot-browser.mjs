import assert from 'node:assert/strict';
import {readdirSync,readFileSync,writeFileSync} from 'node:fs';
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
 await send('Page.enable');await send('Runtime.enable');
 const mobile=process.env.MOBILE==='1';
 await send('Emulation.setDeviceMetricsOverride',{mobile,width:mobile?412:1060,height:mobile?780:720,deviceScaleFactor:1});
 if(mobile)await send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
 await send('Page.setDownloadBehavior',{behavior:'allow',downloadPath:process.env.DOWNLOAD_DIR});
 await send('Page.navigate',{url:game});await until('document.readyState==="complete"&&!!document.getElementById("solo")?.onclick');
 const hosted=await ev('document.documentElement.dataset.edition==="self-hosted"');
 if(hosted){await click('#live');await until('document.querySelector("#dialog").open');await click('#close');}
 else await click('#solo');
 await until('document.body.dataset.playing==="true"&&!document.querySelector("#dialog").open');
 if(mobile){
  await click('#openMenu');await click('#options');
  await until('!!document.querySelector("[data-act=displayOptions]")');
  await click('[data-act=displayOptions]');await until('!!document.querySelector("#displayForm [name=worldView]")');
  await ev(`(()=>{const f=document.querySelector('#displayForm');f.elements.worldView.value='flat';f.requestSubmit();return true;})()`);
  await click('#close');
 }
 for(let i=0;i<10;i++)await click('#zoomIn');
 await until(`document.querySelector('#map').dataset.renderer==='${mobile?'2d':'3d'}'`);
 await ev(`(()=>{
  window.shotProbe={draws:0,labels:0,shouldReset:false,saved:[]};
  const p=CanvasRenderingContext2D.prototype,draw=p.fillText;
  p.fillText=function(text,...args){
   if(this.canvas.id==='map'){
    if(!shotProbe.shouldReset){shotProbe.shouldReset=true;queueMicrotask(()=>{shotProbe.labels=0;shotProbe.shouldReset=false;});}
    if(text==='YOU')shotProbe.labels++;
    shotProbe.draws++;
   }
   return draw.call(this,text,...args);
  };
  const toBlob=HTMLCanvasElement.prototype.toBlob;
  HTMLCanvasElement.prototype.toBlob=function(cb,...args){
   if(this.id==='map')shotProbe.saved.push({labels:shotProbe.labels,width:this.width,height:this.height});
   return toBlob.call(this,cb,...args);
  };
  return true;
 })()`);
 await until('shotProbe.draws>0');
 assert.equal(await ev('shotProbe.saved.length'),0);
 assert.equal(await ev('document.querySelector("#downloadScreenshot").hidden'),true);
 if(mobile)await tap('#captureScreenshot');else await click('#captureScreenshot');
 await until('!document.querySelector("#downloadScreenshot").hidden&&!document.querySelector("#captureScreenshot").disabled');
 const shot=await ev('shotProbe.saved[0]');
 assert.equal(shot.labels,0,'canvas omits YOU label in captured frame');
 assert.equal(await ev('shotProbe.saved.length'),1,'exactly one frame captured per tap');
 if(hosted)await until('document.querySelector("#notice").textContent.startsWith("Saved to Screenshots:")');
 else await until('document.querySelector("#notice").textContent.startsWith("Screenshot ready.")');
 if(mobile)await tap('#downloadScreenshot');else await click('#downloadScreenshot');
 let name;
 for(let i=0;i<60&&!name;i++){name=readdirSync(process.env.DOWNLOAD_DIR).find(k=>k.endsWith('.png'));if(!name)await pause(100);}
 assert(name,'real browser PNG download finished');
 const png=readFileSync(process.env.DOWNLOAD_DIR+'/'+name);
 assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
 assert.equal(png.readUInt32BE(16),shot.width);assert.equal(png.readUInt32BE(20),shot.height);
 const colors=await ev(`(async()=>{const bytes=Uint8Array.from(atob(${JSON.stringify(png.toString('base64'))}),c=>c.charCodeAt(0)),b=await createImageBitmap(new Blob([bytes],{type:'image/png'})),c=new OffscreenCanvas(12,12),x=c.getContext('2d');x.drawImage(b,0,0,12,12);const data=x.getImageData(0,0,12,12).data;return new Set(Array.from({length:144},(_,i)=>Array.from(data.slice(i*4,i*4+3)).join())).size;})()`);
 assert(colors>10,'world capture has real terrain rather than a blank frame');
 assert.deepEqual(errors,[]);
 console.log('PASS: '+(hosted?'real 3D hosted browser saved and downloaded':'emulated mobile standalone 2D browser downloaded')+' a single game-only HUDless '+shot.width+'×'+shot.height+' PNG.');
}finally{ws.close();}
