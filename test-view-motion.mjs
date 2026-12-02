import assert from 'node:assert/strict';
import {createRealm,enableDirector,advanceRealm,replayRealmMotion} from './public/realms/sim.mjs';
import {keyboardWorldAxes,reliefProject} from './public/realms/terrain3d.mjs';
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
for(const [x,y] of directions){
 const s=createRealm(123,3);clear(s);const p=s.players[2];Object.assign(p,{x:0,y:0});
 replayRealmMotion(s,p,[[...keyboardWorldAxes(x,y,true),90]]);
 const q=reliefProject(cam,p.x,p.y,0);
 if(!x)close(q.x,center.x);else assert.equal(Math.sign(q.x-center.x),x);
 if(!y)close(q.y,center.y);else assert.equal(Math.sign(q.y-center.y),y);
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
}finally{Date.now=old;}
console.log('PASS: WASD maps to screen axes, flat mode stays unchanged, physical NPC travel sets heading, and the local multiplayer Worker accepts the same inputs.');
