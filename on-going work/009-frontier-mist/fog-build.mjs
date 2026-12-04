const importFog=(names,code)=>"import {"+names+"} from './distance-fog.mjs';\n"+code;
function editor(input){
 let text=input;
 return {replace(from,to){
  if(!text.includes(from))throw Error('Distance fog cannot find '+from.slice(0,110));
  text=text.replace(from,to);
 },read:()=>text};
}
export function addFogToUI(input){
 const e=editor(input);
 e.replace("let viewStyle=get(VIEW_PREF)==='flat'?'flat':'relief',drawingRelief=false;","let viewStyle=get(VIEW_PREF)==='flat'?'flat':'relief',drawingRelief=false;\nconst FOG_PREF=KEY+'-distance-fog';\nconst chooseFog=value=>['off','standard','low'].includes(value)?value:'standard';\nlet fogPreference=chooseFog(get(FOG_PREF));");
 e.replace(" const p=me(),seen=new Set();"," const p=me(),seen=new Set();\n  cam.mist=mode?distanceFog(fogPreference,localPose&&mode==='live'?localPose.x:p.x,localPose&&mode==='live'?localPose.y:p.y,cam.scale,!!cam.fp):null;");
 e.replace("   seen.add(o.id);","   if(o.id!==p.id&&!fogShown(cam.mist,o.x,o.y,4))continue;\n   seen.add(o.id);");
 e.replace("  const v=interpolated.get(p.id)??p;","  const v=interpolated.get(p.id)??p;\n  canvas.dataset.distanceFog=cam.mist?.mode??'off';\n  canvas.dataset.nearbyActors=String(seen.size);");
 e.replace(" const x=Math.floor(pt.x),y=Math.floor(pt.y);\n const eye=", " const x=Math.floor(pt.x),y=Math.floor(pt.y);\n if(!fogShown(cam.mist,x+.5,y+.5,2))return null;\n const eye=");
 e.replace("   '<label>Render resolution", "   '<label>Distance fog <select name=\"distanceFog\">'+pick('standard','Standard',fogPreference)+pick('low','Low-power (closer fog)',fogPreference)+pick('off','Off',fogPreference)+'</select></label>'+\n   '<label>Render resolution");
 e.replace("    viewStyle=f.get('worldView')", "    fogPreference=chooseFog(f.get('distanceFog'));put(FOG_PREF,fogPreference);\n    viewStyle=f.get('worldView')");
 return importFog('distanceFog,fogShown',e.read());
}
export function addFogToClassic(input){
 const e=editor(input);
 e.replace(" const roadNames=z>9,", " const mist=cam.mist,roadNames=z>9,");
 e.replace("    if(z>5&&t==='peak')", "    if(!fogShown(mist,x+.5,y+.5,6,true))continue;\n    if(z>5&&t==='peak')");
 e.replace(" const version=[s.seed,s.settlementGen,canvas.width", " const version=[fogStamp(cam.mist),s.seed,s.settlementGen,canvas.width");
 e.replace("const falls=[],bridges=[];", "const falls=[],bridges=[],mistMask=cam.mist?exploredPath(p,{...cam,x:cx,y:cy,w:pw,h:ph}):null;");
 e.replace("scale:z,falls,bridges};", "scale:z,falls,bridges,mistMask};");
 e.replace("const waters2d=new WeakMap();", `function exploredPath(p,cam){
 const path=new Path2D(),z=cam.scale;
 const left=Math.floor(cam.x-cam.w/2/z)-1,right=Math.ceil(cam.x+cam.w/2/z)+1;
 const bottom=Math.ceil(cam.y+cam.h/2/z)+1;
 for(let y=Math.floor(cam.y-cam.h/2/z)-1;y<=bottom;y++){
  let run=null;
  for(let x=left;x<=right+1;x++){
   if(x<=right&&explored(p,x,y)){run??=x;continue;}
   if(run===null)continue;
   path.rect((run-cam.x)*z+cam.w/2,(y-cam.y)*z+cam.h/2,(x-run)*z,z);run=null;
  }
 }
 return path;
}
function drawClassicMist(ctx,cam,atlas,time){
 const f=cam.mist;if(!f||!atlas?.mistMask)return;
 const z=cam.scale,x=(f.x-cam.x)*z+cam.w/2,y=(f.y-cam.y)*z+cam.h/2;
 const ox=(atlas.x-cam.x)*z-atlas.pad,oy=(atlas.y-cam.y)*z-atlas.pad;
 const roll=.65*Math.sin(time*.34);
 const gradient=ctx.createRadialGradient(x,y,(f.inner+roll)*z,x,y,f.outer*z);
 gradient.addColorStop(0,'rgba(110,135,140,0)');
 gradient.addColorStop(.30,'rgba(110,135,140,.17)');
 gradient.addColorStop(.68,'rgba(110,135,140,.79)');
 gradient.addColorStop(1,'rgba(110,135,140,.96)');
 ctx.save();ctx.translate(ox,oy);ctx.clip(atlas.mistMask);ctx.translate(-ox,-oy);
 ctx.fillStyle=gradient;ctx.fillRect(0,0,cam.w,cam.h);ctx.restore();
}
const waters2d=new WeakMap();`);
 e.replace("if(x<xmin||x>xmax||y<ymin||y>ymax||!explored(p,x,y))continue;", "if(x<xmin||x>xmax||y<ymin||y>ymax||!fogShown(cam.mist,x+.5,y+.5,3)||!explored(p,x,y))continue;");
 e.replace("   if(!sight(x,y))continue;", "   if(!sight(x,y)||!fogShown(cam.mist,x+.5,y+.5,8,true))continue;");
 e.replace("const version=[key,rx,ry,rw,rh", "const version=[fogStamp(cam.mist),key,rx,ry,rw,rh");
 e.replace("if(bridge.x>x0&&bridge.x<x1&&bridge.y>y0&&bridge.y<y1)", "if(bridge.x>x0&&bridge.x<x1&&bridge.y>y0&&bridge.y<y1&&fogShown(cam.mist,bridge.x,bridge.y,2))");
 e.replace("   drawFallingTree(ctx,node,X(x),Y(y)", "   if(fogShown(cam.mist,x,y,2))drawFallingTree(ctx,node,X(x),Y(y)");
 e.replace("if(explored(p,tile.x,tile.y)){", "if(fogShown(cam.mist,tile.x,tile.y,2)&&explored(p,tile.x,tile.y)){");
 e.replace("const visible=o=>o.x>x0&&o.x<x1&&o.y>y0&&o.y<y1&&explored(p,o.x,o.y);", "const visible=o=>o.x>x0&&o.x<x1&&o.y>y0&&o.y<y1&&fogShown(cam.mist,o.x,o.y,2)&&explored(p,o.x,o.y);");
 e.replace("...Object.values(s.players)].map(o=>({...o,...units.get(o.id)}))", "...Object.values(s.players)].filter(o=>fogShown(cam.mist,o.x,o.y,4)).map(o=>({...o,...units.get(o.id)}))");
 e.replace(" if(selection?.x!=null){", " if(selection?.x!=null&&visible(selection)){");
 e.replace("  if(!explored(p,x,y))return;\n  const px=X(x)", "  if(!visible({x,y}))return;\n  const px=X(x)");
 e.replace("  }else if(explored(p,shot.x,shot.y))dot", "  }else if(visible(shot))dot");
 e.replace("  if(!explored(p,f.tx,f.ty)||combatTime", "  if(!visible({x:f.tx,y:f.ty})||combatTime");
 e.replace("Math.max(1,z*.05));\n }\n}", "Math.max(1,z*.05));\n }\n drawClassicMist(ctx,cam,atlas,time);\n}");
 return importFog('fogShown,fogStamp',e.read());
}
export function addFogToRelief(input){
 const e=editor(input);
 e.replace(" const lensGLSL=`", ` const mistGLSL=\`
 varying mediump vec2 mistOffset;
 uniform highp vec4 worldMist;
 uniform mediump float fogRoll;
 vec3 distanceMist(vec3 color){
  if(worldMist.w<=0.)return color;
  float ripple=.7*sin(dot(mistOffset,vec2(.16,.09))+fogRoll);
  return mix(color,vec3(.43,.53,.55),smoothstep(worldMist.z+ripple,worldMist.w,length(mistOffset))*.96);
 }\`;
 const lensGLSL=\`
 uniform highp vec4 worldMist;
 varying mediump vec2 mistOffset;`);
 // Inactive at strategic zoom; in both terrain and fluid shaders only
 // pixels belonging to drawn, explored geometry can receive distance mist.
 e.replace("void main(){gl_Position=projectRealm(pos-eye);shade=color*ambient;}", "void main(){gl_Position=projectRealm(pos-eye);shade=color*ambient;mistOffset=pos.xy-worldMist.xy;}");
 e.replace(" void main(){gl_FragColor=vec4(mix(shade,fogSky,smoothstep(16.,35.,horizon)*.91),1.);}", " ${mistGLSL}\n void main(){gl_FragColor=vec4(distanceMist(mix(shade,fogSky,smoothstep(16.,35.,horizon)*.91)),1.);}");
 e.replace("  gl_Position=projectRealm(v);", "  gl_Position=projectRealm(v);mistOffset=surface.xy-worldMist.xy;");
 e.replace(" float band(float a,float l,float h){", " ${mistGLSL}\n float band(float a,float l,float h){");
 e.replace("  gl_FragColor=vec4(color,fill);", "  gl_FragColor=vec4(distanceMist(color),fill);");
 e.replace("['perspective','look','fogSky'].map", "['perspective','look','fogSky','worldMist','fogRoll'].map");
 e.replace(" const setLens=(i,b,cam,sky)=>{\n  const [perspective,look,fog]=lenses[i];", " const setLens=(i,b,cam,sky,time)=>{\n  const [perspective,look,fog,mist,roll]=lenses[i],f=cam.mist;\n  gl.uniform4f(mist,f?.x??0,f?.y??0,f?.inner??0,f?.outer??0);gl.uniform1f(roll,(time*.38)%6.2831853);");
 e.replace("setLens(0,basis,cam,sky);", "setLens(0,basis,cam,sky,time);");
 e.replace("setLens(1,basis,cam,sky);", "setLens(1,basis,cam,sky,time);");
 e.replace("function projectPolygons(mesh){", "function projectPolygons(mesh,mist=null){");
 e.replace("  const layer=mesh.layers[k/18]??2,n=(offset,j)=>Math.round(Math.max(0,Math.min(1,m[k+offset+j]))*255);", `  const layer=mesh.layers[k/18]??2;
  const tint=mist?[0,6,12].map(o=>tintFog(mist,m[k+o],m[k+o+1],m[k+o+3],m[k+o+4],m[k+o+5])):null;
  const n=(offset,j)=>Math.round(Math.max(0,Math.min(1,tint?tint[offset/6][j-3]:m[k+offset+j]))*255);`);
 e.replace("let still=[],rawStill=null,wet=[]", "let still=[],rawStill=null,staticMist=null,wet=[]");
 e.replace("setTerrain:m=>{rawStill=m;still=projectPolygons(m);", "setTerrain:(m,mist)=>{rawStill=m;staticMist=mist;still=projectPolygons(m,staticMist);");
 e.replace("waters.set(id,projectPolygons(m));", "waters.set(id,projectPolygons(m,staticMist));");
 e.replace("const live=projectPolygons(scene),moving", "const live=projectPolygons(scene,cam.mist),moving");
 e.replace("   const rgb=[3,4,5].map((k,n)=>Math.round(Math.min(1,(values[i+k]+values[i+k+6]+values[i+k+12])/3*light*(1-night*[.37,.28,.13][n]))*255));",
  "   const shade=[3,4,5].map((k,n)=>(values[i+k]+values[i+k+6]+values[i+k+12])/3*light*(1-night*[.37,.28,.13][n]));\n   const rgb=tintFog(cam.mist,(values[i]+values[i+6]+values[i+12])/3,(values[i+1]+values[i+7]+values[i+13])/3,...shade).map(c=>Math.round(Math.max(0,Math.min(1,c))*255));");

 e.replace("  const t=terrain(s,x,y),v=hash(s.seed,x,y,82);\n  const material=voxelType(s,x,y);\n  terrainCells.push({x,y});", `  terrainCells.push({x,y});
  if(!fogShown(cam.mist,x+.5,y+.5,6,true))continue;
  const t=terrain(s,x,y),v=hash(s.seed,x,y,82),material=voxelType(s,x,y);`);
 e.replace("  const sampled=(id)=>{const [x,y]=id.split(',').map(Number);\n    return Math.abs(x-region.x)<=region.r+1&&Math.abs(y-region.y)<=region.r+1;};", "  const sampled=(id)=>{const [x,y]=id.split(',').map(Number);\n    return Math.abs(x-region.x)<=region.r+1&&Math.abs(y-region.y)<=region.r+1&&fogShown(region.mist,x+.5,y+.5,11,true);};");
 e.replace("   for(const b of queue){\n    const existing=packets.get(b);", `   for(const b of queue){
    const existing=packets.get(b);
    const [bx,by]=b.split(',').map(Number).map(v=>v*WATER_BATCH);
    const f=region.mist;
    if(f&&!fogRectangle({...f,x:f.sx,y:f.sy,outer:f.outer+8},bx,by,bx+WATER_BATCH,by+WATER_BATCH)){
     packets.delete(b);active.delete(b);uploaded.delete(b);
     backend.setWater(b,null);backend.setFluid?.(b,null);
     if(snowDrawn.delete(b))backend.setWater(b+'/snow',null);
     continue;
    }`);
 e.replace("const region={x:rx,y:ry,r:cam.fp?", "const region={x:rx,y:ry,mist:cam.mist,r:cam.fp?");
 e.replace("  const key=[s.seed,rx,ry,region.r", "  const key=[fogStamp(cam.mist),s.seed,rx,ry,region.r");
 e.replace("backend.setTerrain(land.model);falls=land.falls;", "backend.setTerrain(land.model,cam.mist?{...cam.mist,x:cam.mist.sx,y:cam.mist.sy}:null);falls=land.falls;\n   canvas.dataset.terrainVertices=String(land.model.values.length/6);");
 e.replace("   if(!explored(p,o.x,o.y))return false;", "   if(!fogShown(cam.mist,o.x,o.y,2)||!explored(p,o.x,o.y))return false;");
 e.replace("   const o={...item,...units.get(item.id)};", "   if(!fogShown(cam.mist,item.x,item.y,4))continue;\n   const o={...item,...units.get(item.id)};");
 e.replace("  if(selection?.x!=null){", "  if(selection?.x!=null&&visible(selection)){");
 e.replace("   if(!same(f)||!explored(p,f.tx,f.ty)||combatTime", "   if(!same(f)||!visible({x:f.tx,y:f.ty})||combatTime");
 return importFog('fogShown,fogStamp,fogRectangle,tintFog',e.read());
}
export function addBackgroundIndexes(input){
 const e=editor(input);
 e.replace(" const npcs=Object.values(s.people);\n for(const b of buildingsOf(s,'flag')){\n  const t=b.generated&&Object.values(s.director?.towns??{}).find(t=>t.flag===b.id);", ` const npcs=Object.values(s.people);
 let townsByFlag=null,roadsByFlag=null,residentsByFlag=null;
 const townFor=flag=>{
  if(!townsByFlag){
   townsByFlag=new Map();
   for(const t of Object.values(s.director?.towns??{}))if(!townsByFlag.has(t.flag))townsByFlag.set(t.flag,t);
  }
  return townsByFlag.get(flag);
 };
 const vacantRoad=flag=>{
  if(!roadsByFlag){
   roadsByFlag=new Map();
   for(const r of Object.values(s.roadJobs)){
    if(!roadsByFlag.has(r.flag))roadsByFlag.set(r.flag,[]);
    roadsByFlag.get(r.flag).push(r);
   }
  }
  return roadsByFlag.get(flag)?.find(r=>!r.worker&&r.phase!=='complete');
 };
 const countResidents=flag=>{
  if(!residentsByFlag){
   residentsByFlag=new Map();
   for(const n of npcs)if(n.home||n.mode==='visiting')residentsByFlag.set(n.flag,(residentsByFlag.get(n.flag)??0)+1);
  }
  return residentsByFlag.get(flag)??0;
 };
 for(const b of buildingsOf(s,'flag')){
  if(!option(s,'visitorRate')||(b.nextVisitor??0)>s.time)continue;
  const t=b.generated&&townFor(b.id);`);
 e.replace("  if(!option(s,'visitorRate')||(b.nextVisitor??0)>s.time)continue;\n  const rooms=", "  const rooms=");
 e.replace("  const residents=npcs.filter(n=>n.flag===b.id&&(n.home||n.mode==='visiting')).length;", "  const residents=countResidents(b.id);");
 const query="Object.values(s.roadJobs).find(r=>r.flag===n.flag&&!r.worker&&r.phase!=='complete')";
 e.replace(query,"vacantRoad(n.flag)");
 e.replace(query,"vacantRoad(n.flag)");
 return e.read();
}
