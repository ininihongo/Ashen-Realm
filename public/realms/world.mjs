export const SIDE=16, DAY=180;
export const cellKey=(x,y)=>x+','+y, chunkAt=(x,y)=>[Math.floor(x/SIDE),Math.floor(y/SIDE)];
export const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
export function hash(seed,x,y,k=0){
 let h=(seed^Math.imul(x,0x9e3779b1)^Math.imul(y,0x85ebca77)^Math.imul(k,0xc2b2ae3d))>>>0;
 h=Math.imul(h^(h>>>16),0x7feb352d);h=Math.imul(h^(h>>>15),0x846ca68b);
 return ((h^(h>>>16))>>>0)/4294967296;
}
const blend=(a,b,t)=>a+(b-a)*t;
function noise(seed,x,y,span,k){
 const u=x/span,v=y/span,a=Math.floor(u),b=Math.floor(v),s=u-a,t=v-b;
 const f=s*s*(3-2*s),g=t*t*(3-2*t);
 return blend(blend(hash(seed,a,b,k),hash(seed,a+1,b,k),f),blend(hash(seed,a,b+1,k),hash(seed,a+1,b+1,k),f),g);
}
export function terrain(seed,x,y){
 const d=Math.hypot(x,y), anchor=Math.max(0,Math.min(1,(70-d)/38));
 const height=noise(seed,x,y,128,1)*.53+noise(seed,x,y,43,2)*.32+noise(seed,x,y,10,3)*.15;
 const h=height*(1-anchor)+(.52+.09*noise(seed,x,y,18,22))*anchor;
 const wet=noise(seed,x,y,35,4), streams=noise(seed,x,y,55,5);
 if(h<.38)return 'ocean';
 if(h<.414)return 'sand';
 if(d>7&&h<.70&&Math.abs(streams-.49)<.016&&wet>.44)return 'river';
 if(h>.78)return 'peak';
 if(h>.68)return 'hill';
 return wet>.55?'forest':'grass';
}
export const waterTile=k=>k==='ocean'||k==='river';
const noun=['Cross','Hollow','Bridge','Stead','Reach','Ford','Watch','Haven'];
const adj=['Ash','Willow','Briar','Fox','Iron','Moon','Thorn','Alder'];
const REGIONAL_CHUNKS=14, continentalSpan=96, regionalCache=new Map(), regionalRoadCache=new Map(), regionalStrokeCache=new Map();
const regionFor=(v,g)=>g>=3?Math.floor((v+continentalSpan/2)/continentalSpan):Math.floor(v/REGIONAL_CHUNKS);
function continentSites(seed,rx,ry){
 const key='3/'+seed+'/'+cellKey(rx,ry);if(regionalCache.has(key))return regionalCache.get(key);
 const out=[],m=continentalSpan/2;
 const pick=(salt,index=0)=>hash(seed,rx+Math.imul(index+1,7417),ry,salt);
 const valid=(cx,cy)=>{
  if(Math.abs(cx-rx*continentalSpan)>m-5||Math.abs(cy-ry*continentalSpan)>m-5)return null;
  const x=cx*SIDE+8.5,y=cy*SIDE+8.5;
  if(Math.hypot(x,y)<62||out.some(q=>distance(q,{x,y})<72))return null;
  const dry=[[0,0],[5,0],[-5,0],[0,5],[0,-5]].filter(([a,b])=>['grass','forest','sand','hill'].includes(terrain(seed,x+a,y+b))).length;
  if(dry<4||waterTile(terrain(seed,x,y)))return null;
  return {cx,cy,x,y};
 };
 const add=(markX,markY,role,order)=>{
  for(let i=0;i<85;i++){
   const r=i?Math.min(44,Math.sqrt(i)*4.8):0,a=i*2.399963+pick(409,order)*Math.PI*2;
   const q=valid(markX+Math.round(Math.cos(a)*r),markY+Math.round(Math.sin(a)*r));
   if(!q)continue;
   const {cx,cy}=q,roll=hash(seed,cx,cy,392);
   const stage=role==='hub'?(roll>.54?'flourishing':roll>.22?'established':'growing'):
    roll<.27?'founding':roll<.58?'growing':roll<.85?'established':'flourishing';
   const kind=role==='hub'?(stage==='flourishing'?'city':'town'):
    stage==='founding'?'camp':stage==='growing'&&roll<.46?'farm':'village';
   out.push({...q,id:cellKey(cx,cy),rx,ry,role,name:adj[Math.floor(hash(seed,cx,cy,390)*8)]+noun[Math.floor(hash(seed,cx,cy,391)*8)].toLowerCase(),kind,stage});
   return q;
  }
 };
 const ox=rx*continentalSpan,oy=ry*continentalSpan;
 // A rumoured local stopping point keeps the starting frontier playable.
 if(!rx&&!ry){
  const a=pick(415)*Math.PI*2,r=5+Math.floor(pick(416)*6);
  add(Math.round(Math.cos(a)*r),Math.round(Math.sin(a)*r),'satellite',0);
 }
 const core=add(ox+Math.floor((pick(394)-.5)*69),oy+Math.floor((pick(395)-.5)*69),'hub',1);
 if(core)for(let i=2;i<4;i++){
  if(i===3&&pick(417,i)<.23)continue;
  const a=pick(418,i)*Math.PI*2,r=5+Math.floor(Math.pow(pick(419,i),.84)*52);
  add(core.cx+Math.round(Math.cos(a)*r),core.cy+Math.round(Math.sin(a)*r),'satellite',i);
 }
 if(regionalCache.size>=1024)regionalCache.delete(regionalCache.keys().next().value);
 regionalCache.set(key,out);return out;
}
function regionSites(seed,rx,ry,gen=2){
 if(gen>=3)return continentSites(seed,rx,ry);
 const key=seed+'/'+cellKey(rx,ry);if(regionalCache.has(key))return regionalCache.get(key);
 const out=[],ox=rx*REGIONAL_CHUNKS,oy=ry*REGIONAL_CHUNKS;
 const salt=(r,k)=>hash(seed,rx+Math.imul(r,7417),ry,k);
 function add(markX,markY,role,order){
  const candidates=[{x:markX,y:markY}];
  for(let d=1;d<=4;d++)for(const [x,y] of [[d,0],[-d,0],[0,d],[0,-d],[d,d],[-d,d],[d,-d],[-d,-d]])candidates.push({x:markX+x,y:markY+y});
  for(const c of candidates){
   const cx=c.x,cy=c.y,id=cellKey(cx,cy);
   const margin=role==='hub'?4:2;
   if(cx<ox+margin||cy<oy+margin||cx>=ox+REGIONAL_CHUNKS-margin||cy>=oy+REGIONAL_CHUNKS-margin)continue;
   if(out.some(q=>Math.hypot(cx-q.cx,cy-q.cy)<4.5))continue;
   const x=cx*SIDE+7.5+Math.floor(hash(seed,cx,cy,388)*3),y=cy*SIDE+7.5+Math.floor(hash(seed,cx,cy,389)*3);
   if(Math.hypot(x,y)<64)continue;
   const dry=[[0,0],[4,0],[-4,0],[0,4],[0,-4]].filter(([u,v])=>{const t=terrain(seed,x+u,y+v);return !waterTile(t)&&t!=='peak';}).length;
   if(dry<4||waterTile(terrain(seed,x,y)))continue;
   const roll=hash(seed,cx,cy,392),stage=role==='hub'?(roll>.57?'flourishing':roll>.23?'established':'growing'):
    roll<.31?'founding':roll<.60?'growing':roll<.87?'established':'flourishing';
   const kind=role==='hub'?(stage==='flourishing'?'city':'town'):
    stage==='founding'?'camp':stage==='growing'&&roll<.48?'farm':'village';
   out.push({id,cx,cy,rx,ry,role,name:adj[Math.floor(hash(seed,cx,cy,390)*8)]+noun[Math.floor(hash(seed,cx,cy,391)*8)].toLowerCase(),kind,stage,x,y});return;
  }
 }
 add(ox+5+Math.floor(salt(0,394)*4),oy+5+Math.floor(salt(0,395)*4),'hub',0);
 if(salt(1,396)>.32)add(ox+2+Math.floor(salt(1,397)*2),oy+2+Math.floor(salt(1,398)*2),'satellite',1);
 if(salt(2,396)>.46)add(ox+10+Math.floor(salt(2,397)*2),oy+10+Math.floor(salt(2,398)*2),'satellite',2);
 if(rx===0&&ry===0&&!out.some(q=>q.role==='satellite'))add(ox+4,oy+2,'satellite',3);
 if(regionalCache.size>=1024)regionalCache.delete(regionalCache.keys().next().value);
 regionalCache.set(key,out);return out;
}
export function sitesFor(seed,cx,cy,gen=1){
 if(gen>=2)return regionSites(seed,regionFor(cx,gen),regionFor(cy,gen),gen).find(q=>q.cx===cx&&q.cy===cy)??null;
 if(cx===1&&cy===0)return {id:'1,0',kind:'village',name:'Willowcross',x:22.5,y:3.5};
 if(cx===0&&cy===1)return {id:'0,1',kind:'farm',name:'Alderstead',x:3.5,y:22.5};
 if(cx===0&&cy===0||hash(seed,cx,cy,9)>.12)return null;
 const x=cx*SIDE+5+Math.floor(hash(seed,cx,cy,10)*6),y=cy*SIDE+5+Math.floor(hash(seed,cx,cy,11)*6);
 if(!['grass','forest','sand'].includes(terrain(seed,x,y)))return null;
 const r=hash(seed,cx,cy,12),kind=r<.12?'city':r<.30?'town':r<.69?'village':'farm';
 return {id:cellKey(cx,cy),name:adj[Math.floor(hash(seed,cx,cy,13)*8)]+noun[Math.floor(hash(seed,cx,cy,14)*8)].toLowerCase(),kind,x:x+.5,y:y+.5};
}
export function baseNode(seed,x,y,gen=1){
 const t=terrain(seed,x,y),[cx,cy]=chunkAt(x,y),q=sitesFor(seed,cx,cy,gen),r=hash(seed,x,y,15);
 if(q&&distance(q,{x:x+.5,y:y+.5})<4)return null;
 if(x>=-2&&x<=2&&y>=-2&&y<=2)return null;
 const origin=x>=-6&&x<=7&&y>=-6&&y<=7, key=cellKey(x,y);
 if(origin){
  if(['3,1','4,-1','-4,1','-5,2','-3,-3','3,-4'].includes(key))return 'tree';
  if(['-3,1','4,2','-3,4','3,3','-2,-5'].includes(key))return 'bush';
  if(key==='2,4'||key==='2,5')return 'spring';
  if(['4,3','4,4','3,4','-5,-3'].includes(key))return 'stone';
  if(Math.abs(x)<=4&&Math.abs(y)<=4)return null;
 }
 if(t==='forest'&&r<.26||t==='grass'&&r<.071)return 'tree';
 if((t==='forest'||t==='grass')&&r>.89)return 'bush';
 if((t==='hill'||t==='sand'||t==='grass')&&r>.83&&r<.865)return 'stone';
 if((t==='hill'||t==='forest')&&r>.997)return 'spring';
 return null;
}
export function resourceAt(s,x,y){
 return s.nodes[cellKey(x,y)]?.kind??baseNode(s.seed,x,y,s.settlementGen);
}
export const RESOURCE_VERGE=[[0,0],[1,0],[0,1],[-1,0],[0,-1]];
export function resourceSetback(s,x,y){
 if(!s.directed||s.settlementGen<3)return false;
 for(const [dx,dy] of RESOURCE_VERGE)if(roadAt(s,x+dx,y+dy))return true;
 for(const b of Object.values(s.buildings??{})){
  if(b.hp<=0)continue;
  const r=b.radius*(Number.isFinite(b.angle)?1.09:1)+.85;
  if((b.x-x-.5)**2+(b.y-y-.5)**2<r*r)return true;
 }
 return false;
}
export function nodeAt(s,x,y){
 const kind=resourceAt(s,x,y);
 if(!kind||kind==='clear')return kind;
 if(resourceSetback(s,x,y))return null;
 return kind==='tree'&&roadAt(s,x,y)?null:kind;
}
export function nearSites(seed,x,y,r=5,gen=1){
 const [cx,cy]=chunkAt(x,y),out=[];
 if(gen>=2){
  for(let j=regionFor(cy-r,gen);j<=regionFor(cy+r,gen);j++)
   for(let i=regionFor(cx-r,gen);i<=regionFor(cx+r,gen);i++)
    for(const q of regionSites(seed,i,j,gen))if(Math.abs(q.cx-cx)<=r&&Math.abs(q.cy-cy)<=r)out.push(q);
 }else for(let j=cy-r;j<=cy+r;j++)for(let i=cx-r;i<=cx+r;i++){const q=sitesFor(seed,i,j);if(q)out.push(q);}
 return out.sort((a,b)=>distance(a,{x,y})-distance(b,{x,y})||a.id.localeCompare(b.id));
}
export function costTile(seed,x,y){
 const t=terrain(seed,x,y);
 return {grass:1,forest:1.1,sand:1.12,hill:1.28,peak:1.85,river:1.65,ocean:2.7}[t];
}
const roadsCache=new Map(),segmentCache=new Map(),edgeCandidates=new Map(),roadTierCache=new WeakMap(),roadLinkCache=new WeakMap();
const isHub=p=>p.kind==='town'||p.kind==='city';
function connectedSettlements(seed,q){
 const id=seed+'/'+q.id;if(edgeCandidates.has(id))return edgeCandidates.get(id);
 const region=nearSites(seed,q.x,q.y,isHub(q)?4:2).filter(z=>z.id!==q.id);
 const peers=region.slice(0,2);
 if(isHub(q))for(const p of region.filter(isHub).slice(0,2))if(!peers.some(a=>a.id===p.id))peers.push(p);
 if(edgeCandidates.size>=1500)edgeCandidates.delete(edgeCandidates.keys().next().value);
 edgeCandidates.set(id,peers);return peers;
}
export function trail(a,b){
 let x=Math.floor(a.x),y=Math.floor(a.y),ex=Math.floor(b.x),ey=Math.floor(b.y);
 const dx=Math.abs(ex-x),dy=Math.abs(ey-y),sx=Math.sign(ex-x),sy=Math.sign(ey-y);
 let err=dx-dy;const path=[];
 for(let i=0;i<=dx+dy;i++){
  path.push({x,y});if(x===ex&&y===ey)break;
  const e=err*2;if(e> -dy){err-=dy;x+=sx;}if(e<dx){err+=dx;y+=sy;}
 }
 return path;
}
// Sample a continuous spline, then rasterize every short segment so tile and fog topology stay continuous.
export function curvingTrail(points){
 const out=[];
 for(let i=0;i+1<points.length;i++){
  const a=points[Math.max(0,i-1)],b=points[i],c=points[i+1],d=points[Math.min(points.length-1,i+2)];
  const count=Math.max(4,Math.ceil(distance(b,c)*2.3));let prior=b;
  for(let j=1;j<=count;j++){
   const t=j/count,t2=t*t,t3=t2*t;
   const axis=(u,v,w,z)=>.5*((2*v)+(-u+w)*t+(2*u-5*v+4*w-z)*t2+(-u+3*v-3*w+z)*t3);
   const p={x:axis(a.x,b.x,c.x,d.x),y:axis(a.y,b.y,c.y,d.y)};
   for(const cell of trail(prior,p))if(out.at(-1)?.x!==cell.x||out.at(-1)?.y!==cell.y)out.push(cell);
   prior=p;
  }
 }
 return out.filter((cell,i)=>i===0||i+1>=out.length||out[i-1].x!==out[i+1].x||out[i-1].y!==out[i+1].y);
}
function regionalLine(seed,a,b,gen=2){
 const key=gen+'/'+seed+'/'+[a.id,b.id].sort().join(';');
 if(regionalStrokeCache.has(key))return regionalStrokeCache.get(key);
 const [first,last]=[a,b].sort((i,j)=>i.id.localeCompare(j.id));
 const dx=last.x-first.x,dy=last.y-first.y,n=Math.hypot(dx,dy),side=hash(seed,a.cx,b.cy,411)>.5?1:-1;
 const way=(f,h)=>({x:first.x+dx*f-dy/n*h,y:first.y+dy*f+dx/n*h});
 let out=[];
 const bow=gen>=3?Math.min(n*.045,36):8;
 for(const w of [side*bow,-side*bow,0,19,-19,34,-34,47,-47,...(gen>=3?[64,-64,82,-82]:[])]){
  const mid1=way(.27,w),mid2=way(.66,w*.65);
  const line=gen>=3?curvingTrail([first,mid1,mid2,last]):[...trail(first,mid1),...trail(mid1,mid2).slice(1),...trail(mid2,last).slice(1)];
  let wet=0,longest=0;
  for(const p of line){wet=terrain(seed,p.x,p.y)==='ocean'?wet+1:0;longest=Math.max(longest,wet);if(longest>(gen>=3?8:0))break;}
  if(longest<=(gen>=3?8:0)){out=line;break;}
 }
 if(regionalStrokeCache.size>=330)regionalStrokeCache.delete(regionalStrokeCache.keys().next().value);
 const chunks=new Map();
 for(let i=0;i<out.length;i++){
  const u=out[i],k=cellKey(...chunkAt(u.x,u.y));
  if(!chunks.has(k))chunks.set(k,[]);
  chunks.get(k).push({u,before:out[i-1],after:out[i+1]});
 }
 regionalStrokeCache.set(key,chunks);return chunks;
}
function regionalRoads(seed,cx,cy,gen=2){
 const id=gen+'/'+seed+'/'+cellKey(cx,cy);if(regionalRoadCache.has(id))return regionalRoadCache.get(id);
 const points=new Map(),tiers=new Map(),links=new Map(),rx=regionFor(cx,gen),ry=regionFor(cy,gen);
 const padding=gen>=3?6:3;
 const seen=new Set();
 const add=(a,b,isHighway)=>{
  if(!a||!b||a.id===b.id||cx<Math.min(a.cx,b.cx)-padding||cx>Math.max(a.cx,b.cx)+padding||
      cy<Math.min(a.cy,b.cy)-padding||cy>Math.max(a.cy,b.cy)+padding)return;
  const trace=[a.id,b.id].sort().join('/');if(seen.has(trace))return;seen.add(trace);
  const line=regionalLine(seed,a,b,gen).get(cellKey(cx,cy))??[];
  for(const {u,before,after} of line){
   const id=cellKey(u.x,u.y);noteLinkBits(links,id,u,before,after);if(tiers.get(id)==='major')continue;
   tiers.set(id,isHighway?'major':'town');points.set(id,waterTile(terrain(seed,u.x,u.y))?'wood':isHighway?'stone':'dirt');
  }
 };
 for(let y=ry-2;y<=ry+2;y++)for(let x=rx-2;x<=rx+2;x++){
  const here=regionSites(seed,x,y,gen),hub=here.find(q=>q.role==='hub');
  if(hub){
   for(const [dx,dy] of [[1,0],[0,1],[1,1],[1,-1]]){
    const peer=regionSites(seed,x+dx,y+dy,gen).find(q=>q.role==='hub');
    if(peer&&Math.hypot(peer.cx-hub.cx,peer.cy-hub.cy)<=(gen>=3?145:24))add(hub,peer,true);
   }
  }
  for(const q of here.filter(a=>a!==hub)){
   if(hub)add(q,hub,false);
   else{
    const peer=nearSites(seed,q.x,q.y,gen>=3?135:19,gen).find(a=>a.id!==q.id&&a.role==='hub');
    if(peer)add(q,peer,false);
   }
  }
 }
 if(regionalRoadCache.size>=550)regionalRoadCache.delete(regionalRoadCache.keys().next().value);
 regionalRoadCache.set(id,points);roadTierCache.set(points,tiers);roadLinkCache.set(points,links);return points;
}
export function existingRoads(seed,cx,cy,gen=1){
 if(gen>=2)return regionalRoads(seed,cx,cy,gen);
 const id=seed+'/'+cellKey(cx,cy);if(roadsCache.has(id))return roadsCache.get(id);
 const pts=new Map(),tiers=new Map(),links=new Map(),seen=new Set();
 for(let j=cy-5;j<=cy+5;j++)for(let i=cx-5;i<=cx+5;i++){
  const q=sitesFor(seed,i,j);if(!q)continue;
  for(const p of connectedSettlements(seed,q)){
   const k=[q.id,p.id].sort().join(';');if(seen.has(k))continue;seen.add(k);
   const edge=seed+'/'+k;
   let line=segmentCache.get(edge);
   if(!line){
    const getLine=()=>[q,p].sort((a,b)=>a.id.localeCompare(b.id));
    const [begin,end]=getLine(),direct=trail(begin,end),dry=l=>l.every(z=>terrain(seed,z.x,z.y)!=='ocean');
    const dx=end.x-begin.x,dy=end.y-begin.y,d=Math.max(1,Math.hypot(dx,dy));
    const major=isHub(begin)&&isHub(end);
    const bend=(hash(seed,Math.floor(begin.x),Math.floor(end.y),312)>.5?1:-1)*Math.min(major?5:3,d*.16);
    const leg=(f,n)=>({x:begin.x+dx*f-dy/d*n,y:begin.y+dy*f+dx/d*n});
    const poly=(a,b)=>[...trail(begin,a),...trail(a,b).slice(1),...trail(b,end).slice(1)];
    const curved=poly(leg(.32,bend),leg(.72,bend*.68));
    line=dry(curved)?curved:dry(direct)?direct:[];
    if(!line.length){
     for(const n of [5,-5,10,-10,16,-16]){
      const option=poly(leg(.30,n),leg(.68,n));
      if(dry(option)){line=option;break;}
     }
    }
    if(segmentCache.size>2200)segmentCache.delete(segmentCache.keys().next().value);
    segmentCache.set(edge,line);
   }
   const level=isHub(q)&&isHub(p)?'major':'town';
   for(let i=0;i<line.length;i++){
    const z=line[i];if(Math.floor(z.x/SIDE)!==cx||Math.floor(z.y/SIDE)!==cy)continue;
    const id=cellKey(z.x,z.y);noteLinkBits(links,id,z,line[i-1],line[i+1]);if(tiers.get(id)==='major')continue;
    tiers.set(id,level);pts.set(id,terrain(seed,z.x,z.y)==='river'?'wood':level==='major'?'stone':'dirt');
   }
  }
 }
 if(roadsCache.size>512)roadsCache.delete(roadsCache.keys().next().value);
 roadsCache.set(id,pts);roadTierCache.set(pts,tiers);roadLinkCache.set(pts,links);return pts;
}
export function roadAt(s,x,y){
 const k=cellKey(x,y);return s.roads[k]??existingRoads(s.seed,...chunkAt(x,y),s.settlementGen).get(k)??null;
}
export const STREET_WIDTH=Object.freeze({major:.82,town:.53,home:.28,foot:.12});
export function roadTier(s,x,y){
 const k=cellKey(x,y),own=s.roadTypes?.[k];if(own)return own;
 if(s.roads[k])return 'town';
 const source=existingRoads(s.seed,...chunkAt(x,y),s.settlementGen);
 return roadTierCache.get(source)?.get(k)??(s.footpaths?.[k]?'foot':null);
}
const roadSteps=[[1,0],[0,1],[-1,0],[0,-1],[1,1],[-1,1],[-1,-1],[1,-1]];
const linkBit=(dx,dy)=>{const i=roadSteps.findIndex(p=>p[0]===dx&&p[1]===dy);return i<0?0:1<<i;};
function noteLinkBits(links,id,a,b,c){
 let bits=links.get(id)??0;for(const q of [b,c])if(q)bits|=linkBit(q.x-a.x,q.y-a.y);links.set(id,bits);
}
export function addRoadLink(s,a,b){
 if(!a||!b)return;
 const bit=linkBit(b.x-a.x,b.y-a.y);if(!bit)return;
 const map=s.roadLinks??={},x=cellKey(a.x,a.y),y=cellKey(b.x,b.y);
 map[x]=(map[x]??0)|bit;map[y]=(map[y]??0)|linkBit(a.x-b.x,a.y-b.y);
}
export function roadLinked(s,x,y,u,v){
 const a=cellKey(x,y),b=cellKey(u,v),dx=u-x,dy=v-y,bit=linkBit(dx,dy),opp=linkBit(-dx,-dy);
 if(!bit)return false;
 if(s.footpaths?.[a]||s.footpaths?.[b])return !dx||!dy;
 if((s.roadLinks?.[a]??0)&bit||(s.roadLinks?.[b]??0)&opp)return true;
 // Support player-laid dirt from older saves without accidentally connecting parallel, planned streets.
 if(s.roads[a]&&!s.roadTypes?.[a]||s.roads[b]&&!s.roadTypes?.[b])return true;
 const source=existingRoads(s.seed,...chunkAt(x,y),s.settlementGen);
 return !!((roadLinkCache.get(source)?.get(a)??0)&bit);
}
export function roadPace(s,x,y){
 const material=roadAt(s,x,y),tier=roadTier(s,x,y);
 if(!tier)return 0;
 const base={stone:1.28,wood:1.17,dirt:1.08}[material]??1.04;
 return base+({major:.22,town:.08,home:.01,foot:0}[tier]??0);
}
export const WALL_STEP=2;
export const wallKey=(a,b)=>a.x===b.x?'v:'+a.x+','+Math.min(a.y,b.y):'h:'+Math.min(a.x,b.x)+','+a.y;
export function wallRun(a,b){
 const snap=v=>Math.round(v/WALL_STEP)*WALL_STEP;
 const x=snap(a.x),y=snap(a.y),tx=snap(b.x),ty=snap(b.y),hx=Math.abs(tx-x)>=Math.abs(ty-y);
 let cur={x,y};const out=[];
 const d=hx?tx-x:ty-y;
 for(let i=Math.abs(d)/WALL_STEP;i>0;i--){
  const n={x:cur.x+(hx?WALL_STEP*Math.sign(d):0),y:cur.y+(!hx?WALL_STEP*Math.sign(d):0)};
  out.push({id:wallKey(cur,n),a:cur,b:n,x:(cur.x+n.x)/2,y:(cur.y+n.y)/2});cur=n;
 }
 return out;
}
export function wallBlocks(s,x,y,tolerance=.20){
 if(!s.walls)return false;
 let gx=Math.round(x/WALL_STEP)*WALL_STEP,gy=Math.round(y/WALL_STEP)*WALL_STEP;
 if(Math.abs(y-gy)<=tolerance){
  const u=Math.floor(x/WALL_STEP)*WALL_STEP;
  if(s.walls['h:'+u+','+gy]||x-u<tolerance&&s.walls['h:'+(u-WALL_STEP)+','+gy]||u+WALL_STEP-x<tolerance&&s.walls['h:'+(u+WALL_STEP)+','+gy])return true;
 }
 if(Math.abs(x-gx)<=tolerance){
  const v=Math.floor(y/WALL_STEP)*WALL_STEP;
  if(s.walls['v:'+gx+','+v]||y-v<tolerance&&s.walls['v:'+gx+','+(v-WALL_STEP)]||v+WALL_STEP-y<tolerance&&s.walls['v:'+gx+','+(v+WALL_STEP)])return true;
 }
 return false;
}

export function elevation(seed,x,y){
 const d=Math.hypot(x,y),anchor=Math.max(0,Math.min(1,(70-d)/38));
 const h=noise(seed,x,y,128,1)*.53+noise(seed,x,y,43,2)*.32+noise(seed,x,y,10,3)*.15;
 return ((h*(1-anchor)+(.52+.09*noise(seed,x,y,18,22))*anchor)-.38)*6;
}
export const tideLevel=time=>.10*Math.sin(time*Math.PI/110);
export function groundHeight(s,x,y){
 return elevation(s.seed,x,y)+(s.earth?.[cellKey(...chunkAt(x,y))]??0)/10-(s.footpaths?.[cellKey(Math.floor(x),Math.floor(y))]??0)/100;
}
export function waterCapacity(s,x,y){
 const t=terrain(s.seed,x,y),n=baseNode(s.seed,x,y,s.settlementGen);
 if(n==='spring'&&resourceAt(s,x,y)!=='clear'&&!resourceSetback(s,x,y))return 21;
 if(t==='river')return 35;
 if(t==='ocean')return Math.max(0,Math.ceil((tideLevel(s.time)-groundHeight(s,x,y)+.24)*65));
 if(t==='sand'&&groundHeight(s,x,y)<tideLevel(s.time))return 7;
 return 0;
}
export function surfaceAt(s,x,y){
 const t=terrain(s.seed,x,y);
 if(groundHeight(s,x,y)<tideLevel(s.time)-.05)return t==='river'?'river':'ocean';
 if(t==='ocean')return 'sand';
 return t;
}
export function waterAt(s,x,y){
 const capacity=waterCapacity(s,x,y);
 return Math.min(capacity,Math.max(0,capacity-(s.waters?.[cellKey(x,y)]?.used??0)));
}
export function plateField(seed,x,y){
 const span=12,cx=Math.floor(x/span),cy=Math.floor(y/span);
 let first=null,second=null;
 for(let j=cy-1;j<=cy+1;j++)for(let i=cx-1;i<=cx+1;i++){
  const px=(i+.2+hash(seed,i,j,208)*.6)*span,py=(j+.2+hash(seed,i,j,209)*.6)*span;
  const d=Math.hypot(px-x,py-y),angle=hash(seed,i,j,210)*Math.PI*2;
  const p={id:cellKey(i,j),d,x:px,y:py,vx:Math.cos(angle),vy:Math.sin(angle)};
  if(!first||p.d<first.d){second=first;first=p;}else if(!second||p.d<second.d)second=p;
 }
 const sign=(first.vx-second.vx)*(second.x-first.x)+(first.vy-second.vy)*(second.y-first.y);
 return {plate:first.id,border:second.d-first.d,stress:sign/Math.max(.01,Math.hypot(second.x-first.x,second.y-first.y))};
}
