import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {createServer} from 'node:net';
import {DatabaseSync} from 'node:sqlite';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const hostRoot=resolve(process.argv[2]??'host'),importHost=f=>import(pathToFileURL(resolve(hostRoot,f)));
const {unwrapLocalState}=await importHost('worker/local-transfer.mjs');
const {setRealmOptions,waterAt}=await importHost('public/realms/world.mjs');
const temp=mkdtempSync('/tmp/nan-water-host-'),lease=createServer(),sleep=ms=>new Promise(r=>setTimeout(r,ms));
await new Promise(r=>lease.listen(0,'127.0.0.1',r));const port=lease.address().port,url='http://127.0.0.1:'+port;
await new Promise(r=>lease.close(r));
const child=spawn(process.execPath,['worker/local-host.mjs'],{cwd:hostRoot,env:{...process.env,ASHEN_DATA_DIR:temp,ASHEN_HOST_RELEASE:'068',ASHEN_PORT:String(port)},stdio:'inherit'});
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
 for(const p of Object.values(s.players))Object.assign(p,{x:0,y:.5,aimX:1,aimY:0,pack:{}});
 for(const key of ['nextCampSeed','nextPioneers','nextEvent','nextWildSurvey'])s.director[key]=1e6;
 s.foes={};s.nodes['1,0']={kind:'clear'};s.voxelWater={'1,0':3};
 assert(setRealmOptions(s,{voxelDynamics:0}).ok);
 assert.equal(waterAt(s,1,0),3);
 db.prepare('UPDATE rooms SET revision=revision+1,state=? WHERE id=?').run(JSON.stringify(game),room);
 const initial=await guest({action:'status'});assert(initial.ok,initial.error);
 const draw={action:'gather',target:'1,0',mode:'scoop',aim:[1,0]},replay={...draw,nonce:'water-test-1'};
 const first=await guest(replay);assert(first.result?.ok,first.error??first.result?.message);
 const retry=await guest(replay);assert(retry.result?.ok,retry.error??retry.result?.message);
 const second=await owner(draw);assert(second.result?.ok,second.error??second.result?.message);
 const last=await guest(draw);assert(last.result?.ok,last.error??last.result?.message);
 const empty=await owner(draw);assert.equal(empty.result?.ok,false);
 const saved=unwrapLocalState(db.prepare('SELECT state FROM rooms WHERE id=?').get(room).state).world;
 assert.equal(saved.players[2].pack.water,1);assert.equal(saved.players[guestRole].pack.water,2);
 assert.equal(waterAt(saved,1,0),0);
 console.log('PASS: real host and guest draw from the same finite tile; duplicate request cannot draw twice.');
}finally{
 db?.close();const end=new Promise(r=>child.once('exit',r));child.kill('SIGINT');await Promise.race([end,sleep(2000)]);rmSync(temp,{recursive:true,force:true});
}
