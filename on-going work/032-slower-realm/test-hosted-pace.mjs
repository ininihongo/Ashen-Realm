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
 const expected=Number(process.argv[2]??.6);
 // Sample committed steps at both ends; quiet status replies may reuse
 // an earlier revision for 300 ms and misalign wall and simulation clocks.
 const base=await owner({action:'status',motion:{id:'pace-anchor-first',active:false,path:[]}});
 const start=Date.now();
 let last=base;
 for(let i=0;i<10;i++){
  await pause(115);
  const g=await visitor({action:'status'});
  assert(g.ok,g.error);
  last=await owner({action:'status'});assert(last.ok,last.error);
  assert(last.world.time>=g.world.time);
 }
 last=await owner({action:'status',motion:{id:'pace-anchor-last',active:false,path:[]}});
 const wall=(Date.now()-start)/1000,elapsed=last.world.time-base.world.time;
 assert(elapsed/wall>expected*.76 && elapsed/wall<expected*1.21, JSON.stringify({elapsed,wall,expected}));
 const p=last.world.players[2],path=[[1,0,100]];
 const moved=await owner({action:'status',motion:{id:'pace-1',active:true,path}});
 assert.equal(moved.ack,'pace-1');
 assert(moved.world.players[2].x>p.x);
 const peer=await visitor({action:'status'});
 assert(Math.abs(peer.world.players[2].x-moved.world.players[2].x)<1e-7);
 console.log('PASS: two seats share the slower authoritative clock and movement ('+(elapsed/wall).toFixed(2)+' simulation seconds per wall second).');
}finally{
 const ended=new Promise(r=>child.once('exit',r));child.kill('SIGINT');await Promise.race([ended,pause(1500)]);rmSync(state,{recursive:true,force:true});
}
