import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {createServer} from 'node:net';
import {DatabaseSync} from 'node:sqlite';
import {gunzipSync} from 'node:zlib';
const state=mkdtempSync('/tmp/nan-fallen-'),listener=createServer(),pause=ms=>new Promise(r=>setTimeout(r,ms));
await new Promise(r=>listener.listen(0,'127.0.0.1',r));const port=listener.address().port,url='http://127.0.0.1:'+port;
await new Promise(r=>listener.close(r));
const child=spawn(process.execPath,['worker/local-host.mjs','--direct'],{env:{...process.env,ASHEN_DATA_DIR:state,ASHEN_PORT:String(port)},stdio:'ignore'});
async function request(body,cookie){
 const r=await fetch(url+'/api/realms',{method:'POST',headers:{Origin:url,Cookie:cookie,'Content-Type':'application/json'},body:JSON.stringify(body)});
 assert(r.ok);return r.json();
}
async function browserSeat(){
 const r=await fetch(url+'/');assert(r.ok);
 return r.headers.get('set-cookie').split(';')[0];
}
try{
 for(let i=0;i<90;i++){try{if((await fetch(url)).ok)break;}catch{}await pause(70);}
 const host=await browserSeat(),guest=await browserSeat();
 const realm=await request({action:'create'},host);assert(realm.ok);
 const owner=a=>request({...a,key:realm.key},host);
 const invite=await owner({action:'partyInvite',kind:'player'});assert(invite.result.ok,invite.result.message);
 const {room,token}=invite.result;const visitor=a=>request({...a,room},guest);
 const joined=await visitor({action:'partyJoin',token,name:'Second Seat'});assert(joined.result.ok);
 const guestRole=joined.role;
 const db=new DatabaseSync(join(state,'worlds.sqlite'));
 function stage(f){
  const {state:raw}=db.prepare('SELECT state FROM rooms WHERE id=?').get(room);
  const g=JSON.parse(raw.startsWith('gz:')?gunzipSync(Buffer.from(raw.slice(3),'base64')).toString('utf8'):raw);f(g.world);
  assert.equal(db.prepare('UPDATE rooms SET state=?,revision=revision+1 WHERE id=?').run(JSON.stringify(g),room).changes,1);
 }
 function forgeAdvisor(w,flag,id,role,name){
  const origin=w.players[role],x=origin.x+.4,y=origin.y+.3;
  w.buildings[flag]={id:flag,type:'flag',owner:role,hp:100,x,y,stock:{},advisor:id,radius:.45};
  w.people[id]={id,flag,name,settled:true,advisor:{next:1e8},x,y,hp:62,mana:95,stamina:90,food:95,water:95,pack:{wood:2},quality:{},stats:{},buffs:{}};
 }
 stage(w=>{forgeAdvisor(w,'home1','ad1',2,'Iona');forgeAdvisor(w,'home2','ad2',guestRole,'Rowan');w.players[2].hp=0;w.players[guestRole].hp=0;});
 const hijack=await visitor({action:'succession',choice:'advisor',id:'ad1'});assert.equal(hijack.result.ok,false);
 const take=await owner({action:'succession',choice:'advisor',id:'ad1'});
 assert(take.result.ok,take.result.message);assert.equal(take.world.players[2].life,1);assert.equal(take.world.players[2].name,'Iona');
 assert.equal(take.world.people.ad1,undefined);assert.equal(take.world.players[guestRole].hp,0);
 const view=await visitor({action:'status'});assert.equal(view.world.players[2].name,'Iona');assert.equal(view.world.players[2].life,1);
 const other=await visitor({action:'succession',choice:'new'});
 assert(other.result.ok,other.result.message);assert.equal(other.role,guestRole);assert(other.world.players[guestRole].hp>0);
 const afterward=await owner({action:'status'});assert.equal(afterward.world.seed,realm.world.seed);
 assert.equal(afterward.world.buildings.home1.owner,2);assert.equal(afterward.world.players[2].name,'Iona');assert('ad2' in afterward.world.people);
 assert((await owner({action:'partyInvite',kind:'player'})).result.ok,'owner still can invite');
 db.close();
 console.log('PASS: real host retains seat identities/claims and honors only its own living advisor; guests can start fresh without resetting the realm or other seats.');
}finally{
 const ended=new Promise(r=>child.once('exit',r));child.kill('SIGINT');await Promise.race([ended,pause(1500)]);rmSync(state,{recursive:true,force:true});
}
