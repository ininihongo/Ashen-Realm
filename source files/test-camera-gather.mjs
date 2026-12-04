import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRealm,enableDirector,doorPoint} from './public/realms/sim.mjs';
import {CURRENT_REALM_GEN,drawOceanWater} from './public/realms/world.mjs';
import {placeLooseWater} from './public/realms/voxels.mjs';
import {enableOceanCycle} from './public/realms/hydrology.mjs';

class Events {
 constructor(){this.callbacks=new Map();}
 addEventListener(name,fn){
  const handlers=this.callbacks.get(name)??[];handlers.push(fn);this.callbacks.set(name,handlers);
 }
 fire(name,init={}){
  const ev={target:this,button:0,clientX:400,clientY:300,pointerType:'mouse',cancelled:false,
   preventDefault(){this.cancelled=true;},...init};
  for(const handler of this.callbacks.get(name)??[])handler(ev);
  return ev;
 }
}
class Element extends Events {
 constructor(name,doc){
  super();this.name=name;this.ownerDocument=doc;this.tagName='CANVAS';this.dataset={};this.style={};
  this.width=this.clientWidth=800;this.height=this.clientHeight=600;this.attrs={};this.classList={toggle(){},add(){},remove(){}};
 }
 getContext(which){return which==='2d'?new Proxy({},{
  get(o,k){if(k in o)return o[k];if(k==='createLinearGradient'||k==='createRadialGradient')return ()=>({addColorStop(){}});
   return ()=>{};}
 }):null;}
 getBoundingClientRect(){return {left:0,top:0,right:800,bottom:600,width:800,height:600};}
 focus(){} setPointerCapture(){} contains(){return false;}
 setAttribute(k,v){this.attrs[k]=v;}
 showModal(){this.open=true;}
 close(){this.open=false;this.fire('close');}
}
const win=new Events(),doc=new Events(),byId=new Map(),browserSaves=new Map();
doc.documentElement=new Element('documentElement',doc);doc.documentElement.dataset.edition='local';
doc.getElementById=id=>{
 if(!byId.has(id)){
  const e=new Element(id,doc);e.parentElement=new Element('parent',doc);byId.set(id,e);
 }
 return byId.get(id);
};
doc.querySelectorAll=()=>[];
doc.createElement=name=>new Element(name,doc);
Object.assign(globalThis,{document:doc,window:win,location:{hash:''},addEventListener:win.addEventListener.bind(win),requestAnimationFrame:()=>0,
 ResizeObserver:class{observe(){}},localStorage:{getItem:k=>browserSaves.get(k)??null,setItem:(k,v)=>browserSaves.set(k,v)}});
const filename=new URL('./public/realms/ui.mjs',import.meta.url);
const code=readFileSync(filename,'utf8').replace(/from '(\.\/[^']+)'/g,(_,ref)=>'from '+JSON.stringify(new URL(ref,filename).href));
const controls=await import('data:text/javascript;base64,'+Buffer.from(code+`
export function setFixture(world,kind='solo'){
 s=world;mode=kind;role=2;drawingRelief=false;cam.x=world.players[2].x;cam.y=world.players[2].y;cam.scale=24;cam.f=.66;
 localPose={...me()};inputClock=performance.now()-100;keys=new Set();s.players[2].mouseFacing=true;
 guardKey=false;guardInputs.clear();pan=false;drag=null;selected=null;pointer=null;localAim=null;
}
export const generation=()=>s.settlementGen;
export const selectedCompany=()=>army;
export const perspectiveState=()=>cam.fp&&{...cam.fp};
export const cameraState=()=>({x:cam.x,y:cam.y,pan});
export const aimState=()=>aimHero(me(),false);
export const stepKeys=ms=>sample(inputClock+ms);
export const chooseInteraction=()=>{const {eye,aim}=lookingAround();return interactionTarget(eye,aim);};
export const renderPoint=(x,y,rise)=>mapPoint(x,y,rise);
export const setupClient=send=>{net={send};};
export const renderZoom=(f,preference='relief')=>{
 cam.f=f;viewStyle=preference;const now=inputClock+.5;renderAt=now-18;prev=now;frame(now);return drawingRelief;
};
`).toString('base64'));
const canvas=doc.getElementById('map');
const key=(name,type='keydown')=>win.fire(type,{key:name});
const mouse=(name,button,x,y,other={})=>(name==='mouseup'?win:canvas).fire(name,{button,clientX:x,clientY:y,...other});
const point=(x,y)=>{mouse('pointermove',0,x,y);win.fire('pointermove',{clientX:x,clientY:y});};
function drag(button,x,y){
 mouse('mousedown',button,400,300);point(x,y);mouse('mouseup',button,x,y);
}
const make=()=>{
 const s=createRealm(123,3);enableDirector(s,{combat:true});s.localDialogue=true;
 const p=s.players[2];Object.assign(p,{x:.5,y:.5});
 for(let y=-8;y<=7;y++)for(let x=-8;x<=7;x++)s.nodes[x+','+y]={kind:'clear',ready:0};
 for(const k of ['0,0','-1,0','0,-1','-1,-1'])p.vision[k]=Array(16).fill(65535);
 return {s,p};
};
const left=(x,y,extra={})=>{mouse('mousedown',0,x,y,extra);mouse('mouseup',0,x,y,extra);};
const tick=()=>new Promise(resolve=>setImmediate(resolve));
{
 const {s,p}=make();controls.setFixture(s);
 assert.deepEqual(controls.cameraState(),{x:.5,y:.5,pan:false});
 drag(0,470,300);
 assert.deepEqual(controls.cameraState(),{x:.5,y:.5,pan:false},'primary dragging must not pan or act');
 assert.equal(p.combatCue,undefined);
 mouse('mousedown',1,400,300);win.fire('pointermove',{clientX:880,clientY:350});
 mouse('mouseup',1,880,350);
 const loose=controls.cameraState();
 assert(loose.pan&&loose.x< -12,'middle drag pans freely beyond the canvas');
 canvas.fire('wheel',{deltaY:-1});
 assert(controls.cameraState().pan,'zooming does not cancel free pan');
 // Actual movement reattaches the camera; afterward aim is independent of the key.
 point(500,300);key('a');controls.stepKeys(15);
 assert(p.x<.5);
 assert.deepEqual(controls.cameraState(),{x:p.x,y:p.y,pan:false});
 const a=controls.aimState();assert(a[0]>.99&&Math.abs(a[1])<.02,'backpedal while still facing the mouse');
 key('a','keyup');
}
{
 const {s,p}=make();
 s.nodes['1,0']={kind:'tree',ready:0,amount:2,cap:2};s.nodes['-1,0']={kind:'tree',ready:0,amount:2,cap:2};
 controls.setFixture(s);const wood=p.pack.wood??0;
 // On the test's 800px canvas, the front tree is near x=424. Click far
 // past its projection on empty map: only the direction matters.
 left(690,300);await tick();
 assert.equal(s.nodes['1,0'].kind,'tree');
 assert.equal(s.nodes['1,0'].amount,1,'click takes only one unit');
 assert.equal(s.nodes['-1,0'].kind,'tree','not the equally close tree behind you');
 assert.equal(p.pack.wood,wood+1);
 left(690,300);await tick();assert.equal(s.nodes['1,0'].kind,'stump');
 s.time+=3;left(690,300);await tick();assert.equal(s.nodes['1,0'].kind,'clear');
 // Same control respects readiness and falls back to the weapon.
 s.nodes['1,0']={kind:'clear'};p.combatCue=undefined;
 left(690,300);await tick();assert.equal(p.combatCue.kind,'melee');
 // A right press and release still guards, instead of gathering.
 s.nodes['1,0']={kind:'tree',ready:0};s.time+=.40;
 mouse('mousedown',2,690,300);await tick();assert(p.guardHeld);
 left(690,300);await tick();assert.equal(s.nodes['1,0'].kind,'tree');
 mouse('mouseup',2,690,300);await tick();assert(!p.guardHeld);
}
{
 const {s,p}=make();
 enableOceanCycle(s);drawOceanWater(s,3);placeLooseWater(s,1,0,3,false);
 controls.setFixture(s);const base=p.pack.water??0;
 left(690,300);await tick();assert.equal(p.pack.water,base+1,'water is scooped one unit at a time by facing it');
 s.drops.a={id:'a',x:1.3,y:.5,pack:{wood:2}};s.drops.b={id:'b',x:-.3,y:.5,pack:{stone:2}};
 const before=p.pack.wood??0;
 point(690,300);assert.equal(controls.chooseInteraction(),null);key('e');await tick();
 assert.equal(p.pack.wood??0,before);assert(s.drops.a&&s.drops.b,'E is not used to pick up objects');
 left(419.2,300);await tick();
 assert.equal(p.pack.wood,before+2);assert(!s.drops.a&&s.drops.b,'object click still picks up dropped supplies');
 left(424,324,{shiftKey:true});
 assert(doc.getElementById('dialog').open&&doc.getElementById('body').innerHTML.includes('Dig'));
 doc.getElementById('dialog').close();
}
{
 const {s,p}=make();
 s.nodes['1,0']={kind:'tree',ready:0,amount:3,cap:3};
 s.nodes['1,1']={kind:'bush',ready:0,amount:3,cap:3};
 controls.setFixture(s);const food=p.pack.food??0,wood=p.pack.wood??0;
 point(424,324);key('e');await tick();
 assert.equal(p.pack.food??0,food,'E never harvests a nearby bush');
 left(424,324);await tick();
 assert.equal(p.pack.food,food+1);
 assert.equal(p.pack.wood??0,wood,'click chooses the actual bush over the closer tree within the aim arc');
 left(424,324,{altKey:true});doc.getElementById('interact').onclick();
 assert.match(doc.getElementById('body').innerHTML,/food first, then fiber/);
 assert.doesNotMatch(doc.getElementById('body').innerHTML,/Gather 1 fiber/);
 doc.getElementById('dialog').close();
}
{
 const {s}=make(),p=s.players[2];
 const resident=s.people.n={id:'n',name:'Verdin',x:1.5,y:.5,hp:100,pack:{},settled:true};
 const home=s.buildings.h={id:'h',type:'tent',x:.5,y:2.5,radius:1,hp:100,door:{open:false,hp:100}};
 controls.setFixture(s,'live');
 const sent=[];controls.setupClient(async a=>{sent.push(a);return {ok:true,result:{ok:true}};});
 point(424,300);key('e');await tick();
 assert.equal(sent.at(-1)?.action,'dialogue');
 assert.equal(sent.at(-1)?.id,resident.id);
 const jobReply={dataset:{act:'localReply',id:resident.id,banner:'no',choice:'work'}};
 doc.getElementById('body').fire('click',{target:{closest:()=>jobReply}});await tick();
 assert.equal(sent.at(-1)?.choice,'work');
 assert.equal(sent.filter(a=>a.action==='endSpeak').length,0,'rendering a reply does not end the conversation');
 doc.getElementById('dialog').close();await tick();
 assert.equal(sent.at(-1)?.action,'endSpeak');
 assert.equal(sent.at(-1)?.id,resident.id);
 const door=doorPoint(home);p.x=door.x-.8;p.y=door.y;
 controls.setFixture(s,'live');point(444,300);key('e');await tick();
 assert.equal(sent.at(-1)?.action,'door');
}
{
 const {s}=make();s.nodes['1,0']={kind:'tree',ready:0};
 controls.setFixture(s,'live');let sent;
 controls.setupClient(async a=>{sent=a;return {ok:true,result:{ok:true}};});
 left(690,300);await tick();
 assert.deepEqual(sent,{action:'gather',target:'1,0',aim:[1,0],mode:'cut'},'co-op computes the same target and sends explicit facing to the host');
}
{
 const {s,p}=make();s.nodes['1,0']={kind:'tree',ready:0,amount:2,cap:2};
 controls.setFixture(s);
 assert.equal(controls.renderZoom(.82),true);
 const {x,y}=controls.renderPoint(1.5,.5,1.05);
 const wood=p.pack.wood??0;
 left(x,y);await tick();
 assert.equal(p.pack.wood,wood+1,'click through the relief crown targets the resource root tile');
}
{
 const {s,p}=make();controls.setFixture(s);
 assert.equal(controls.renderZoom(.72),true);
 key('d');const x=p.x,y=p.y;controls.stepKeys(35);
 assert(p.x>x&&p.y<y&&Math.abs((p.x-x)+(p.y-y))<1e-8,'D is screen-right in relief using two world axes');
 assert.equal(controls.renderZoom(.22),false);
 assert.equal(canvas.dataset.renderer,'2d');
 const bx=p.x,by=p.y;controls.stepKeys(35);
 assert(p.x>bx&&Math.abs(p.y-by)<1e-8,'held D moves only east after entering Classic 2D');
 key('d','keyup');key('w');
 const cx=p.x,cy=p.y;controls.stepKeys(35);
 assert(p.y<cy&&Math.abs(p.x-cx)<1e-8,'W uses only north at far zoom');
 key('w','keyup');
 assert.equal(controls.renderZoom(.72),true);assert.equal(canvas.dataset.renderer,'3d');
 assert.equal(controls.renderZoom(.72,'flat'),false,'manual Classic display uses flat axes even at high zoom');
}
{
 const {s}=make();controls.setFixture(s);const original=canvas.getBoundingClientRect;
 canvas.getBoundingClientRect=()=>({left:25,top:20,right:425,bottom:320,width:400,height:300});
 try{
  // A CSS-scaled canvas still uses its logical center (400,300).
  // This pointer is exactly right of the hero in the displayed view.
  point(290,170);
  const aim=controls.aimState();assert(aim[0]>.999&&Math.abs(aim[1])<.001,'canvas scaling cannot introduce a diagonal aim');
 }finally{canvas.getBoundingClientRect=original;}
}
{
 const saveKey='ember-realms-v1';
 doc.getElementById('solo').onclick();
 assert.equal(JSON.parse(browserSaves.get(saveKey)).settlementGen,CURRENT_REALM_GEN,'actual solo start uses the current generator');
 browserSaves.set(saveKey,JSON.stringify(createRealm(123,3)));
 doc.getElementById('resume').onclick();
 assert.equal(controls.generation(),3,'resume keeps the original map generator');
}
console.log('PASS: middle-only free pan, snap on real backpedaling with independent mouse aim, single-unit exact Classic and Relief clicks, directional fallback and guard, E only talks and opens doors, explicit dialog release and clicked pickups, co-op preserves explicit aim, and held movement uses the displayed projection in 3D, distant 2D, and manually selected Classic.');

{
 const {s,p}=make();controls.setFixture(s);
 const press=(code,key=code,ctrlKey=false)=>win.fire('keydown',{code,key,ctrlKey});
 const release=(code,key=code,ctrlKey=false)=>win.fire('keyup',{code,key,ctrlKey});
 const tapPad=n=>{press('Numpad'+n,String(n),true);release('Numpad'+n,String(n),true);};
 let locks=0;
 canvas.requestPointerLock=()=>{locks++;doc.pointerLockElement=canvas;doc.fire('pointerlockchange');};
 doc.exitPointerLock=()=>{doc.pointerLockElement=null;doc.fire('pointerlockchange');};
 controls.renderZoom(.72);
 press('KeyV','v');assert(!controls.perspectiveState());
 press('ControlLeft','Control',true);for(const n of [1,2,4,5,7,8])tapPad(n);release('ControlLeft','Control');
 press('KeyV','v');assert(!controls.perspectiveState(),'left Ctrl does not unlock');
 press('ControlRight','Control',true);for(const n of [1,2,4,7,8])tapPad(n);release('ControlRight','Control');
 press('KeyV','v');assert(!controls.perspectiveState(),'incorrect sequence does not unlock');
 press('ControlRight','Control',true);for(const n of [1,2,4,5,7])tapPad(n);
 press('Numpad8','8',true);assert.equal(browserSaves.get('ember-realms-v1-perspective-unlocked'),undefined);
 release('Numpad8','8',true);release('ControlRight','Control');
 assert.equal(browserSaves.get('ember-realms-v1-perspective-unlocked'),'true');
 controls.renderZoom(.72,'flat');press('KeyV','v');assert(!controls.perspectiveState(),'Classic forbids switching');
 controls.renderZoom(.72);press('KeyV','v');
 assert(controls.perspectiveState());assert.equal(doc.pointerLockElement,canvas);
 assert.equal(locks,1);controls.renderZoom(.22);
 assert.equal(canvas.dataset.renderer,'first-person','low saved overhead zoom does not force a 2D fallback');
 const start=controls.perspectiveState();
 doc.fire('mousemove',{movementX:(Math.PI/2)/.00245,movementY:-35});
 const facing=controls.aimState();
 assert(Math.abs(facing[0])<.001&&facing[1]>.999);
 assert(controls.perspectiveState().pitch>start.pitch);
 const before={x:p.x,y:p.y};key('w');controls.stepKeys(21);key('w','keyup');
 assert(p.y>before.y&&Math.abs(p.x-before.x)<1e-6,'W travels forward relative to yaw');
 const side={x:p.x,y:p.y};key('d');controls.stepKeys(21);key('d','keyup');
 assert(p.x<side.x&&Math.abs(p.y-side.y)<1e-6,'D strafes without turning the hero');
 assert.deepEqual(controls.aimState(),facing);
 press('Escape','Escape');
 assert.equal(doc.pointerLockElement,null);assert(controls.perspectiveState(),'Escape releases only the mouse');
 const state=controls.perspectiveState();
 doc.fire('mousemove',{movementX:200,movementY:80});assert.deepEqual(controls.perspectiveState(),state);
 left(419,312);assert.equal(doc.pointerLockElement,canvas);assert.equal(locks,2);
 assert(!p.combatCue,'the click that locks the mouse does not also attack');
 press('KeyV','v');assert(!controls.perspectiveState());assert.equal(doc.pointerLockElement,null);
 press('KeyV','v');assert(controls.perspectiveState());
 controls.renderZoom(.72,'flat');assert(!controls.perspectiveState());assert.equal(doc.pointerLockElement,null);
}
console.log('PASS: hidden right-Ctrl keypad release sequence, mouse lock and freelook, facing-relative WASD, Escape unlock without exiting, V switching and Classic exclusion through actual UI listeners.');

{
 const {s,p}=make();controls.setFixture(s);p.learnedSpells=['lance'];
 key('1');assert.equal(controls.selectedCompany(),'melee');
 key('c');assert.match(doc.getElementById('body').innerHTML,/Aether Lance/);
 assert.equal(controls.selectedCompany(),'melee','plain C never orders a charge');
 doc.getElementById('dialog').close();
 win.fire('keydown',{key:'C',shiftKey:true});
 await tick();
 assert.equal(controls.selectedCompany(),null,'Shift+C routes to the existing command');
}
