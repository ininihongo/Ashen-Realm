import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=resolve(process.argv[2]??'realms'),load=f=>import(pathToFileURL(resolve(root,f+'.mjs')));
const {createRealm,enableDirector,enableHostileFrontier,enableGoblinBands,enableRetribution,advanceRealm,buildingsOf}=await load('sim');
const {cellKey,chunkAt,terrain,wetPlacementTile,waterAt,resourceNodeAt,setRealmOptions,distance,hash,enableWildernessGrowth,enableFloatObjects,enableBountifulResources}=await load('world');
function arena(goblins=8,seed=404){
 const s=createRealm(seed,5),d=enableDirector(s,{combat:true});s.localDialogue=true;enableHostileFrontier(s);enableGoblinBands(s);enableRetribution(s);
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

const timber=new Set(['flag','store','tent','gatherer','lumber','barracks','market']);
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
 const resources=[
  [0,0,{kind:'tree',cap:24,amount:24,offsetU:.64,offsetV:.38}],
  [0,2,{kind:'bush',cap:12,amount:12,fiberReserve:5,offsetU:.5,offsetV:.5}],
  [1,1,{kind:'stone',cap:9,amount:9,offsetU:.5,offsetV:.5}],
  [-2,-1,{kind:'tree',cap:16,amount:16,offsetU:.5,offsetV:.5}]
 ];
 for(const [dx,dy,node] of resources)s.nodes[cellKey(u+dx,v+dy)]=node;
 const nursery=[[4,2],[3,5],[-5,4],[6,2],[-6,1],[-3,-4],[4,-4],[-6,5],[7,4],[7,7],[8,-4],[9,2],[10,1],[12,3]];
 for(const [dx,dy] of nursery)if(!wetPlacementTile(s,u+dx,v+dy))
  s.nodes[cellKey(u+dx,v+dy)]={kind:'tree',cap:24,amount:24};
 for(const [dx,dy] of [[3,1],[-4,1],[4,3],[-7,3]])if(!wetPlacementTile(s,u+dx,v+dy))
  s.nodes[cellKey(u+dx,v+dy)]={kind:'bush',cap:16,amount:16,fiberReserve:8};
 const chief=s.foes.chief;
 steps(s,135,()=>Object.values(s.foes).filter(n=>n.campClear).length>=3);
 const clearing=Object.values(s.foes).filter(n=>n.campClear);
 assert(clearing.length>=3,'several Goblins work at once before the flag');
 assert(clearing.every(n=>n.warKind==='Goblin'));
 assert(new Set(clearing.map(n=>n.campClear)).size>=2,'workers do not all chase one tile');
 assert(!camp.flag&&chief.camp===camp.id,'faction identity begins before the flag, not before arrival');
 const usedSites=new Set();
 s=structuredClone(s);camp=s.director.towns[camp.id];
 steps(s,300,()=>camp.flag);
 assert(camp.flag,'workers claim the site with a wooden flag without a plain-stone source');
 assert(resources.every(([dx,dy])=>s.nodes[cellKey(u+dx,v+dy)]?.kind==='clear'),'all starting obstructions were cleared before raising the flag');
 for(let i=0;i<1100;i++){
  advanceRealm(s,.4,[]);
  if(camp.project){
   usedSites.add(camp.project.type);
   assert(timber.has(camp.project.type),'no stone-era building plans');
   assert(!camp.project.materials?.stone&&!camp.project.haul?.bag?.stone,'cleared stone is not spent on structures');
  }
 }
 const buildings=buildingsOf(s,null,camp.flag),homes=camp.roster.map(id=>s.foes[id]?.home).filter(Boolean);
 assert(buildings.some(b=>b.type==='store')&&buildings.some(b=>b.type==='tent')&&buildings.some(b=>b.type==='gatherer'),'camp keeps building with wood and fabric alone');
 assert(buildings.every(b=>timber.has(b.type)));
 assert(usedSites.has('lumber')&&usedSites.has('tent'));
 assert(homes.length&&new Set(homes).size===homes.length&&homes.every(id=>s.buildings[id]?.type==='tent'),'Goblins claim available tents without double booking');
 assert(Object.values(s.foes).filter(n=>n.warKind==='Goblin').some(n=>s.buildings[n.job]?.flag===camp.flag),'jobs are assigned as the new camp grows');
}
{
 const {s,camp,band}=trip();
 steps(s,125,()=>camp.met);
 assert(camp.met&&!camp.flag);
 // An actual Preview 065 save would retain these links after the timeout.
 camp.stage='cleared';camp.project={type:'flag',materials:{wood:4,stone:2},haul:{courier:'g0',bag:{wood:2}}};
 camp.basket={wood:3};band.settled=camp.id;s.foes.g0.camp=null;
 const loaded=structuredClone(s),chief=loaded.foes.chief,at={x:chief.x,y:chief.y};
 steps(loaded,11,()=>!loaded.director.towns[camp.id]);
 assert(!loaded.director.towns[camp.id]&&!loaded.hostileBands.roving.settled);
 assert(camp.roster.every(id=>!loaded.foes[id].camp&&!loaded.foes[id].flag));
 assert.equal(Object.values(loaded.foes).reduce((sum,n)=>sum+(n.pack.wood??0),0),9,'recover the tagged cargo, delivered materials, and camp basket exactly once');
 assert.equal(Object.values(loaded.foes).reduce((sum,n)=>sum+(n.pack.stone??0),0),2);
 assert(distance(at,chief)<1.5,'recovery does not teleport');
 steps(loaded,25,()=>distance(at,chief)>1.5);
 assert(distance(at,chief)>1.5,'a stranded chief resumes travel from its old location');
}
{
 const {s,camp,band}=trip();
 steps(s,125,()=>camp.met);
 assert(camp.met&&!camp.flag);
 s.claims[cellKey(...chunkAt(camp.x,camp.y))]='rival';
 steps(s,6,()=>!s.director.towns[camp.id]);
 assert(!s.director.towns[camp.id]&&!band.settled&&band.failedFounding);
 assert.equal(s.claims[cellKey(...chunkAt(camp.x,camp.y))],'rival');
}
console.log('PASS: collective clearing, wooden flag and construction, tents/jobs, save recovery, physical resources and rival claim safety.');
