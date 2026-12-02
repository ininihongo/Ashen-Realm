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
export function sitesFor(seed,cx,cy){
 if(cx===1&&cy===0)return {id:'1,0',kind:'village',name:'Willowcross',x:22.5,y:3.5};
 if(cx===0&&cy===1)return {id:'0,1',kind:'farm',name:'Alderstead',x:3.5,y:22.5};
 if(cx===0&&cy===0||hash(seed,cx,cy,9)>.12)return null;
 const x=cx*SIDE+5+Math.floor(hash(seed,cx,cy,10)*6),y=cy*SIDE+5+Math.floor(hash(seed,cx,cy,11)*6);
 if(!['grass','forest','sand'].includes(terrain(seed,x,y)))return null;
 const r=hash(seed,cx,cy,12),kind=r<.12?'city':r<.30?'town':r<.69?'village':'farm';
 return {id:cellKey(cx,cy),name:adj[Math.floor(hash(seed,cx,cy,13)*8)]+noun[Math.floor(hash(seed,cx,cy,14)*8)].toLowerCase(),kind,x:x+.5,y:y+.5};
}
export function baseNode(seed,x,y){
 const t=terrain(seed,x,y),[cx,cy]=chunkAt(x,y),q=sitesFor(seed,cx,cy),r=hash(seed,x,y,15);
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
export function nodeAt(s,x,y){
 const k=cellKey(x,y),override=s.nodes[k];
 if(override)return override.kind;
 const kind=baseNode(s.seed,x,y);
 return kind==='tree'&&roadAt(s,x,y)?null:kind;
}
export function nearSites(seed,x,y,r=5){
 const [cx,cy]=chunkAt(x,y),out=[];
 for(let j=cy-r;j<=cy+r;j++)for(let i=cx-r;i<=cx+r;i++){const q=sitesFor(seed,i,j);if(q)out.push(q);}
 return out.sort((a,b)=>distance(a,{x,y})-distance(b,{x,y})||a.id.localeCompare(b.id));
}
export function costTile(seed,x,y){
 const t=terrain(seed,x,y);
 return {grass:1,forest:1.1,sand:1.12,hill:1.28,peak:1.85,river:1.65,ocean:2.7}[t];
}
const roadsCache=new Map(),segmentCache=new Map();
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
export function existingRoads(seed,cx,cy){
 const id=seed+'/'+cellKey(cx,cy);if(roadsCache.has(id))return roadsCache.get(id);
 const pts=new Map(),seen=new Set();
 for(let j=cy-3;j<=cy+3;j++)for(let i=cx-3;i<=cx+3;i++){
  const q=sitesFor(seed,i,j);if(!q)continue;
  for(const p of nearSites(seed,q.x,q.y,2).filter(z=>z.id!==q.id).slice(0,2)){
   const k=[q.id,p.id].sort().join(';');if(seen.has(k))continue;seen.add(k);
   const edge=seed+'/'+k;
   let line=segmentCache.get(edge);
   if(!line){
    const getLine=()=>[q,p].sort((a,b)=>a.id.localeCompare(b.id));
    const [begin,end]=getLine(),direct=trail(begin,end),dry=l=>l.every(z=>terrain(seed,z.x,z.y)!=='ocean');
    line=direct;
    if(!dry(direct)){
     line=[];
     const dx=end.x-begin.x,dy=end.y-begin.y,d=Math.max(1,Math.hypot(dx,dy));
     for(const n of [5,-5,10,-10,16,-16]){
      const middle={x:(begin.x+end.x)*.5-dy/d*n,y:(begin.y+end.y)*.5+dx/d*n};
      const option=[...trail(begin,middle),...trail(middle,end).slice(1)];
      if(dry(option)){line=option;break;}
     }
    }
    if(segmentCache.size>2200)segmentCache.delete(segmentCache.keys().next().value);
    segmentCache.set(edge,line);
   }
   for(const z of line)if(chunkAt(z.x,z.y)[0]===cx&&chunkAt(z.x,z.y)[1]===cy)
    pts.set(cellKey(z.x,z.y),terrain(seed,z.x,z.y)==='river'?'wood':q.kind==='city'&&p.kind==='city'?'stone':'dirt');
  }
 }
 if(roadsCache.size>512)roadsCache.delete(roadsCache.keys().next().value);
 roadsCache.set(id,pts);return pts;
}
export function roadAt(s,x,y){
 const k=cellKey(x,y);return s.roads[k]??existingRoads(s.seed,...chunkAt(x,y)).get(k)??null;
}

export function elevation(seed,x,y){
 const d=Math.hypot(x,y),anchor=Math.max(0,Math.min(1,(70-d)/38));
 const h=noise(seed,x,y,128,1)*.53+noise(seed,x,y,43,2)*.32+noise(seed,x,y,10,3)*.15;
 return ((h*(1-anchor)+(.52+.09*noise(seed,x,y,18,22))*anchor)-.38)*6;
}
export const tideLevel=time=>.10*Math.sin(time*Math.PI/110);
export function groundHeight(s,x,y){
 return elevation(s.seed,x,y)+(s.earth?.[cellKey(...chunkAt(x,y))]??0)/10;
}
export function waterCapacity(s,x,y){
 const t=terrain(s.seed,x,y),n=baseNode(s.seed,x,y);
 if(n==='spring')return 21;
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
