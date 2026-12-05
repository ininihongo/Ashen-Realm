import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {createServer} from 'node:net';
import {DatabaseSync} from 'node:sqlite';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const hostRoot=resolve(process.argv[2]??'host'),importHost=f=>import(pathToFileURL(resolve(hostRoot,f)));
const release=Number(process.argv[3]??79),packed=release>=80,fine=release>=82,packing=fine?80:40;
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
 if(release===84){
  const html=await (await fetch(url)).text();
  assert.match(html,/class="lobby-build">PREVIEW 083</);
  assert.match(html,/aria-label="Preview 083">083<\/span><span>Bridge Routes</);
  if(Number(process.argv[4]??release)===84)assert.doesNotMatch(html,/aria-label="Preview 084"/);
  assert.match(html,/\?host=084/);
  console.log('PASS: hosted lobby says 083 and retains cache separation from the earlier build.');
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
 const template=createRealm(123,3);enableDirector(template);
 Object.assign(s,{seed:template.seed,settlementGen:template.settlementGen,geology:template.geology,earth:{},tileEarth:{},sedimentBed:{},footpaths:{},buildings:{},roads:{},walls:{}});
 s.people={};s.foes={};s.waterFeeds={};s.snowWater={};s.voxelWater={};s.voxelFlow=null;delete s.waterWaves;
 s.waterCycle.next=s.time+1e4;s.waterCycle.riverAt=0;
 s.waterCycle.taken=0;s.waterCycle.returned=0;
 assert(setRealmOptions(s,{weatherIntensity:0,voxelDynamics:0,tideStrength:0,hazards:0}).ok);
 const X=57,Y=-128,sx=57,sy=-130,key=cellKey(X,Y),shore=cellKey(sx,sy);
 s.riverChart={};s.riverBeds={};s.deepRiverVersion=packed?2:1;if(fine)s.waterPacking=40;else delete s.waterPacking;
 const zones=[[3,-9],[3,-8],[4,-9],[4,-8]];
 for(const at of zones)prepareRiverChunk(s,...at);
 const previousHead=waterSurfaceLevel(s,X,Y),previousBed=groundHeight(s,X+.5,Y+.5);
 const oldCore=s.riverBeds[key],oldShore=s.riverBeds[shore],oldStored=s.waterFeeds[key];
 assert(oldCore>0&&oldShore>0&&oldStored>=30&&previousHead-previousBed>(fine?.75:packed?1.5:3),JSON.stringify({oldCore,oldShore,oldStored,previousHead}));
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
  if(packed ? one.world?.waterPacking===packing&&two.world?.waterPacking===packing&&one.world.riverBeds?.[widened]&&two.world.riverBeds?.[widened]&&(!fine||unwrapLocalState(db.prepare('SELECT state FROM rooms WHERE id=?').get(room).state).world.riverChart['3,-9']===6) : one.world?.deepRiverVersion===2&&two.world?.deepRiverVersion===2&&one.world.riverBeds?.[key]<oldCore&&two.world.riverBeds?.[key]<oldCore)break;
 }
 assert(one.ok&&two.ok);
 for(const {world:w} of [one,two]){
  assert.equal(w.deepRiverVersion,2);assert.equal(waterUnitHeight(w),fine?.0125:packed?.025:.05);
  if(packed){assert(w.riverBeds[widened]>0,JSON.stringify({oldCore,core:w.riverBeds[key],widened:w.riverBeds[widened]}));assert(w.waterFeeds[widened]>=3);assert.equal(w.waterFeeds[key],oldStored);}
  else assert(w.riverBeds[shore]<oldCore/3);
  assert.equal(w.riverBeds[edited],editedBefore);
  assert.equal(w.tileEarth[edited],3);
  const head=waterSurfaceLevel(w,X,Y),depth=head-groundHeight(w,X+.5,Y+.5);
  if(packed)assert(Math.abs(depth-(previousHead-previousBed)/2)<1e-7,'both clients render exact half depth');
  else{
   assert(depth>1.35&&depth<1.9,'both clients see the shallower depth: '+depth);
   assert(Math.abs(waterSurfaceLevel(w,X,Y)-waterSurfaceLevel(w,sx,sy))<.18,'the river surface meets the bank without a tall wall');
  }
 }
 assert.equal(one.world.waterFlowPace,2);assert.equal(two.world.riverChart,undefined);
 const saved=unwrapLocalState(db.prepare('SELECT state FROM rooms WHERE id=?').get(room).state).world;
 const mass=s=>[s.voxelWater,s.waterFeeds,s.snowWater].reduce((n,row)=>n+Object.values(row??{}).reduce((a,b)=>a+b,0),0)-(s.waterCycle.taken-s.waterCycle.returned);
 assert.equal(mass(saved),0);
 if(packed){assert.equal(saved.waterPacking,packing);assert.equal(saved.riverChart['3,-9'],fine?6:5);}
 const hydrologyAsset=await fetch(url+'/realms/hydrology.mjs');
 assert(hydrologyAsset.ok&&(await hydrologyAsset.text()).includes('prepareDeepRiverChunk'));
 const feedbackAsset=await fetch(url+'/realms/feedback.mjs');
 if(Number(process.argv[4]??release)>=86)assert.equal(feedbackAsset.status,404,'disabled feedback module is not served');
 else assert(feedbackAsset.ok&&(await feedbackAsset.text()).includes('feedbackDraft'));
 console.log('PASS hosted migration: both seats receive the water update; finite stock and edited terrain preserved.');
}finally{
 db?.close();const end=new Promise(r=>child.once('exit',r));child.kill('SIGINT');await Promise.race([end,sleep(2000)]);rmSync(temp,{recursive:true,force:true});
}
