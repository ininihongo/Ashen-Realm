import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=resolve(process.argv[2]??'realms'),load=f=>import(pathToFileURL(resolve(root,f+'.mjs')));
const {createRealm,enableDirector,enableHostileFrontier,enableRetribution,advanceRealm,buildingsOf}=await load('sim');
const {cellKey,chunkAt,terrain,wetPlacementTile,waterAt,resourceNodeAt,setRealmOptions,distance,hash,enableWildernessGrowth,enableFloatObjects,enableBountifulResources}=await load('world');
function arena(goblins=8,seed=404,extraOrcs=3){
 const s=createRealm(seed,5),d=enableDirector(s,{combat:true});s.localDialogue=true;enableHostileFrontier(s);enableRetribution(s);
 s.biomeEcology=1;enableWildernessGrowth?.(s);enableFloatObjects?.(s);enableBountifulResources?.(s);
 d.nextWildSurvey=d.nextPioneers=d.nextCampSeed=d.nextEvent=d.nextStrategy=1e6;
 for(const p of Object.values(s.players)){p.offline=true;p.x=-1020;p.y=1020;}
 assert(setRealmOptions(s,{hunger:0,thirst:0,worldEvents:0,hazards:0,weatherIntensity:0,foundationTilt:.6,workSpeed:4,constructionCost:.5}).ok);
 const src={x:8.5,y:5.5},band=s.hostileBands={roving:{id:'roving',kind:'orc',x:src.x,y:src.y,members:[],turn:0,moveAt:1e6}};
 function unit(id,dx,dy,kind,extra={}){
  const p={x:src.x+dx,y:src.y+dy};
  return s.foes[id]={id,...p,x0:p.x,y0:p.y,maxHp:kind==='Orc'?64:33,hp:kind==='Orc'?64:33,food:100,water:100,stamina:100,mana:100,nextHit:0,guardUntil:0,
   buffs:{},pack:{},quality:{},stats:{},weapon:kind==='Orc'?'greatclub':'axe',tier:1,creature:kind+' warrior',
   warKind:kind,bandId:'roving',packSite:'original-den:'+kind,...extra};
 }
 const chief=unit('chief',0,0,'Orc',{chieftain:true,advisor:true,bandJob:'chieftain',militia:true});
 unit('escort',.8,1.4,'Orc',{bandJob:'warrior'});unit('scout',-.5,.8,'Orc',{bandJob:'scout'});
 for(let i=0;i<extraOrcs;i++)unit('guard'+i,-1.5+i*.75,-.8,'Orc',{bandJob:'warrior'});
 for(let i=0;i<goblins;i++)unit('g'+i,((i%4)-1.5)*.66,1.6+Math.floor(i/4)*.65,'Goblin',{bandJob:'forager'});
 band.roving.members=Object.keys(s.foes);
 for(let y=-10;y<32;y++)for(let x=-10;x<47;x++)s.nodes[cellKey(x,y)]={kind:'clear'};
 for(const [x,y] of [[7,7],[8,9],[7,9],[11,5],[15,5]]) s.nodes[cellKey(x,y)]={kind:'bush',cap:24,amount:24,fiberReserve:5};
 s.nodes['8,8']={kind:'spring',ready:0};
 return {s,d,src,chief,band:band.roving};
}
const steps=(s,total,until=()=>false)=>{
 for(let i=0;i<total&&!until();i++)advanceRealm(s,.4,[]);
};

const trip=()=>{
 const f=arena();
 advanceRealm(f.s,.2,[]);
 f.camp=Object.values(f.d.towns).find(t=>t.expeditionBand);
 assert(f.camp&&!f.camp.flag&&f.camp.faction.startsWith('orc:'));
 const {s,camp}=f;
 for(let y=Math.floor(camp.y)-29;y<=camp.y+29;y++)for(let x=Math.floor(camp.x)-29;x<=camp.x+29;x++){
  if(s.nodes[cellKey(x,y)]?.kind!=='spring')s.nodes[cellKey(x,y)]={kind:'clear'};
 }
 return f;
};
{
 let {s,camp}=trip();
 const u=Math.floor(camp.x),v=Math.floor(camp.y);
 for(const [dx,dy] of [[0,0],[0,2],[1,1],[-2,-1],[2,1],[-1,2],[2,-1],[-1,-2],[1,-2],[-2,1],[0,-2],[-2,0]]){
  s.nodes[cellKey(u+dx,v+dy)]={kind:'tree',cap:15,amount:15,offsetU:.5,offsetV:.5};
 }
 for(const [dx,dy] of [[4,2],[3,5],[-5,4],[6,2],[-6,1],[-3,-4],[4,-4],[-6,5],[7,4],[7,7],[8,-4],[9,2],[10,1],[12,3]]){
  if(!wetPlacementTile(s,u+dx,v+dy))s.nodes[cellKey(u+dx,v+dy)]={kind:'tree',cap:25,amount:25};
 }
 for(const [dx,dy] of [[3,1],[-4,1],[4,3],[-7,3]]){
  if(!wetPlacementTile(s,u+dx,v+dy))s.nodes[cellKey(u+dx,v+dy)]={kind:'bush',cap:16,amount:16,fiberReserve:8};
 }
 steps(s,185,()=>!!camp.campWatch);
 assert(camp.campWatch?.phase==='founding'&&!camp.flag,'security begins when founders arrive, before a flag');
 const builders=camp.roster.map(id=>s.foes[id]).filter(n=>n.warKind==='Goblin');
 assert.equal(builders.length,8);
 assert(builders.every(n=>n.campClear&&!n.arriving),'all 8 Goblins get clearing work on the founding decision');
 assert.equal(new Set(builders.map(n=>n.campClear)).size,builders.length,'workers spread across separate obstacles');
 assert(camp.campWatch.posts.length>=2);
 const pair=camp.campWatch.pairs[0];
 assert(pair&&pair.ids.length===2&&pair.ids.every(id=>s.foes[id].warKind==='Orc'));
 assert(!camp.campWatch.posts.some(id=>pair.ids.includes(id)),'sentries and patrol are separate');
 const initial=new Map(camp.campWatch.posts.map(id=>[id,{x:s.foes[id].x,y:s.foes[id].y}]));
 const startLeg=pair.leg;
 let legChanged=false,sentriesSpread=false;
 for(let i=0;i<210;i++){
  advanceRealm(s,.4,[]);
  if(!camp.flag&&camp.campWatch?.pairs[0]?.leg!==startLeg)legChanged=true;
  const guards=camp.campWatch.posts.map(id=>s.foes[id]);
  if(guards.length>=2&&guards.every(n=>distance(n,initial.get(n.id))>2&&distance(n,camp)>4)&&distance(guards[0],guards[1])>3)sentriesSpread=true;
  if(legChanged&&sentriesSpread)break;
 }
 assert(sentriesSpread,'Orcs walk to separate guard positions rather than cluster around the chief');
 assert(legChanged,'a pair moves from one perimeter stop to the next before construction ends');
 // The assigned pair, stock and real jobs survive reload during construction.
 s=structuredClone(s);camp=s.director.towns[camp.id];
 assert.deepEqual(camp.campWatch.pairs[0].ids,pair.ids);
 steps(s,1300,()=>camp.campWatch?.phase==='camp');
 assert(camp.campWatch.phase==='camp'&&camp.flag,'camp patrol begins once physical camp buildings are up');
 const buildings=buildingsOf(s,null,camp.flag);
 assert(buildings.some(b=>b.type==='store')&&buildings.some(b=>b.type==='tent'));
 assert(camp.campWatch.pairs.length,'a camp with enough warriors keeps its patrol when an expedition leaves');
 const moved=camp.campWatch.pairs[0],init=moved.leg;
 steps(s,135,()=>moved.leg!==init);
 assert.notEqual(moved.leg,init,'patrol continues after the phase changes');
 const warrior=s.foes[moved.ids[0]];
 warrior.hp=0;warrior.dead=true;
 steps(s,12,()=>!camp.campWatch.pairs.some(p=>p.ids.includes(warrior.id)));
 assert(!camp.campWatch.pairs.some(p=>p.ids.includes(warrior.id)),'remaining Orcs reassign without a dead partner');
}
console.log('PASS: every founding Goblin starts clearing immediately; Orc sentries spread out, pairs patrol before and after houses, and reload/casualties preserve valid duties.');
