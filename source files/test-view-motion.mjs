import assert from 'node:assert/strict';
import {createRealm,enableDirector,advanceRealm,replayRealmMotion,setRealmFacing,previewCombatCue} from './public/realms/sim.mjs';
import {keyboardWorldAxes,reliefProject,pointerWorldAim} from './public/realms/terrain3d.mjs';
const close=(a,b,e=1e-7)=>assert(Math.abs(a-b)<e,`${a} != ${b}`);
const directions=[[0,-1],[-1,0],[0,1],[1,0]];
const cam={x:0,y:0,h3:0,w:800,h:600,scale:35},center=reliefProject(cam,0,0,0);
function clear(s){
 for(let y=-5;y<=6;y++)for(let x=-5;x<=6;x++)s.nodes[x+','+y]={kind:'clear',ready:0};
}
for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++){
 const [a,b]=keyboardWorldAxes(x,y,true);assert([-1,0,1].includes(a)&&[-1,0,1].includes(b));
 assert.deepEqual(keyboardWorldAxes(x,y,false),[x,y]);
 const q=reliefProject(cam,a,b,0);
 assert.equal(Math.sign(q.x-center.x),x);assert.equal(Math.sign(q.y-center.y),y);
}
for(const relief of [false,true]){
 const c={...cam,x:7,y:-4,h3:3.6},hero={x:8.25,y:-5.5},height=4.2;
 const project=(x,y)=>relief?reliefProject(c,x,y,height):{x:c.w/2+c.scale*(x-c.x),y:c.h/2+c.scale*(y-c.y)};
 const a=project(hero.x,hero.y);
 assert.equal(pointerWorldAim(c,hero,height,a.x,a.y,relief),null);
 for(const [x,y] of [...directions,[1,-1],[-1,1],[1,1]]){
  const aim=pointerWorldAim(c,hero,height,a.x+80*x,a.y+80*y,relief);
  close(Math.hypot(...aim),1);
  const b=project(hero.x+aim[0],hero.y+aim[1]);
  const scale=Math.hypot(x,y)/Math.hypot(b.x-a.x,b.y-a.y);
  close((b.x-a.x)*scale,x);close((b.y-a.y)*scale,y);
 }
}
for(const [x,y] of directions){
 const s=createRealm(123,3);clear(s);const p=s.players[2];Object.assign(p,{x:0,y:0});
 replayRealmMotion(s,p,[[...keyboardWorldAxes(x,y,true),90]]);
 const q=reliefProject(cam,p.x,p.y,0);
 if(!x)close(q.x,center.x);else assert.equal(Math.sign(q.x-center.x),x);
 if(!y)close(q.y,center.y);else assert.equal(Math.sign(q.y-center.y),y);
}
{
 const s=createRealm(123,3);clear(s);const p=s.players[2];Object.assign(p,{x:0,y:0});
 assert(setRealmFacing(p,[1,-1]));
 for(const bad of [null,[0,0],[0,'1'],[Infinity,0],[2,0],[0,0,1]])assert(!setRealmFacing(p,bad));
 replayRealmMotion(s,p,[[...keyboardWorldAxes(-1,0,true),90]]);
 assert(p.x<0&&p.y>0,'WASD can backpedal without turning');
 close(p.aimX,Math.SQRT1_2);close(p.aimY,-Math.SQRT1_2);
 const cue=previewCombatCue(s,p,{action:'attack'},s.time);
 close(cue.x,Math.SQRT1_2);close(cue.y,-Math.SQRT1_2);
}
for(const [x,y] of [[0,-3],[0,4],[-4,0],[3,3]]){
 const s=createRealm(123,3);clear(s);enableDirector(s);const p=s.players[2];p.x=0;p.y=0;
 s.buildings.home={id:'home',type:'flag',x:4,y:3,radius:.72,hp:100,flag:'home'};
 // A party member walks to the hero, but does not use the hero's input.
 const n=s.people.traveler={id:'traveler',name:'Traveling NPC',x,y,flag:'home',settled:true,party:2,hp:100,stamina:100,mana:100,buffs:{},pack:{},quality:{},unit:null,face:1,aimX:1,aimY:0};
 advanceRealm(s,.12,[2]);
 const dx=n.x-x,dy=n.y-y,l=Math.hypot(dx,dy);assert(l>.02,'NPC walks in this fixture');
 close(n.aimX,dx/l);close(n.aimY,dy/l);
}
process.env.EMBER_SELFTEST='1';
const {handler,DB}=await import('./worker/preview.mjs');
const env={DB,ASHEN_SELF_HOSTED:true};
let now=1_840_000_000_000;const old=Date.now;Date.now=()=>now;
try{
 const api=body=>handler.fetch(new Request('https://movement-test.example/api/realms',{method:'POST',
  headers:{'content-type':'application/json','oai-authenticated-user-id':'screen-test'},
  body:JSON.stringify(body)}),env).then(r=>r.json());
 const first=await api({action:'create'});assert(first.ok,first.error);
 const p=first.world.players[2];now+=100;
 const axes=keyboardWorldAxes(1,0,true);
 const next=await api({action:'status',key:first.key,motion:{id:'screen-1',path:[[...axes,100]],active:false}});
 assert(next.ok,next.error);assert.equal(next.ack,'screen-1');
 const q=next.world.players[2];assert(q.x>p.x&&q.y<p.y);
 close(q.x-p.x,-(q.y-p.y));
 // Turning without movement must not get discarded by the status fast path.
 now+=12;
 const turn=await api({action:'status',key:first.key,aim:[-1,1]});
 const r=turn.world.players[2];assert.equal(r.x,q.x);assert.equal(r.y,q.y);
 close(r.aimX,-Math.SQRT1_2);close(r.aimY,Math.SQRT1_2);
 now+=105;
 const attack=await api({action:'attack',key:first.key,aim:[1,0],motion:{id:'screen-2',path:[[...axes,80]],active:false}});
 assert(attack.result.ok,attack.result.message);
 const hit=attack.world.players[2];assert(hit.x>r.x&&hit.y<r.y);
 close(hit.aimX,1);close(hit.aimY,0);close(hit.combatCue.x,1);close(hit.combatCue.y,0);
}finally{Date.now=old;}
console.log('PASS: WASD maps to screen axes, flat mode stays unchanged, mouse aim is independent in both views, NPCs still face their travel, and the local multiplayer Worker applies aim before attacks.');
