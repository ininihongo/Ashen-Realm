/* Tile ownership and road links remain authoritative. This recovers the
   continuous centerline of a rasterized road without joining unrelated streets. */
const TOLERANCE=.505, LIMIT=768;
const key=(x,y)=>x+','+y;
const point=(x,y)=>({x:x+.5,y:y+.5});
const same=(a,b)=>a.x===b.x&&a.y===b.y;
const cmp=(a,b)=>a.x-b.x||a.y-b.y;
function slide(p,a,b){
 const dx=b.x-a.x,dy=b.y-a.y,den=dx*dx+dy*dy;
 if(!den)return a;
 const u=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/den));
 return {x:a.x+dx*u,y:a.y+dy*u};
}
export function alignRoadRun(points,tolerance=TOLERANCE){
 if(points.length<3)return points.slice();
 const out=points.slice(),squared=tolerance*tolerance,stack=[[0,points.length-1]];
 while(stack.length){
  const [first,last]=stack.pop();
  if(last-first<2)continue;
  const a=points[first],b=points[last];
  let worst=squared,cut=-1;
  for(let i=first+1;i<last;i++){
   const p=points[i],q=slide(p,a,b),d=(p.x-q.x)**2+(p.y-q.y)**2;
   if(d>worst){worst=d;cut=i;}
  }
  if(cut>=0){stack.push([first,cut],[cut,last]);continue;}
  for(let i=first+1;i<last;i++)out[i]=slide(points[i],a,b);
 }
 return out;
}
export function createRoadAlignment({version,neighbours}){
 const byRealm=new WeakMap();
 function memo(s){
  const signature=version(s);
  let m=byRealm.get(s);
  if(!m||m.signature!==signature){m={signature,centers:new Map(),adjacent:new Map()};byRealm.set(s,m);}
  if(m.centers.size>18000||m.adjacent.size>24000){m.centers.clear();m.adjacent.clear();}
  return m;
 }
 function adjacent(s,m,at){
  const k=key(at.x,at.y);
  if(!m.adjacent.has(k))m.adjacent.set(k,neighbours(s,at.x,at.y));
  return m.adjacent.get(k);
 }
 function trace(s,m,origin,first,partition){
  const run=[];let prior=origin,now=first;const seen=new Set();
  for(let n=0;n<LIMIT;n++){
   if(same(now,origin))return {run,loop:true};
   const id=key(now.x,now.y);
   if(seen.has(id))return {run,long:true};
   seen.add(id);run.push(now);
   if(partition&&(Math.floor(now.x/128)!==Math.floor(origin.x/128)||Math.floor(now.y/128)!==Math.floor(origin.y/128)))
    return {run};
   const opts=adjacent(s,m,now);
   if(opts.length!==2)return {run};
   const next=opts.find(p=>!same(p,prior));if(!next)return {run};
   prior=now;now=next;
  }
  return {run,long:true};
 }
 function center(s,m,x,y){
  const id=key(x,y),original=point(x,y);
  if(m.centers.has(id))return m.centers.get(id);
  const tile={x,y},opts=adjacent(s,m,tile);
  if(opts.length!==2){m.centers.set(id,original);return original;}
  // An exceptionally long road is split at reproducible 128-tile seams.
  // Keep both sides of the seam centered, so the two regions cannot disagree.
  const seam=p=>Math.floor(p.x/128)!==Math.floor(x/128)||Math.floor(p.y/128)!==Math.floor(y/128);
  let a=trace(s,m,tile,opts[0],false),b=a.loop?a:trace(s,m,tile,opts[1],false);
  const bounded=a.long||b.long;
  if(bounded){
   if(opts.some(seam)){m.centers.set(id,original);return original;}
   a=trace(s,m,tile,opts[0],true);b=a.loop?a:trace(s,m,tile,opts[1],true);
  }
  if(a.long||b.long){m.centers.set(id,original);return original;}
  let run,positions;
  if(a.loop){
   const all=[tile,...a.run],first=all.reduce((i,p,j)=>cmp(p,all[i])<0?j:i,0);
   run=[...all.slice(first),...all.slice(0,first)];
   if(cmp(run[1],run.at(-1))>0)run=[run[0],...run.slice(1).reverse()];
   const middle=Math.floor(run.length/2),raw=run.map(p=>point(p.x,p.y));
   positions=[...alignRoadRun(raw.slice(0,middle+1)).slice(0,-1),...alignRoadRun([...raw.slice(middle),raw[0]]).slice(0,-1)];
  }else{
   run=[...a.run.reverse(),tile,...b.run];
   if(cmp(run[0],run.at(-1))>0)run.reverse();
   positions=alignRoadRun(run.map(p=>point(p.x,p.y)));
  }
  for(let i=0;i<run.length;i++){
   // Partition endpoints may also be queried from the other side.
   const p=run[i],k=key(p.x,p.y);
   if(!m.centers.has(k))m.centers.set(k,positions[i]);
  }
  return m.centers.get(id)??original;
 }
 return {at(s,x,y){
  const m=memo(s),a=center(s,m,x,y);
  const edges=adjacent(s,m,{x,y}).map(p=>{
   const b=center(s,m,p.x,p.y);
   return {dx:p.x-x,dy:p.y-y,x:(a.x+b.x)*.5,y:(a.y+b.y)*.5};
  });
  return {...a,edges};
 }};
}
