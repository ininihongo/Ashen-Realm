import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {createServer} from 'node:net';
import {DatabaseSync} from 'node:sqlite';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const hostRoot=resolve(process.argv[2]??'host'),importHost=f=>import(pathToFileURL(resolve(hostRoot,f)));
const {unwrapLocalState}=await importHost('worker/local-transfer.mjs');
const {setRealmOptions}=await importHost('public/realms/world.mjs');
const temp=mkdtempSync('/tmp/nan-family-host-'),lease=createServer(),sleep=ms=>new Promise(r=>setTimeout(r,ms));
await new Promise(r=>lease.listen(0,'127.0.0.1',r));const port=lease.address().port,url='http://127.0.0.1:'+port;
await new Promise(r=>lease.close(r));
const child=spawn(process.execPath,['worker/local-host.mjs'],{cwd:hostRoot,env:{...process.env,ASHEN_DATA_DIR:temp,ASHEN_HOST_RELEASE:'069',ASHEN_PORT:String(port)},stdio:'inherit'});
let db;
async function call(body,cookie){
 const res=await fetch(url+'/api/realms',{method:'POST',headers:{Origin:url,Cookie:cookie,'Content-Type':'application/json'},body:JSON.stringify(body)});
 return res.json();
}
async function seat(){
 const r=await fetch(url);assert(r.ok);return r.headers.get('set-cookie').split(';')[0];
}
try{
 for(let i=0;i<70;i++){try{if((await fetch(url)).ok)break;}catch{}await sleep(90);}
 const ownerCookie=await seat(),guestCookie=await seat();
 const appearance={hair:'sidepart',head:'oval',body:'balanced',height:175,gender:'male',skin:'fair'};
 const start=await call({action:'create',appearance},ownerCookie);assert(start.ok,start.error);
 const owner=a=>call({...a,key:start.key},ownerCookie);
 const inv=await owner({action:'partyInvite',kind:'player'});assert(inv.result.ok,inv.result.message);
 const {room,token}=inv.result;
 const guest=a=>call({...a,room},guestCookie);
 const joined=await guest({action:'partyJoin',token,name:'Hunter',appearance});assert(joined.ok,joined.error);
 db=new DatabaseSync(temp+'/worlds.sqlite');
 const selected=db.prepare('SELECT state FROM rooms WHERE id=?').get(room);
 const game=unwrapLocalState(selected.state),s=game.world,guestRole=Number(Object.keys(s.players).find(k=>+k>2));
 assert(guestRole>2);
 for(const p of Object.values(s.players))Object.assign(p,{x:0,y:0,aimX:1,aimY:0,gender:'male',pack:{},residentFavor:{Mira:{favor:90}}});
 for(const key of ['lastSurvey','nextCampSeed','nextPioneers','nextEvent','nextWildSurvey'])s.director[key]=1e6;
 s.foes={};s.localDialogue=true;
 s.people.Mira={id:'Mira',name:'Mira',gender:'female',x:.9,y:0,flag:'fake',hp:100,face:-1,settled:true,mode:'resident',pack:{},quality:{}};
 assert(setRealmOptions(s,{voxelDynamics:0,hazards:0,worldEvents:0}).ok);
 const save=()=>db.prepare('UPDATE rooms SET revision=revision+1,state=? WHERE id=?').run(JSON.stringify(game),room);
 save();
 const talk=choice=>({action:'dialogue',id:'Mira',choice});
 const q=await owner(talk('court'));assert(q.result?.ok,q.result?.message??q.error);
 assert.equal((await guest(talk('court'))).result?.ok,false,'another seat cannot take over an existing courtship');
 const state=()=>unwrapLocalState(db.prepare('SELECT state FROM rooms WHERE id=?').get(room).state).world;
 const first=state();assert.equal(first.people.Mira.court.to,'p2@0');
 s.time+=2000;s.people.Mira.court=first.people.Mira.court;save();
 assert((await owner(talk('propose'))).result?.ok);
 assert.equal(state().players[2].spouse,'Mira');
 s.players[2].hp=0;
 s.players[2].heirs=['child:fixture'];
 s.people['child:fixture']={...s.people.Mira,id:'child:fixture',name:'Ida',child:true,bornDay:10,parents:['Mira','p2@0'],mother:'Mira'};
 save();
 const change={action:'succession',choice:'heir',id:'child:fixture'};
 assert.equal((await guest(change)).result?.ok,false);
 assert((await owner(change)).result?.ok);
 const last=state();
 assert.equal(last.players[2].familyIdentity,'child:fixture');assert.equal(last.people['child:fixture'],undefined);
 assert.equal(last.players[guestRole].hp,100);
 console.log('PASS: real hosted courtship persists; another seat cannot steal courtship or inherit a child.');

}finally{
 db?.close();const end=new Promise(r=>child.once('exit',r));child.kill('SIGINT');await Promise.race([end,sleep(2000)]);rmSync(temp,{recursive:true,force:true});
}
