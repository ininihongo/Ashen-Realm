import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const load=name=>import(pathToFileURL(resolve(process.argv[2],name+'.mjs')));
const {REALM_HOVER_DELAY,hoverCardPosition,createRealmHover}=await load('hover-card');
const {realmWorldCard,realmControlCard}=await load('field-guide');
const {describeRealmBuilding}=await load('field-buildings');
const {describeRealmItem,describeRealmAbility}=await load('field-items');
const {createRealm,enableDirector}=await load('sim');
const {resourceNodeAt}=await load('world');
const {BUILD,STATS,COMMODITIES,REALM_SPELLS}=await load('rules');
const {GEAR_PARTS,GEAR_RUNES}=await load('gear');
const s=createRealm(90273,6);enableDirector(s,{combat:true});const p=s.players[2];
const opts={...s.options};s.options={...opts,constructionCost:2,workSpeed:1.5};
for(const k of Object.keys(BUILD)){
 const c=describeRealmBuilding(s,k);
 assert(c.title&&c.description&&c.stats.some(([k])=>k==='Materials'));
 assert(c.stats.some(([k])=>k.includes('time')));
}
for(const k of COMMODITIES)assert(describeRealmItem(s,k,p).description);
for(const k in GEAR_RUNES)assert(describeRealmItem(s,'rune:'+k,p).stats.some(([k])=>k==='Fits'));
for(const k in GEAR_PARTS)assert(describeRealmItem(s,'part:'+k,p).stats.some(([k])=>k==='Forge materials'));
for(const k in STATS)assert(describeRealmAbility(s,k,p).stats.some(([k])=>k==='Unlocks at'));
for(const k in REALM_SPELLS)assert(describeRealmAbility(s,k,p).stats.some(([k])=>k==='Mana'));
const el=(dataset,o={})=>({dataset,id:'',getAttribute:()=>null,querySelector:()=>null,classList:{contains:()=>false},textContent:'entry',...o});
assert.match(realmControlCard(s,p,el({section:'inventory',id:'rune:ember'})).description,/socket/i);
assert(realmControlCard(s,p,el({section:'build',id:'tavern'})).stats.some(r=>r[0]==='Materials'));
assert(realmControlCard(s,p,el({statTip:'agility'})).stats.some(r=>r[0]==='Current rank'));
assert(realmControlCard(s,p,el({act:'road',kind:'stone'})).stats.some(r=>r[1]==='1 stone'));
const node=realmWorldCard(s,p,{sel:'node',x:1.5,y:.5,kind:'grass',id:'1,0'},{x:1.5,y:.5},{resourceNodeAt});
assert.equal(node.title,'Grass');assert.match(node.description,/fiber/);
const job=(s.construction??={}).job={id:'job',type:'store',x:1,y:1,labor:28,work:7,required:{wood:4},materials:{wood:1},state:'Building'};
const active=realmWorldCard(s,p,{sel:'project',id:job.id},job,{resourceNodeAt});
assert(active.stats.some(r=>r[1]==='25%'));assert(active.stats.some(r=>r[0]==='Still needed on site'&&r[1]==='3 Wood'));
assert.deepEqual(hoverCardPosition({x:285,y:195},{width:118,height:94},{left:0,top:0,right:300,bottom:200}),{left:153,top:87});
assert.deepEqual(hoverCardPosition({x:0,y:0},{width:500,height:300},{left:0,top:0,right:300,bottom:200}),{left:8,top:8});
// Drive the actual controller with a deterministic clock and delegated DOM events.
let time=0,serial=0,atPoint=null;
const events={},timers=new Map(),future=(fn,ms)=>{timers.set(++serial,{fn,due:time+ms});return serial;};
function advance(ms){
 const end=time+ms;
 while(true){
  const step=[...timers].sort((a,b)=>a[1].due-b[1].due).find(q=>q[1].due<=end);
  if(!step)break;
  time=step[1].due;timers.delete(step[0]);step[1].fn();
 }
 time=end;
}
function element(name){
 const attrs=new Map(),node={style:{},dataset:{},textContent:name,isConnected:true,childNodes:[],getAttribute:k=>attrs.get(k),
  setAttribute:(k,v)=>attrs.set(k,v),removeAttribute:k=>attrs.delete(k),closest:k=>k==='[hidden]'?null:node,
  append(...kids){for(const c of kids){this.childNodes.push(c);c.parentNode=this;}},replaceChildren(...kids){this.childNodes=[];this.append(...kids);},
  getBoundingClientRect:()=>({width:166,height:111,left:10,bottom:20}),addEventListener(){}};
 return node;
}
const body=element('body'),clock={setTimeout:future,clearTimeout:i=>timers.delete(i),innerWidth:400,innerHeight:200,addEventListener(){}},
 doc={defaultView:clock,createElement:element,body,elementFromPoint:()=>atPoint,addEventListener:(name,fn)=>events[name]=fn};
const canvas=element('canvas'),one=element('wood'),two=element('ore');one.id='wood';two.id='ore';canvas.ownerDocument=doc;
let mapKey='tree',calls=0;
createRealmHover({canvas,control:e=>({title:e.id,description:'<svg>',stats:[['Stack','2']]}),map:()=>{calls++;return {title:mapKey,key:mapKey};}});
const tooltip=body.childNodes[0],move=(to,x=33,y=56,pointerType='mouse')=>{atPoint=to;events.pointermove({target:to,clientX:x,clientY:y,pointerType,buttons:0});};
move(one);
advance(REALM_HOVER_DELAY-1);assert(tooltip.hidden);advance(1);assert(!tooltip.hidden);
assert.equal(tooltip.childNodes[0].textContent,'wood');assert.equal(tooltip.childNodes[1].textContent,'<svg>');
move(two);assert(tooltip.hidden);advance(REALM_HOVER_DELAY);assert.equal(tooltip.childNodes[0].textContent,'ore');
events.wheel({});assert(tooltip.hidden);
move(canvas);advance(100);move(canvas,100);assert.equal(calls,0);
advance(REALM_HOVER_DELAY);assert.equal(calls,1);assert(!tooltip.hidden);
mapKey='rock';advance(680);assert(tooltip.hidden);advance(REALM_HOVER_DELAY);assert.equal(tooltip.childNodes[0].textContent,'rock');
events.pointerdown({});move(one,1,1,'touch');advance(REALM_HOVER_DELAY);assert(tooltip.hidden);
events.keydown({key:'Tab'});doc.activeElement=two;events.focusin({target:two});advance(REALM_HOVER_DELAY);assert(!tooltip.hidden);
events.keydown({key:'Escape'});assert(tooltip.hidden);
console.log('PASS: delayed and safe tooltips, dynamic targets, keyboard and viewport bounds, actual inventory/build/quest-world rule cards.');
