function editor(input){
 let code=input;
 return {replace(from,to){
  if(!code.includes(from))throw Error('Road alignment cannot find '+from.slice(0,100));
  code=code.replace(from,to);
 },read:()=>code};
}
export function roadWorld(input){
 const e=editor("import {createRoadAlignment} from './road-alignment.mjs';\n"+input);
 e.replace("const roadSteps=[[1,0]", "const roadTopology=new WeakMap();\nconst roadSteps=[[1,0]");
 e.replace(" map[x]=(map[x]??0)|bit;map[y]=(map[y]??0)|linkBit(a.x-b.x,a.y-b.y);", ` const beforeX=map[x]??0,beforeY=map[y]??0;
 map[x]=beforeX|bit;map[y]=beforeY|linkBit(a.x-b.x,a.y-b.y);
 if(map[x]!==beforeX||map[y]!==beforeY)roadTopology.set(s,(roadTopology.get(s)??0)+1);`);
 e.replace("export function roadPace(s,x,y){", `const planRoadAlignment=createRoadAlignment({
 version:s=>[s.settlementGen,s.seed,s.geology?.revision??0,s.atlas?.length??0,roadTopology.get(s)??0,!s.directed?s.mapRevision:0].join('/'),
 neighbours:(s,x,y)=>{
  if(!roadTier(s,x,y)||roadTier(s,x,y)==='foot')return [];
  const result=[];
  for(const [dx,dy] of roadSteps){
   const u=x+dx,v=y+dy,t=roadTier(s,u,v);
   if(t&&t!=='foot'&&roadLinked(s,x,y,u,v))result.push({x:u,y:v});
  }
  return result;
 }
});
export function roadGeometryAt(s,x,y){
 const tier=roadTier(s,x,y);
 if(tier==='foot')return {x:x+.5,y:y+.5,edges:roadSteps.filter(([dx,dy])=>roadTier(s,x+dx,y+dy)&&roadLinked(s,x,y,x+dx,y+dy))
  .map(([dx,dy])=>({dx,dy,x:x+.5+dx*.5,y:y+.5+dy*.5}))};
 return planRoadAlignment.at(s,x,y);
}
export function roadPace(s,x,y){`);
 e.replace(" if(!kind)return null;\n const bed=groundHeight", " if(!kind){m.raw.set(id,null);return null;}\n const bed=groundHeight");
 e.replace("rows:new Map(),raw:new Map(),levels:new Map()", "rows:new Map(),raw:new Map(),levels:new Map(),near:new Map()");
 e.replace("memo.rows.clear();memo.raw.clear();memo.levels.clear();", "memo.rows.clear();memo.raw.clear();memo.levels.clear();memo.near.clear();");
 e.replace(" const height=a.deck?levelBridgeSpan(s,memo,a):a.bed+.026;\n const edges=neighbours.map(({dx,dy,spot:q})=>({dx,dy,deck:a.deck||q.deck,height:a.deck?(q.deck?(height+levelBridgeSpan(s,memo,q))*.5:height):\n  q.deck?levelBridgeSpan(s,memo,q):gradeGround(s,gradeSampler(s),x+.5+dx*.5,y+.5+dy*.5)+.026}));\n return done({kind:a.deck?a.kind:incoming.spot.kind,height,deck:a.deck,width:bridgeLaneWidth(roadTier(s,x,y)),edges});", ` const shape=roadGeometryAt(s,x,y);
 const height=a.deck?levelBridgeSpan(s,memo,a):gradeGround(s,gradeSampler(s),shape.x,shape.y)+.026;
 const edges=neighbours.map(({dx,dy,spot:q})=>{
  const xy=shape.edges.find(o=>o.dx===dx&&o.dy===dy)??{x:(shape.x+x+.5+dx)*.5,y:(shape.y+y+.5+dy)*.5};
  return {dx,dy,x:xy.x,y:xy.y,deck:a.deck||q.deck,
   height:a.deck?(q.deck?(height+levelBridgeSpan(s,memo,q))*.5:height):
    q.deck?levelBridgeSpan(s,memo,q):gradeGround(s,gradeSampler(s),xy.x,xy.y)+.026};
 });
 return done({x:shape.x,y:shape.y,kind:a.deck?a.kind:incoming.spot.kind,height,deck:a.deck,width:bridgeLaneWidth(roadTier(s,x,y)),edges});`);
 e.replace("function bridgeSurfaceIn(q,i,j,x,y,miter=false){\n if(!q)return null;\n const dx=x-i-.5,dy=y-j-.5,width=q.width*.5;", "function bridgeSurfaceIn(q,x,y){\n if(!q)return null;\n const dx=x-q.x,dy=y-q.y,width=q.width*.5;");
 e.replace("  if(miter&&(!e.dx||!e.dy))continue;\n  const ex=e.dx*.5,ey=e.dy*.5,l=ex*ex+ey*ey;", "  const ex=e.x-q.x,ey=e.y-q.y,l=ex*ex+ey*ey;if(l<1e-10)continue;");
 e.replace("  if(miter&&(phase<.57||phase>1.11))continue;\n","");
 e.replace(" return !miter&&q.deck&&dx*dx+dy*dy<=width*width", " return q.deck&&dx*dx+dy*dy<=width*width");
 e.replace(` let best=bridgeSurfaceIn(q,i,j,x,y),land=q;
 // A diagonal deck is visibly drawn across the corner of the neighboring
 // squares. Sample that overhang too, instead of making it an invisible gap.
 if(best===null){
  const a=x-i,b=y-j,dx=a<.33?-1:a>.67?1:0,dy=b<.33?-1:b>.67?1:0;
  if(dx&&dy){
   for(const [u,v] of [[i+dx,j],[i,j+dy],[i+dx,j+dy]]){
    const candidate=roadBridgeAt(s,u,v),pick=bridgeSurfaceIn(candidate,u,v,x,y,true);
    if(pick&&(!best||pick.gap<best.gap)){best=pick;land=candidate;}
   }
  }
 }`,` let best=bridgeSurfaceIn(q,x,y),land=q;
 // A straight diagonal deck can cross a neighboring tile instead of its
 // own tile center. Use the same half-spans as the mesh and cache candidates.
 if(best===null){
  const memo=bridgeTilesCache.get(s),id=cellKey(i,j);
  let near=memo?.near.get(id);
  if(!near){
   near=roadSteps.map(([dx,dy])=>roadBridgeAt(s,i+dx,j+dy)).filter(Boolean);
   if(memo?.near.size>3200)memo.near.clear();
   memo?.near.set(id,near);
  }
  for(const candidate of near){
   const pick=bridgeSurfaceIn(candidate,x,y);
   if(pick&&(!best||pick.gap<best.gap)){best=pick;land=candidate;}
  }
 }`);
 return e.read();
}
export function roadTerrain(input){
 const e=editor(input);
 e.replace("return {x:x+.5+e.dx*.5,y:y+.5+e.dy*.5,height:e.height*vertical,width};","return {x:e.x,y:e.y,height:e.height*vertical,width};");
 e.replace("return {x:x+.5,y:y+.5,height:b.height*vertical,kind:b.kind,deck:b.deck,width:w,edges};","return {x:b.x,y:b.y,height:b.height*vertical,kind:b.kind,deck:b.deck,width:w,edges};");
 return e.read();
}
export function roadClassic(input){
 const e=editor(input);
 e.replace("roadTier,roadLinked,", "roadTier,roadGeometryAt,");
 e.replace(`     const px=tx+z*.5,py=ty+z*.5,w=STREET_WIDTH[tier],hue=tier==='foot'?'#a28d62':tier==='home'?(r==='stone'?'#d6c6a4':'#c0a275'):roadPalette[r]??'#a58f6a';
     const neighbors=[];
     for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1],[1,-1],[-1,1]]){
      if(!explored(p,x+dx,y+dy))continue;
      const nt=roadTier(s,x+dx,y+dy);
      if(!nt||!roadLinked(s,x,y,x+dx,y+dy))continue;
      const width=Math.min(w,STREET_WIDTH[nt]);
      neighbors.push([px+z*dx*.53,py+z*dy*.53,width]);
     }`,`     const shape=roadGeometryAt(s,x,y),px=X(shape.x),py=Y(shape.y),w=STREET_WIDTH[tier],hue=tier==='foot'?'#a28d62':tier==='home'?(r==='stone'?'#d6c6a4':'#c0a275'):roadPalette[r]??'#a58f6a';
     const neighbors=[];
     for(const edge of shape.edges){
      const u=x+edge.dx,v=y+edge.dy;
      if(!explored(p,u,v))continue;
      const nt=roadTier(s,u,v);if(!nt)continue;
      neighbors.push([X(edge.x),Y(edge.y),Math.min(w,STREET_WIDTH[nt])]);
     }`);
 e.replace("       // Curved connection through the tile rather than a visibly stair-stepped center joint.", "       // These half-spans share the continuous centerline with their neighbors.");
 e.replace("ctx.quadraticCurveTo(px,py,bx,by);", "ctx.lineTo(px,py);ctx.lineTo(bx,by);");
 return e.read();
}
export function roadRelief(input){
 const e=editor(input);
 e.replace("roadTier,roadLinked,", "roadTier,roadGeometryAt,");
 e.replace(`   for(const [dx,dy] of [[1,0],[0,1],[-1,0],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]]){
    const nt=roadTier(s,x+dx,y+dy);
    if(nt&&explored(p,x+dx,y+dy)&&roadLinked(s,x,y,x+dx,y+dy))ribbon(model,s,x+.5,y+.5,x+.5+dx*.52,y+.5+dy*.52,Math.min(STREET_WIDTH[tier],STREET_WIDTH[nt]),hue);
   }`,`   const shape=roadGeometryAt(s,x,y);
   for(const edge of shape.edges){
    const u=x+edge.dx,v=y+edge.dy,nt=roadTier(s,u,v);
    if(nt&&explored(p,u,v))ribbon(model,s,shape.x,shape.y,edge.x,edge.y,Math.min(STREET_WIDTH[tier],STREET_WIDTH[nt]),hue);
   }`);
 return e.read();
}
export function roadPlacement(input){
 const e=editor(input);
 e.replace("   if(explored(p,x,y))paint(x,y,palette,true);", `   if(explored(p,x,y))paint(x,y,palette,true);
   if(plan.start&&info.route?.length&&info.route.every(t=>explored(p,t.x,t.y))){
    const a=xy(Math.floor(plan.start.x)+.5,Math.floor(plan.start.y)+.5),b=xy(x+.5,y+.5);
    ctx.strokeStyle=info.ok?'#c2f6bb':'#ff98a0';ctx.lineWidth=2.1;
    ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
   }`);
 return e.read();
}
