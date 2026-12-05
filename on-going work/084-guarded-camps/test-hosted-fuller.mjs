import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {createServer} from 'node:net';
import {DatabaseSync} from 'node:sqlite';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const hostRoot=resolve(process.argv[2]??'host'),importHost=f=>import(pathToFileURL(resolve(hostRoot,f)));
const release=85;
const {unwrapLocalState}=await importHost('worker/local-transfer.mjs');
const {setRealmOptions,cellKey,groundHeight,waterSurfaceLevel,waterUnitHeight}=await importHost('public/realms/world.mjs');
const {createRealm,enableDirector}=await importHost('public/realms/sim.mjs');
const {prepareRiverChunk}=await importHost('public/realms/hydrology.mjs');
const temp=mkdtempSync('/tmp/nan-water-host-'),lease=createServer(),sleep=ms=>new Promise(r=>setTimeout(r,ms));
await new Promise(r=>lease.listen(0,'127.0.0.1',r));const port=lease.address().port,url='http://127.0.0.1:'+port;
await new Promise(r=>lease.close(r));
const child=spawn(process.execPath,['worker/local-host.mjs'],{cwd:hostRoot,env:{...process.env,ASHEN_DATA_DIR:temp,ASHEN_HOST_RELEASE:String(release).padStart(3,'0'),ASHEN_PORT:String(port)},stdio:'inherit'});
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
 {
  const html=await (await fetch(url)).text();
  assert.match(html,/class="lobby-build">PREVIEW 084</);
  assert.match(html,/aria-label="Preview 084">084<\/span><span>Guarded Camps</);
  assert.doesNotMatch(html,/aria-label="Preview 085"/);
  assert.match(html,/\?host=085/);
  console.log('PASS: hosted lobby says 084 and retains cache separation from the earlier build.');
 }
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
 assert.equal(s.waterVolumeVersion,1,'the new dedicated host initializes the fuller-water world');
 delete s.waterVolumeVersion;
 const template=createRealm(123,3);enableDirector(template);
 Object.assign(s,{seed:template.seed,settlementGen:template.settlementGen,geology:template.geology,earth:{},tileEarth:{},sedimentBed:{},footpaths:{},buildings:{},roads:{},walls:{}});
 s.people={};s.foes={};s.waterFeeds={};s.snowWater={};s.voxelWater={};s.voxelFlow=null;delete s.waterWaves;
 s.waterCycle.next=s.time+1e4;s.waterCycle.riverAt=0;
 s.waterCycle.taken=0;s.waterCycle.returned=0;
 assert(setRealmOptions(s,{weatherIntensity:0,voxelDynamics:0,tideStrength:0,hazards:0}).ok);
 const X=57,Y=-128,sx=57,sy=-130,key=cellKey(X,Y),shore=cellKey(sx,sy);
 s.riverChart={};s.riverBeds={};s.deepRiverVersion=2;s.waterPacking=80;
 const zones=[[3,-9],[3,-8],[4,-9],[4,-8]];
 for(const at of zones)prepareRiverChunk(s,...at);
 const previousHead=waterSurfaceLevel(s,X,Y),previousBed=groundHeight(s,X+.5,Y+.5);
 const oldCore=s.riverBeds[key],oldShore=s.riverBeds[shore],oldStored=s.waterFeeds[key];
 assert(oldCore>0&&oldShore>0&&oldStored===32&&previousHead-previousBed>.39);
 const widened='57,-131',edited='55,-128';const editedBefore=s.riverBeds[edited];
 (s.tileEarth??={})[edited]=3;
 for(const p of Object.values(s.players)){
  Object.assign(p,{x:X+.5,y:Y+.5,pack:{}});
  for(const c of Object.keys(s.riverChart))p.vision[c]=Array(16).fill(65535);
 }
 for(const k of ['lastSurvey','nextCampSeed','nextPioneers','nextEvent','nextWildSurvey'])s.director[k]=1e6;
 assert(setRealmOptions(s,{weatherIntensity:0,voxelDynamics:0,tideStrength:0,hazards:0}).ok);
 db.prepare('UPDATE rooms SET revision=revision+1,updated=?,state=? WHERE id=?').run(Date.now(),JSON.stringify(game),room);
 let one,two;
 for(let i=0;i<24;i++){
  await sleep(650);one=await owner({action:'status'});two=await guest({action:'status'});
  if(one.world?.waterVolumeVersion===1&&two.world?.waterVolumeVersion===1&&
     one.world.waterFeeds?.[key]>oldStored&&two.world.waterFeeds?.[key]>oldStored)break;
 }
 assert(one.ok&&two.ok);
 for(const {world:w} of [one,two]){
  assert.equal(w.waterVolumeVersion,1);assert.equal(w.waterPacking,80);
  assert.equal(w.waterFeeds[key],38,'both seats see the same extra water, rounded to whole draws');
  assert.equal(w.riverBeds[edited],editedBefore,'the edited bank is not regraded');
  assert.equal(w.tileEarth[edited],3);
  const bed=groundHeight(w,X+.5,Y+.5),head=waterSurfaceLevel(w,X,Y);
  assert(Math.abs(head-bed-38/80)<1e-8,'the fuller river has a physically larger water column');
 }
 const saved=unwrapLocalState(db.prepare('SELECT state FROM rooms WHERE id=?').get(room).state).world;
 assert.equal(saved.waterVolumeVersion,1);assert.equal(saved.riverChart['3,-9'],7);
 assert.equal(saved.waterFeeds[key],38);
 const again=await guest({action:'status'});
 assert.equal(again.world?.waterFeeds?.[key],38,'rejoining does not add the extra water again');
 console.log('PASS: actual Preview 084 dedicated host migrates an existing world once and both seats see the same fuller river. Edits and labels stay intact.');
}finally{
 db?.close();const end=new Promise(r=>child.once('exit',r));child.kill('SIGINT');await Promise.race([end,sleep(2000)]);rmSync(temp,{recursive:true,force:true});
}
