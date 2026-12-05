import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {generateKeyPairSync} from 'node:crypto';
import {mkdtempSync,rmSync} from 'node:fs';
import {createServer} from 'node:net';
import {DatabaseSync} from 'node:sqlite';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const app=resolve(process.argv[2]),{unwrapLocalState,makeTransfer,checkTransfer}=await import(pathToFileURL(resolve(app,'worker/local-transfer.mjs')));
const state=mkdtempSync('/tmp/nan-appearance-'),listener=createServer(),pause=ms=>new Promise(r=>setTimeout(r,ms));
await new Promise(r=>listener.listen(0,'127.0.0.1',r));const port=listener.address().port,url='http://127.0.0.1:'+port;
await new Promise(r=>listener.close(r));
const child=spawn(process.execPath,['worker/local-host.mjs','--direct'],{cwd:app,env:{...process.env,ASHEN_DATA_DIR:state,ASHEN_PORT:String(port),ASHEN_HOST_RELEASE:'078'},stdio:'inherit'});
let db;
async function post(body,cookie){
 const res=await fetch(url+'/api/realms',{method:'POST',headers:{Origin:url,Cookie:cookie,'Content-Type':'application/json'},body:JSON.stringify(body)});
 return res.json();
}
async function seat(){
 const r=await fetch(url+'/');assert(r.ok);
 return r.headers.get('set-cookie').split(';')[0];
}
const base={hair:'braid',head:'round',body:'athletic',height:185,gender:'female',skin:'bronze'};
const roster={hair:'undercut',head:'angular',body:'stout',height:155,gender:'male',skin:'umber'};
try{
 for(let i=0;i<75;i++){try{if((await fetch(url)).ok)break;}catch{}await pause(90);}
 const ownerCookie=await seat(),guestCookie=await seat();
 assert.equal((await post({action:'create',appearance:{...base,height:999}},ownerCookie)).ok,false);
 const made=await post({action:'create',appearance:base},ownerCookie);
 assert(made.ok,made.error);assert.deepEqual(made.world.players[2].appearance,base);
 const host=a=>post({...a,key:made.key},ownerCookie);
 const invitation=await host({action:'partyInvite',kind:'player'});assert(invitation.result.ok,invitation.result.message);
 const {room,token}=invitation.result;
 const guest=a=>post({...a,room},guestCookie);
 const invalid=await guest({action:'partyJoin',token,name:'Alder',appearance:{...roster,skin:'invalid'}});
 assert.equal(invalid.ok,false);
 const joined=await guest({action:'partyJoin',token,name:'Alder',appearance:roster});
 assert(joined.ok,joined.error);const role=joined.role;
 assert(role>=3);assert.deepEqual(joined.world.players[role].appearance,roster);
 assert.deepEqual(joined.world.players[2].appearance,base);
 const peer=await host({action:'status'});assert.deepEqual(peer.world.players[role].appearance,roster);
 const retry=await guest({action:'partyJoin',token,name:'Alder',appearance:base});
 assert(retry.ok);assert.deepEqual(retry.world.players[role].appearance,roster);
 const invalidMutation=await host({action:'familyGender',value:'male'});
 assert.equal(invalidMutation.result.ok,false);assert.deepEqual(invalidMutation.world.players[2].appearance,base);
 db=new DatabaseSync(state+'/worlds.sqlite');
 const packed=db.prepare('SELECT state FROM rooms WHERE id=?').get(room);
 const g=unwrapLocalState(packed.state);
 g.world.players[2].pack.armor=1;
 db.prepare('UPDATE rooms SET revision=revision+1,updated=?,state=? WHERE id=?').run(Date.now(),JSON.stringify(g),room);
 await host({action:'equip',item:'armor'});const suited=await guest({action:'status'});
 assert.equal(suited.world.players[2].armor,'armor');assert.deepEqual(suited.world.players[2].appearance,base);
 await host({action:'gearUnequip',slot:'armor'});const unsuited=await guest({action:'status'});
 assert.equal(unsuited.world.players[2].armor,null);assert.deepEqual(unsuited.world.players[2].appearance,base);
 const world=unwrapLocalState(db.prepare('SELECT state FROM rooms WHERE id=?').get(room).state).world;
 assert.deepEqual(world.players[2].appearance,base);assert.deepEqual(world.players[role].appearance,roster);
 const pack=makeTransfer(world,'player',generateKeyPairSync('ed25519').privateKey);
 const profile=checkTransfer(JSON.stringify(pack),pack.sender).data.players[2];
 assert.deepEqual(profile.appearance,base);assert.equal(profile.gender,'female');
 for(const file of ['character-create.mjs','appearance.mjs'])assert((await fetch(url+'/realms/'+file)).ok);
 console.log('PASS: host and guest create, reject bad payloads without consuming invite, see matching base and gear changes, persist and transfer appearance');
}finally{
 db?.close();const end=new Promise(r=>child.once('exit',r));child.kill('SIGINT');await Promise.race([end,pause(2500)]);rmSync(state,{recursive:true,force:true});
}
