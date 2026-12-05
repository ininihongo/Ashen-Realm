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
const temp=mkdtempSync('/tmp/nan-dynasty-host-'),lease=createServer(),sleep=ms=>new Promise(r=>setTimeout(r,ms));
await new Promise(r=>lease.listen(0,'127.0.0.1',r));const port=lease.address().port,url='http://127.0.0.1:'+port;
await new Promise(r=>lease.close(r));
const child=spawn(process.execPath,['worker/local-host.mjs'],{cwd:hostRoot,env:{...process.env,ASHEN_DATA_DIR:temp,ASHEN_HOST_RELEASE:'070',ASHEN_PORT:String(port)},stdio:'inherit'});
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
 const start=await call({action:'create'},ownerCookie);assert(start.ok,start.error);
 const owner=a=>call({...a,key:start.key},ownerCookie);
 const inv=await owner({action:'partyInvite',kind:'player'});assert(inv.result.ok,inv.result.message);
 const {room,token}=inv.result;
 const guest=a=>call({...a,room},guestCookie);
 const joined=await guest({action:'partyJoin',token,name:'Hunter'});assert(joined.ok,joined.error);
 db=new DatabaseSync(temp+'/worlds.sqlite');
 const selected=db.prepare('SELECT state FROM rooms WHERE id=?').get(room);
 const game=unwrapLocalState(selected.state),s=game.world,guestRole=Number(Object.keys(s.players).find(k=>+k>2));
 assert(guestRole>2);

 const save=()=>db.prepare('UPDATE rooms SET revision=revision+1,state=? WHERE id=?').run(JSON.stringify(game),room);
 const read=()=>unwrapLocalState(db.prepare('SELECT state FROM rooms WHERE id=?').get(room).state).world;
 const snapshot=()=>db.prepare('SELECT role,life,state FROM dynasty_snapshots WHERE room=? ORDER BY life').all(room);
 const ownerHero=s.players[2],other=s.players[guestRole];
 for(const k of ['lastSurvey','nextCampSeed','nextPioneers','nextEvent','nextWildSurvey'])s.director[k]=1e6;
 assert(s.dynasty===1);
 ownerHero.hp=0;
 ownerHero.lineageRoot='p2@0';
 s.lineages={'child:dead':{id:'child:dead',name:'Alda',parents:['p2@0'],alive:false,ageAtDeath:22}};
 s.people['child:grand']={id:'child:grand',name:'Nessa',ageOrigin:-21,x:other.x,y:other.y,parents:['child:dead'],hp:100,
  pack:{},quality:{},settled:true,mode:'resident',gender:'female'};
 save();
 assert.equal((await guest({action:'succession',choice:'heir',id:'child:grand'})).result.ok,false);
 assert.equal((await owner({action:'succession',choice:'advisor',id:'bogus'})).result.ok,false);
 assert((await owner({action:'succession',choice:'heir',id:'child:grand'})).result.ok);
 assert.equal(read().players[2].name,'Nessa');assert.equal(snapshot().length,0,'no terminal archive while a descendant can take over');
 game.world=read();game.world.players[2].hp=0;game.world.founding='exact world when lineage ended';save();
 assert((await owner({action:'endRun'})).result.ok);
 const captured=snapshot()[0];assert(captured&&captured.role===2&&captured.life===1);
 assert.equal(unwrapLocalState(captured.state).founding,'exact world when lineage ended');
 assert(read().players[2].runEnded);
 assert.equal((await owner({action:'succession',choice:'new'})).result.ok,false);
 assert((await guest({action:'status'})).ok);assert.equal(read().players[guestRole].hp,100);
 assert((await owner({action:'endRun'})).result.ok);
 assert.equal(snapshot().length,1);assert.equal(snapshot()[0].state,captured.state);
 console.log('PASS: real hosted descendant succession is seat-bound; terminal snapshot is atomic, durable, immutable, and does not stop other players.');
}finally{
 db?.close();const end=new Promise(r=>child.once('exit',r));child.kill('SIGINT');await Promise.race([end,sleep(2000)]);rmSync(temp,{recursive:true,force:true});
}
