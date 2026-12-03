// Seeded wilderness ecology. Coordinates are stable across chart annexes.
import {SIDE,cellKey,chunkAt,terrain,hash,distance,sitesFor,wetPlacementTile,sameRealmLand,realmLocalCoordinates} from './world.mjs';

export const WILD_BEASTS=Object.freeze({
 wolf:{label:'Ash wolf',shape:'hound',color:'#77798c',accent:'#d2bc89',hp:35,damage:7,time:.96,range:1.12,sight:8.2,speed:3.35,loot:{hide:1,food:1}},
 tusker:{label:'Thornback tusker',shape:'tusk',color:'#815c47',accent:'#e6d3a3',hp:58,damage:13,time:1.53,range:1.3,sight:6,speed:2.75,loot:{hide:1,food:2}},
 spider:{label:'Mire silkspinner',shape:'spider',color:'#6a5881',accent:'#d6a9d9',hp:32,damage:8,time:.86,range:1.07,sight:6.7,speed:3.15,loot:{fiber:2}},
 crawler:{label:'Flint-shell crawler',shape:'shell',color:'#819398',accent:'#b9d6c2',hp:72,damage:12,time:1.65,range:1.22,sight:5.8,speed:2.35,loot:{stone:2}},
 slime:{label:'Dross ooze',shape:'ooze',color:'#668f5a',accent:'#c6d784',hp:39,damage:8,time:1.24,range:1.05,sight:5.8,speed:2.45,loot:{fiber:1}},
 manticore:{label:'Cinder manticore',shape:'stinger',color:'#a9624e',accent:'#e5a66f',hp:78,damage:16,time:1.47,range:1.4,sight:8.5,speed:3.0,loot:{hide:2,crystal:1}},
 raptor:{label:'Reed raptor',shape:'raptor',color:'#608284',accent:'#e3b76a',hp:33,damage:9,time:.78,range:1.08,sight:7.2,speed:3.6,loot:{hide:1,food:1}},
});
const wildBiomes={forest:['wolf','tusker','spider','raptor'],grass:['wolf','tusker','raptor','slime'],hill:['wolf','crawler','manticore'],peak:['crawler','manticore'],sand:['crawler','slime','raptor']};
const packCount=224, wildPacksPerSurvey=2;
const wildSpawnAudits=new WeakMap();
export const wildType=n=>n?.wild&&Object.hasOwn(WILD_BEASTS,n.wild)?WILD_BEASTS[n.wild]:null;
export const wildFoes=(a,b)=>((!!wildType(a)||!!wildType(b))&&a.wild!==b.wild);
export const wildWeapon=beast=>({damage:beast.damage,time:beast.time,line:'melee',stat:'strength',range:beast.range});
export function wildHabitat(s,cx,cy){
 const ox=cx*SIDE,oy=cy*SIDE,h=realmLocalCoordinates(s,ox,oy),[a,b]=chunkAt(h.x,h.y);
 if(Math.abs(a)+Math.abs(b)<2||sitesFor(s,cx,cy,s.settlementGen)||hash(h.seed,a,b,995)<.69)return null;
 const x=ox+5.5+Math.floor(hash(h.seed,a,b,996)*6),y=oy+5.5+Math.floor(hash(h.seed,a,b,997)*6);
 const types=wildBiomes[terrain(s,x,y)];
 if(!types||wetPlacementTile(s,x,y))return null;
 const species=types[Math.floor(hash(h.seed,a,b,998)*types.length)];
 return {x,y,cx,cy,species,size:2+Math.floor(hash(h.seed,a,b,999)*3),phase:hash(h.seed,a,b,1000)*2*Math.PI};
}
export function scoutWildPacks(s,p,blocked,spawn){
 const [cx,cy]=chunkAt(p.x,p.y),at=cellKey(cx,cy),prev=wildSpawnAudits.get(p);
 // A hero can remain in a chunk while walking within spawn distance.
 if(prev?.pos===at&&s.time<prev.next)return;
 wildSpawnAudits.set(p,{pos:at,next:s.time+4});
 const fauna=Object.values(s.foes).filter(n=>wildType(n));
 const occupied=new Set(fauna.map(n=>n.packSite));let alive=fauna.filter(n=>!n.dead&&n.hp>0).length;
 if(alive>=packCount)return;
 let found=0;
 for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
  const h=wildHabitat(s,cx+dx,cy+dy);
  if(!h||distance(p,h)<11||distance(p,h)>29||s.claims[cellKey(h.cx,h.cy)])continue;
  const prefix='wild:'+cellKey(h.cx,h.cy)+':';
  if(s.foes[prefix+0]||occupied.has(cellKey(h.cx,h.cy)))continue;
  const spots=Array.from({length:h.size},(_,i)=>{
   const a=h.phase+i*2*Math.PI/h.size,r=1.05+i*.14;
   return {x:h.x+Math.cos(a)*r,y:h.y+Math.sin(a)*r};
  }).filter(q=>sameRealmLand(s,h,q)&&!wetPlacementTile(s,q.x,q.y)&&!blocked(s,q.x,q.y)&&!s.claims[cellKey(...chunkAt(q.x,q.y))]);
  if(spots.length<2||alive+spots.length>packCount)continue;
  for(const [i,q] of spots.entries()){
   const id=prefix+i,n=spawn(id,q);
   Object.assign(n,{wild:h.species,creature:WILD_BEASTS[h.species].label,hp:WILD_BEASTS[h.species].hp,maxHp:WILD_BEASTS[h.species].hp,
    packSite:cellKey(h.cx,h.cy),den:{x:h.x,y:h.y},wanderAt:s.time+1+i*.37});
  }
  alive+=spots.length;if(++found>=wildPacksPerSurvey)return;
 }
}
export function wildIdle(s,e,dt,blocked,walk){
 if(e.wanderGoal&&s.time<(e.wanderLimit??0)){
  if(!wetPlacementTile(s,e.wanderGoal.x,e.wanderGoal.y)&&distance(e,e.wanderGoal)>.21&&!walk(s,e,e.wanderGoal,dt,1.26))return;
  delete e.wanderGoal;
 }
 if(s.time<(e.wanderAt??0))return;
 const origin=e.den??{x:e.x0,y:e.y0};
 if(!Number.isFinite(origin.x+origin.y))return;
 const period=Math.floor(s.time/6),cell=realmLocalCoordinates(s,origin.x,origin.y);
 e.wanderAt=s.time+5+hash(cell.seed,Math.floor(e.x0),Math.floor(e.y0),1010)*5;
 for(let i=0;i<4;i++){
  const a=hash(cell.seed,Math.floor(e.x0)+i,Math.floor(e.y0),period+1009)*Math.PI*2,r=2+i*.54;
  const q={x:origin.x+Math.cos(a)*r,y:origin.y+Math.sin(a)*r};
  if(wetPlacementTile(s,q.x,q.y)||blocked(s,q.x,q.y)||!sameRealmLand(s,origin,q))continue;
  e.wanderGoal=q;e.wanderLimit=s.time+7;break;
 }
}
