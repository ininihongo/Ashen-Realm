import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {createServer} from 'node:net';
import {DatabaseSync} from 'node:sqlite';
import {unwrapLocalState} from './worker/local-transfer.mjs';

const state=mkdtempSync('/tmp/nan-talk-'),listener=createServer(),pause=ms=>new Promise(r=>setTimeout(r,ms));
await new Promise(r=>listener.listen(0,'127.0.0.1',r));const port=listener.address().port,url='http://127.0.0.1:'+port;
await new Promise(r=>listener.close(r));
const child=spawn(process.execPath,['worker/local-host.mjs','--direct'],{env:{...process.env,ASHEN_DATA_DIR:state,ASHEN_PORT:String(port)},stdio:'ignore'});
let db;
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
 const bad=await request({action:'realmSay',room,text:'No seat'},other);assert.equal(bad.ok,false);
 let vs=await visitor({action:'realmSay',text:'Hi',nonce:'tap-1'});assert(vs.result.ok,vs.result.message);
 assert.equal(vs.speech[0]?.text,'Hi');
 const hostSaw=await owner({action:'status'});assert.deepEqual(hostSaw.speech.map(q=>q.text),['Hi']);
 await visitor({action:'realmSay',text:'Hi',nonce:'tap-1'});
 await visitor({action:'realmSay',text:'Follow the road',nonce:'tap-2'});
 const sameHost=await owner({action:'status'});assert.deepEqual(sameHost.speech.map(q=>q.text),['Hi','Follow the road']);
 await owner({action:'realmSay',text:'Meet you beside the bridge',nonce:'host-1'});
 assert((await visitor({action:'status'})).speech.some(q=>q.text==='Meet you beside the bridge'));
 const different=await request({action:'create'},other);
 assert.deepEqual((await request({action:'status',key:different.key},other)).speech,[]);
 db=new DatabaseSync(state+'/worlds.sqlite',{readOnly:true});
 const raw=db.prepare('SELECT state FROM rooms WHERE id=?').get(room).state;
 assert(!JSON.stringify(unwrapLocalState(raw)).includes('Meet you beside the bridge'));
 await pause(1600);
 const later=await owner({action:'status'});
 assert(!later.speech.some(q=>q.text==='Hi'));assert(later.speech.some(q=>q.text==='Follow the road'));
 console.log('PASS: live host and guest exchange scoped stacked speech, distinct realms stay isolated, unauthenticated account denied, first message expires, chat never saved.');
}finally{
 db?.close();const ended=new Promise(r=>child.once('exit',r));child.kill('SIGINT');await Promise.race([ended,pause(1500)]);rmSync(state,{recursive:true,force:true});
}
