import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {createServer} from 'node:net';

const state=mkdtempSync('/tmp/nan-talk-'),listener=createServer(),pause=ms=>new Promise(r=>setTimeout(r,ms));
await new Promise(r=>listener.listen(0,'127.0.0.1',r));const port=listener.address().port,url='http://127.0.0.1:'+port;
await new Promise(r=>listener.close(r));
const child=spawn(process.execPath,['worker/local-host.mjs','--direct'],{env:{...process.env,ASHEN_DATA_DIR:state,ASHEN_PORT:String(port)},stdio:'ignore'});
async function request(body,cookie){
 const res=await fetch(url+'/api/realms',{method:'POST',headers:{Origin:url,Cookie:cookie,'Content-Type':'application/json'},body:JSON.stringify(body)});
 return res.json();
}
async function browserSeat(){
 const r=await fetch(url+'/');assert(r.ok);
 return r.headers.get('set-cookie').split(';')[0];
}
try {
 for(let i=0;i<60;i++){try{if((await fetch(url)).ok)break;}catch{}await pause(80);}
 const host=await browserSeat(),guest=await browserSeat(),other=await browserSeat();
 const newGame=await request({action:'create'},host);assert(newGame.ok,newGame.error);
 const key=newGame.key,owner=(a)=>request({...a,key},host);
 const invite=await owner({action:'partyInvite',kind:'player'});assert(invite.result.ok,invite.result.message);
 const {room,token}=invite.result;
 const join=await request({action:'partyJoin',room,token,name:'Touch guest'},guest);assert(join.result.ok,join.error??join.result.message);
 const visitor=a=>request({...a,room},guest);
 await visitor({action:'status'});await owner({action:'status'});
 const initial=(await visitor({action:'status'})).world.players[join.role].hp;
 const strike=await owner({action:'attack',aim:[-1,0]});
 assert(strike.result?.ok,strike.result?.message);
 const cue=strike.world.players[2].combatCue;
 assert(cue?.hitAt>strike.world.time);
 assert.equal(strike.world.players[join.role].hp,initial);
 assert.equal(cue.x,-1);
 const turned=await owner({action:'status',aim:[1,0]});
 assert(turned.world.time<cue.hitAt,'turn reached host before contact');
 assert.equal(turned.world.players[2].aimX,1);
 const seen=await visitor({action:'status'});
 assert.equal(seen.world.players[2].aimX,1);
 assert.equal(seen.world.players[2].combatCue.x,-1,'the launch cue remains historical');
 const close=(a,b)=>assert(Math.abs(a-b)<1e-8,`${a} != ${b}`);
 close(cue.impact-cue.start,.125);
 close(cue.hitAt-cue.start,.15625);
 close(cue.contactEnd-cue.start,.1875);
 close(strike.world.players[2].nextHit-cue.start,.609);
 assert.equal((await owner({action:'attack',aim:[1,0]})).result.ok,false,'server rejects a premature strike');
 let view,observed;
 for(let i=0;i<35;i++){
  await pause(75);
  view=await visitor({action:'status'});
  observed=view.world.fx.find(f=>f.k==='melee');
  if(observed)break;
 }
 assert(view.world.players[join.role].hp<initial,'guest at contact takes damage');
 assert(Math.abs(observed.t-cue.hitAt)<1e-8);
 const confirmed=(await owner({action:'status'})).world.fx.find(f=>f.impactId===observed.impactId);
 assert.equal(confirmed.t,cue.hitAt);
 for(let i=0;i<45&&view.world.time<cue.start+.609+.01;i++){
  await pause(75);view=await visitor({action:'status'});
 }
 assert(view.world.time>=cue.start+.609,'authoritative clock reached the new cooldown');
 const second=await owner({action:'attack',aim:[1,0]});assert(second.result.ok,second.result.message);
 assert(second.world.players[2].combatCue.start<cue.start+1.218,'a new strike starts before the old cooldown');
 console.log('PASS: real host turned away from the wind-up heading; guest sees the turn and takes exactly one correctly timed hit.');

}finally{
 const ended=new Promise(r=>child.once('exit',r));child.kill('SIGINT');await Promise.race([ended,pause(1500)]);rmSync(state,{recursive:true,force:true});
}
