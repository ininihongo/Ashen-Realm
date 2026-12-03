import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRealm,enableDirector,inspectStructurePlacement,inspectRoadTile,inspectRoadPlacement,applyRealm} from './public/realms/sim.mjs';
import {groundHeight,setRealmOptions} from './public/realms/world.mjs';

const paint=[];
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
   if(k==='fillText')return (text,x,y)=>paint.push(['height',text,x,y]);
   if(k==='fill')return ()=>paint.push(['fill',o.fillStyle]);
   return ()=>{};}
 }):null;}
 getBoundingClientRect(){return {left:0,top:0,right:800,bottom:600,width:800,height:600};}
 focus(){} setPointerCapture(){} contains(){return false;}
 setAttribute(k,v){this.attrs[k]=v;}
 showModal(){this.open=true;}
 close(){this.open=false;this.fire('close');}
}
const win=new Events(),doc=new Events(),byId=new Map();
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
 ResizeObserver:class{observe(){}},localStorage:{getItem(){return null;},setItem(){}}});
const filename=new URL('./public/realms/ui.mjs',import.meta.url);
const code=readFileSync(filename,'utf8').replace(/from '(\.\/[^']+)'/g,(_,ref)=>'from '+JSON.stringify(new URL(ref,filename).href));
const controls=await import('data:text/javascript;base64,'+Buffer.from(code+`
export function setFixture(world,kind='solo'){
 s=world;mode=kind;role=2;drawingRelief=false;cam.x=world.players[2].x;cam.y=world.players[2].y;cam.scale=24;cam.f=.66;
 localPose={...me()};inputClock=performance.now()-100;keys=new Set();s.players[2].mouseFacing=true;
 guardKey=false;guardInputs.clear();pan=false;drag=null;selected=null;pointer=null;localAim=null;placing=null;placementPreview=null;
}
export const setupClient=send=>{net={send};};
export function beginPlan(p){placing=p;cursor=null;placementPreview=null;}
export const activePlan=()=>placing;
export function viewResident(n,page=''){
 dialogContext={page};return localResident(n,[],me());
}
export const viewForgeStock=b=>civicForgeStock(b);
export const reportFor=()=>nearbyResidentReport();
export const asRole=n=>{role=n;};
export const drawPreview=relief=>{drawingRelief=relief;if(relief)cam.h3=reliefCenter(s,cam,me());drawPlacement(placing,cursor);};
`).toString('base64'));

const canvas=doc.getElementById('map'),kbd=key=>win.fire('keydown',{key});
const mouse=(name,button,x,y)=>(name==='mouseup'?win:canvas).fire(name,{button,clientX:x,clientY:y});
const mapClick=(x,y)=>{mouse('mousedown',0,400+x*24,300+y*24);mouse('mouseup',0,400+x*24,300+y*24);};
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function fixture(){
 const s=createRealm(123,3);enableDirector(s,{combat:true});s.localDialogue=true;
 const p=s.players[2];Object.assign(p,{x:.5,y:.5,pack:{wood:30,stone:30,fiber:30}});
 assert(setRealmOptions(s,{foundationTilt:.4}).ok);
 for(let y=-8;y<=7;y++)for(let x=-8;x<=7;x++)s.nodes[x+','+y]={kind:'clear',ready:0};
 for(const k of ['0,0','-1,0','0,-1','-1,-1'])p.vision[k]=Array(16).fill(65535);
 return {s,p};
}
{
 const {s,p}=fixture();s.tileEarth={'1,0':16};
 assert(inspectStructurePlacement(s,p,'flag',.5,.5).reason.includes('foundation'));
 assert(inspectStructurePlacement(s,p,'flag',3.5,2.5).ok);
 controls.setFixture(s);controls.beginPlan({type:'flag'});
 for(const mode of [false,true]){
  paint.length=0;controls.drawPreview(mode);
  assert(paint.some(c=>c[0]==='height'&&c[1]===groundHeight(s,.5,.5).toFixed(2)),'both views show actual unscaled tile height');
  assert(paint.some(c=>c[1]==='#54ce7024'),'green legal sites');
  assert(paint.some(c=>c[1]==='#e8535625'),'red invalid sites');
 }
 controls.drawPreview(false);
 mapClick(0,0);await tick();
 assert.equal(Object.keys(s.construction??{}).length,0);
 assert(controls.activePlan(),'rejected click preserves the placement plan');
 mapClick(3,2);await tick();
 assert.equal(Object.values(s.construction)[0].type,'flag');
 assert.equal(controls.activePlan(),null);
}
{
 const {s,p}=fixture(),flag=s.buildings.banner={x:.5,y:.5,id:'banner',type:'flag',owner:2,flag:'banner',hp:100,radius:1,stock:{}};
 s.buildings.hut={x:3.5,y:3.5,id:'hut',type:'tent',flag:'banner',hp:100,radius:1,stock:{}};
 const order={action:'road',flag:flag.id,kind:'dirt',tier:'town',sx:1.5,sy:3.5,x:6.5,y:3.5};
 const blocked=inspectRoadPlacement(s,p,order);
 assert(!blocked.ok&&blocked.cells.some(c=>!c.ok&&c.x===3));
 assert.equal(inspectRoadTile(s,p,order,3,3).ok,false);
 assert.equal(applyRealm(s,2,order).message,blocked.reason);
 const open={...order,sy:6.5,y:6.5};
 assert(inspectRoadPlacement(s,p,open).ok&&applyRealm(s,2,open).ok);
 controls.setFixture(s);
 controls.beginPlan({type:'road',id:'banner',kind:'dirt',tier:'town',start:{x:1.5,y:3.5}});
 mouse('pointermove',0,400+6*24,300+3*24);
 controls.drawPreview(false);
 assert(paint.some(c=>c[1]==='#ed4b4f50'),'blocked intermediate route tile is red');
}
{
 const {s,p}=fixture();
 s.buildings.banner={x:.5,y:.5,id:'banner',type:'flag',owner:2,flag:'banner',hp:100,radius:1,stock:{}};
 for(const k of ['0,0','-1,0','0,-1','-1,-1'])s.claims[k]='banner';
 controls.setFixture(s,'live');
 let sent=[];
 controls.setupClient(async a=>{sent.push(a);return {ok:true,result:{ok:true}};});
 controls.beginPlan({type:'marketZone',id:'banner',points:[]});
 mapClick(2,2);mapClick(6,2);mapClick(6,6);mapClick(2,6);
 mouse('mousedown',2,400+2*24,300+6*24);mouse('mouseup',2,400+2*24,300+6*24);
 assert.equal(controls.activePlan().points.length,3);
 assert(!sent.length&&!p.guardHeld,'right click in zoning does not guard');
 mapClick(2,6);kbd('Escape');assert.equal(controls.activePlan(),null);assert.equal(sent.length,0);
 controls.beginPlan({type:'marketZone',id:'banner',points:[]});
 mapClick(2,2);kbd('e');await tick();assert.equal(sent.length,0,'incomplete drafts do not send');
 mapClick(6,2);mapClick(6,6);mapClick(2,6);kbd('e');await tick();
 assert.equal(sent.length,1);assert.equal(sent[0].action,'marketZone');
 assert.deepEqual(sent[0].points,[{x:2.5,y:2.5},{x:6.5,y:2.5},{x:6.5,y:6.5},{x:2.5,y:6.5}]);
 assert.equal(controls.activePlan(),null);
}
{
 const {s,p}=fixture();
 s.buildings.banner={x:.5,y:.5,id:'banner',type:'flag',owner:2,flag:'banner',hp:100,radius:1,stock:{},marketZone:{points:[]}};
 const n=s.people.advisor={id:'advisor',flag:'banner',x:1,y:1,hp:100,advisor:true,counsel:{day:1,text:'Build a bank.'},
  royalFavor:{offered:true,role:2,expiry:s.time+90,why:'My roof is leaking.',qty:2,item:'wood'},
  civicStall:{phase:'open',stock:{wood:8}}};
 s.director.reports=[{id:'r1',kind:'counsel',privateTo:2,t:s.time,person:n.id}];
 controls.setFixture(s);
 assert.match(controls.viewResident(n,'jobs'),/data-job="advisor"/,'advisor is assignable without building a workplace');
 assert.match(controls.viewResident(n,'jobs'),/data-act="civicMerchant"/);
 const panel=controls.viewResident(n);
 assert.match(panel,/Build a bank/);assert.match(panel,/data-choice="royalCounsel"/);
 assert.match(panel,/data-choice="royalFavorHelp"/);assert.match(panel,/data-act="civicStallBuy"/);
 const forge=controls.viewForgeStock({id:'smith',stock:{},civicGear:{gear1:{id:'gear1',kind:'quarterstaff',rarity:2,durability:34,maxDurability:55}}});
 assert.match(forge,/34 \/ 55 durability/);assert.match(forge,/data-gear="gear1"/);
 assert.equal(controls.reportFor().id,'r1');
 s.players[3]={...p,role:3};controls.asRole(3);
 assert.equal(controls.reportFor(),undefined,'petitions and counsel never interrupt another player');
 assert.doesNotMatch(controls.viewResident(n),/Build a bank|royalFavorHelp/);
}
console.log('PASS: same-predicate construction and road colours, heights in Classic and Relief, local place/reject, market stake/undo/cancel/submit, and audience-gated advisor/petition and shop controls.');
