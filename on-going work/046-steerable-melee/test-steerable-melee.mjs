import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const get=p=>import(pathToFileURL(resolve(process.argv[2],p+'.mjs')));
const {createRealm,enableDirector,applyRealm,advanceRealm,advanceRealmCombatMotion,setRealmFacing}=await get('sim');
const {addActorModel,meleeVisualHeading}=await get('assets3d');
const {drawRealm}=await get('render');
const {createCombatPresentation}=await get('motion');
const close=(a,b)=>assert(Math.abs(a-b)<1e-8,`${a} != ${b}`);
const NE=[Math.SQRT1_2,-Math.SQRT1_2],SW=NE.map(x=>-x);
function arena(){
 const s=createRealm(1234,2);enableDirector(s,{combat:true});const p=s.players[2];
 Object.assign(p,{x:0,y:0});
 for(let x=-8;x<9;x++)for(let y=-8;y<9;y++)s.nodes[x+','+y]={kind:'clear'};
 return {s,p};
}
function target(s,id,x,y){
 const b={id,x,y,x0:x,y0:y,creature:'Sparring target',hp:150,maxHp:150,tier:1,dead:false,stats:{},mana:100,stamina:100,buffs:{},pack:{},quality:{},nextHit:0,event:'test-freeze',aimX:-1,aimY:0};
 s.foes[id]=b;return b;
}
const strike={action:'attack'};
{
 const {s,p}=arena(),old=target(s,'front',.8,-.8),turned=target(s,'turned',-.8,.8);
 assert(setRealmFacing(p,NE));assert(applyRealm(s,2,strike).ok);
 const cue=p.combatCue,lock=p.nextHit;
 assert(advanceRealmCombatMotion(s,.08,[2],2,[[1,0,80]],80)>79);
 assert(p.x>0,'footwork remains available during wind-up');
 assert(setRealmFacing(p,SW));
 advanceRealm(s,cue.hitAt-s.time-.004,[]);
 assert.equal(old.hp,150);assert.equal(turned.hp,150);
 const save=structuredClone(s);
 advanceRealm(save,.006,[]);
 assert(save.foes.turned.hp<150);
 assert.equal(save.foes.front.hp,150);
 close(save.fx.find(v=>v.k==='melee').t,cue.hitAt);
 assert(setRealmFacing(save.players[2],NE));
 const hp=save.foes.turned.hp;advanceRealm(save,.10,[]);
 assert.equal(save.foes.turned.hp,hp);assert.equal(save.foes.front.hp,150);
 close(save.players[2].nextHit,lock);
}
{
 const {s,p}=arena();p.weapon='bow';p.pack.arrows=5;
 setRealmFacing(p,NE);assert(applyRealm(s,2,strike).ok);
 setRealmFacing(p,SW);advanceRealm(s,.34,[]);
 assert.equal(s.shots.length,1);
 close(s.shots[0].vx,NE[0]);close(s.shots[0].vy,NE[1]);
}
{
 const {s,p}=arena();setRealmFacing(p,NE);assert(applyRealm(s,2,strike).ok);
 const cue=p.combatCue,clock=cue.hitAt;
 setRealmFacing(p,SW);
 close(meleeVisualHeading(p,cue),Math.PI*.75);
 close(meleeVisualHeading({...p,role:null},cue),-Math.PI*.25);
 const renamed={...cue,x:SW[0],y:SW[1]};
 const mesh=o=>{const calls=[],m=new Proxy({}, {get(_o,k){return(...a)=>calls.push([k,...a]);}});addActorModel(m,o,0,clock,clock);return calls;};
 p.weapon='sword';
 assert.deepEqual(mesh(p),mesh({...p,combatCue:renamed}),'3D player geometry follows the body rather than cue heading');
 assert.notDeepEqual(mesh({...p,role:null}),mesh({...p,role:null,combatCue:renamed}),'NPC telegraph keeps committed direction');
 function canvasAngle(aim,presentation){
  const angles=[],ctx=new Proxy({},{
   get(o,k){return k in o?o[k]:(...a)=>{
    if(k==='arc'&&o.strokeStyle==='#fff1c5b0')angles.push(a[3]);
    if(String(k).includes('Gradient'))return {addColorStop(){}};
   };},set(o,k,v){o[k]=v;return true;}
  });
  const layer=new Proxy({},{get(_o,k){return k==='createLinearGradient'?()=>({addColorStop(){}}):()=>{};}});
  const canvas={width:570,height:350,ownerDocument:{createElement:()=>({getContext:()=>layer})}};
  const units=new Map([[p.id,{aimX:aim[0],aimY:aim[1],presentation}]]);
  drawRealm(canvas,ctx,s,p,{x:0,y:0,w:570,h:350,scale:24},null,units,1,clock);
  assert.equal(angles.length,1);return angles[0];
 }
 const lead=createCombatPresentation(),nonce=lead.begin(cue,1000);lead.settle(nonce,true,cue);
 const predicted=lead.frame(1550,cue,clock);
 close(canvasAngle(SW,predicted)-canvasAngle(NE,predicted),Math.PI);
}
console.log('PASS: in-motion redirection at exact contact, one hit check per swing, save/reload, projectile lock, and live-facing 2D/3D geometry.');
