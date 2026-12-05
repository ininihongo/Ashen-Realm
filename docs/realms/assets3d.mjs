import {humanAppearance,appearancePalette} from './appearance.mjs';
import {TAVERN_COTS} from './architecture.mjs';
import {REALM_FLORA} from './world.mjs';
import {wildType,oozeMass,oozeTint} from './wildlife.mjs';
import {architectureStyle,architectureBounds,architectureOutline,entranceSign,residenceLayout} from './architecture.mjs';
// Original, dependency-free low-poly meshes. X/Y are the terrain plane, H is up.
const tau=Math.PI*2;
const rings=Array.from({length:13},(_,n)=>Array.from({length:n},(_,i)=>[Math.cos(tau*i/n),Math.sin(tau*i/n)]));
const minmax=(x,a,b)=>Math.min(b,Math.max(a,x));
const ratio=(mix,a,b)=>a+(b-a)*minmax(mix,0,1);
const palettes={
 spring:['#416849','#659554','#99b96b','#f3a6a1'],
 summer:['#395b38','#547e46','#779c51','#df7660'],
 fall:['#67432d','#ac6d3b','#d1a35c','#df8c54'],
 winter:['#405f55','#57756c','#88a09a','#a8b49a']
};
const cloth=['#9f5a43','#517874','#ad7947','#697e47','#795f8a','#525f8b','#9b6260'];
const linen=['#b69a76','#d8b67d','#d5c5a1','#b98e77','#a5af92'];
const skin=['#d3a277','#8b593b','#e3b78d','#ab7954','#bb8463'];
const hair=['#433025','#6a4637','#a87b49','#322c2a','#c6b899'];
const rockColors=['#707771','#838780','#9b9c89'];
const colorInt=s=>parseInt(s.slice(1),16);
const mixColor=(a,b,t)=>{
 const c=colorInt(a),d=colorInt(b);let out='#';
 for(const j of [16,8,0])out+=Math.round(ratio(t,(c>>j)&255,(d>>j)&255)).toString(16).padStart(2,'0');
 return out;
};
const shade=(a,t)=>t>=0?mixColor(a,'#fff5d9',t):mixColor(a,'#1e2732',-t);
const phase=(s,i)=>{const a=Math.sin((s+.37)*337.729+i*178.673)*43587.63;return a-Math.floor(a);};
const lists=Object.values(palettes);
function palette(c){
 const a=lists[c?.index]??lists[0],b=lists[c?.blendTo]??a;
 return c?.blend?a.map((a,i)=>mixColor(a,b[i],c.blend)):a;
}
function prism(mesh,x,y,h,rx,ry,rx2,ry2,height,col,n=6,yaw=0,topCol=col,leanX=0,leanY=0){
 const ca=Math.cos(yaw),sa=Math.sin(yaw),r=rings[n];
 const lo=r.map(([c,s])=>[x+c*rx*ca-s*ry*sa,y+c*rx*sa+s*ry*ca,h]);
 const hi=r.map(([c,s])=>[x+leanX+c*rx2*ca-s*ry2*sa,y+leanY+c*rx2*sa+s*ry2*ca,h+height]);
 for(let i=0;i<n;i++){
  const j=(i+1)%n,ink=shade(col,i%3===0?-.08:i%3===1?.03:0);
  if(rx2||ry2)mesh.quad(lo[i],lo[j],hi[j],hi[i],ink);else mesh.tri(lo[i],lo[j],hi[i],ink);
  if(rx2||ry2)mesh.tri([x+leanX,y+leanY,h+height],hi[i],hi[j],topCol);
 }
}
function jewel(mesh,x,y,h,rx,ry,height,col,n=6,yaw=0,offset=.45){
 const ca=Math.cos(yaw),sa=Math.sin(yaw);
 const belt=rings[n].map(([c,s])=>[x+c*rx*ca-s*ry*sa,y+c*rx*sa+s*ry*ca,h+height*offset]);
 const tip=[x+rx*.13,y-ry*.05,h+height],floor=[x,y,h];
 for(let i=0;i<n;i++){
  const j=(i+1)%n;
  mesh.tri(belt[i],belt[j],tip,shade(col,i%3===1?.06:i%3===2?-.10:0));
  mesh.tri(belt[j],belt[i],floor,shade(col,-.14));
 }
}
function localBoxes(mesh,x,y,h,yaw){
 const cs=Math.cos(yaw),sn=Math.sin(yaw);
 return (a,b,z,w,d,t,col,turn=0)=>mesh.box(x+a*cs-b*sn,y+a*sn+b*cs,h+z,w,d,t,col,yaw+turn);
}
export const TREE_FALL_SECONDS=1.4;
export function resourceVisualScale(node){
 const cap=node?.cap;
 return Number.isFinite(cap)&&cap>0?minmax(cap<=11?.61+.067*cap:1.347+Math.log2(cap/11)*.13,.68,1.62):1;
}
export function treeFallPose(node,time,variation=.5){
 if(node?.kind!=='stump'||!Number.isFinite(node.fellAt))return null;
 const age=time-node.fellAt;
 if(!Number.isFinite(age)||age>=TREE_FALL_SECONDS)return null;
 const step=minmax(age/1.06,0,1),angle=(Math.PI/2-.045)*step*step;
 const x=node.fallX,y=node.fallY;
 const bearing=Number.isFinite(x)&&Number.isFinite(y)&&(x||y)?Math.atan2(y,x):tau*variation;
 return {angle,x:Math.cos(bearing),y:Math.sin(bearing),opacity:minmax((TREE_FALL_SECONDS-age)/.31,0,1)};
}
export function addFallingTreeModel(mesh,node,x,y,h,variation,climate,time){
 const pose=treeFallPose(node,time,variation);
 if(!pose||pose.opacity<=0)return;
 const {angle,x:dx,y:dy,opacity}=pose,c=Math.cos(angle),s=Math.sin(angle),k=resourceVisualScale(node);
 const swivel=([a,b,z])=>{
  const u=a*dx+b*dy,v=-a*dy+b*dx,w=u*c+z*s;
  // The settled canopy contracts into the cut tile on the opaque GPU path.
  return [x+(dx*w-dy*v)*opacity,y+(dy*w+dx*v)*opacity,Math.max(h+.045,h+.24+(z*c-u*s)*opacity)];
 };
 const tree={
  tri(a,b,d,color){mesh.tri(swivel(a),swivel(b),swivel(d),color,opacity);},
  quad(a,b,d,e,color){this.tri(a,b,d,color);this.tri(a,d,e,color);}
 };
 addLandscapeModel(tree,'tree',0,0,0,variation,climate,k,REALM_FLORA[node.species]);
}
export function addLandscapeModel(mesh,kind,x,y,h,variation=.5,climate,sizeScale=1,plant=null,hasFruit=true){
 if(kind==='grass'){
  const color=palette(climate),a=variation*tau,blades=5;
  for(let i=0;i<blades;i++){
   const phaseA=a+i*2.39996,sx=Math.cos(phaseA),sy=Math.sin(phaseA),ample=(.08+phase(variation,i)*.10)*sizeScale;
   const xx=x+sx*ample*.65,yy=y+sy*ample*.65,w=(.018+i%2*.009)*sizeScale;
   const z=(.18+phase(variation,i+8)*.19)*sizeScale;
   mesh.tri([xx-sy*w,yy+sx*w,h+.012],[xx+sy*w,yy-sx*w,h+.012],[xx+sx*ample,yy+sy*ample,h+z],i%2?color[0]:color[1]);
  }
  return;
 }

 if(!kind||kind==='clear')return;
 const q=palette(climate),r=variation,snow=minmax(climate?.snowCover??0,0,1),angle=r*tau;
 if(kind==='spring'){
  prism(mesh,x,y,h,.34,.29,.29,.24,.07,'#687873',8,angle,'#526e6a');
  prism(mesh,x,y,h+.064,.25,.20,.25,.20,.018,'#4f979c',8,angle,'#75bec2');
  jewel(mesh,x-.16,y+.11,h+.05,.083,.071,.10,'#8f9b8e',5,angle);
  return;
 }
 if(kind==='stone'||kind==='rock'){
  const a=rockColors[Math.floor(r*3)%3],k=(.82+r*.34)*sizeScale;
  jewel(mesh,x-.06,y+.015,h,.29*k,.22*k,.51*k,a,7,angle);
  jewel(mesh,x+.21*k,y+.085*k,h,.14*k,.15*k,.25*k,shade(a,-.12),5,angle+.6);
  if(snow>.32)jewel(mesh,x-.07,y+.005,h+.30*k,.21*k,.16*k,.16*k,mixColor(a,'#edf3ed',snow),6,angle);
  return;
 }
 if(kind==='stump'){
  prism(mesh,x,y,h,.21*sizeScale,.18*sizeScale,.13*sizeScale,.12*sizeScale,.25,'#725337',8,angle,'#bf9865');
  prism(mesh,x,y,h+.251,.082*sizeScale,.073*sizeScale,.082*sizeScale,.073*sizeScale,.006,'#705033',8,angle,'#a78158');
  return;
 }
 if(kind==='bush'){
  const bushHeight=plant?.form==='low'?.64:plant?.form==='upright'?1.48:plant?.form==='canes'?1.25:1;
  for(let i=0;i<3;i++){
   const a=angle+i*tau/3,dx=Math.cos(a)*.17*sizeScale,dy=Math.sin(a)*.13*sizeScale,z=(.31+phase(r,i)*.19)*sizeScale*bushHeight;
   if(bushHeight>1.15)prism(mesh,x+dx*.6,y+dy*.6,h,.019,.017,.013,.013,z*.67,'#766744',5,a);
   jewel(mesh,x+dx,y+dy,h,.22*sizeScale,.18*sizeScale,z,mixColor(i%2?q[1]:q[0],'#dce9e4',snow*.33),6,a);
   const berries=climate?.index===3&&snow>.38?1:2;
   for(let b=0;b<(hasFruit?berries:0);b++)jewel(mesh,x+dx+.12*Math.cos(a+b),y+dy+.115*Math.sin(a+b),h+z*(.57+b*.13),.032,.031,.056,plant?.berry??q[3],5,a+b);
  }
  return;
 }
 if(kind==='sapling'){
  prism(mesh,x,y,h,.043,.043,.026,.026,.44,'#745239',5,angle);
  jewel(mesh,x,y,h+.25,.15,.13,.42,q[1],6,angle);
  return;
 }
 if(kind==='tree'){
  const size=(.82+r*.32)*sizeScale*(plant?.scale??1);
  // Three recognizable silhouettes: spruce, round oak, and narrow birch.
  if(plant?plant.shape==='cone':r<.34){
   prism(mesh,x,y,h,.105,.10,.067,.063,1.33*size,'#71545e',6,angle);
   const evergreen=plant?['#365947','#476c51','#547f60']:q;
   for(let n=0;n<3;n++){
    const a=h+size*(.56+n*.39),radius=size*(.56-.13*n);
    prism(mesh,x,y,a,radius,radius*.88,.035,.034,size*.70,mixColor(evergreen[n%2],'#ddebe8',snow*(.10+.12*n)),7,angle+n*.39);
    if(snow>.30)prism(mesh,x,y,a+size*.27,radius*.69,radius*.61,.016,.014,size*.45,mixColor(evergreen[2],'#e9f1ed',snow*.89),7,angle+n*.39+.04);
   }
  }else if(plant?['round','droop'].includes(plant.shape):r<.76){
   prism(mesh,x,y,h,.13,.104,.082,.072,1.02*size,plant?.bark??'#6d4e37',7,angle,'#9e7653',.045,-.035);
   const droop=plant?.shape==='droop';
   const a=droop?[[0,0,.48,.98],[.36,.08,.27,.85],[-.34,-.13,.28,.83],[.02,.30,.29,.85]]:[[0,0,.51,1.03],[.30,.08,.37,.72],[-.23,-.13,.36,.77],[.02,.26,.28,.62]];
   for(let i=0;i<a.length;i++){
    const [dx,dy,rad,tall]=a[i],cx=x+dx*size,cy=y+dy*size;
    jewel(mesh,cx,cy,h+size*((droop&&i ? .22 : .61)+(i===0?.14:0)),rad*size,rad*.84*size,tall*size,mixColor(q[i%3],'#e5ede3',snow*.36),7,angle+i*.61);
   }
  }else{
   prism(mesh,x,y,h,.077,.071,.046,.045,size*1.30,plant?.bark??'#c6b292',6,angle,'#e0cfad',-.075,.019);
   for(let i=0;i<3;i++)prism(mesh,x-i*.017,y+.017,h+.24+i*.26,.077-i*.009,.07-i*.007,.074-i*.009,.067-i*.007,.033,'#6d5d4b',6,angle);
   for(let i=0;i<3;i++)jewel(mesh,x+Math.cos(angle+i*2.1)*size*.21,y+Math.sin(angle+i*2.1)*size*.15,h+size*(.68+i*.26),size*(.29-i*.026),size*.24,size*.67,mixColor(q[(i+1)%3],'#e7efed',snow*.49),6,angle+i);
  }
 }
}
function idNumber(v){
 let n=2166136261;
 for(const a of String(v??''))n=Math.imul(n^a.charCodeAt(0),16777619);
 return n>>>0;
}
function actorForward(o){if(Number.isFinite(o.aimX)&&Number.isFinite(o.aimY)&&(o.aimX||o.aimY))return Math.atan2(o.aimY,o.aimX);return o.face<0?Math.PI:0;}
// A player swing is authored in body space. NPC tells retain their aim.
export function meleeVisualHeading(o,cue){return o.role?actorForward(o):Math.atan2(cue.y,cue.x);}
// Sample the sweep and recovery at 2x speed, anchored to the server's
// impact/release time. No hitboxes, missiles, cooldowns or world time move.
export function attackAnimationClock(cue,time){
 if(!cue||!(cue.kind==='melee'||cue.kind==='ranged'||cue.kind==='magic'))return time;
 const anchor=cue.hitAt??cue.impact;
 if(cue.kind==='melee'&&cue.hitAt!=null&&cue.impact>cue.start){
  // The 2x sweep is still centred on the hit. Fill its former dead
  // time with visible preparation starting on the first input frame.
  const cutStart=(cue.impact+anchor)*.5;
  if(time<cutStart)return cue.start+(time-cue.start)*(cue.impact-cue.start)/(cutStart-cue.start);
 }
 return anchor+(time-anchor)*2;
}
function addBeastModel(mesh,o,h,spec,time,combatTime){
 const x=o.x,y=o.y,yaw=actorForward(o),c=Math.cos(yaw),s=Math.sin(yaw);
 const at=(a,b)=>[x+c*a-s*b,y+s*a+c*b];
 const box=(a,b,z,w,d,t,color)=>{const q=at(a,b);mesh.box(...q,h+z,w,d,t,color,yaw);};
 const gem=(a,b,z,w,d,t,color,n=7)=>{const q=at(a,b);jewel(mesh,...q,h+z,w,d,t,color,n,yaw);};
 const limb=(a,b,z,w,d,t,color)=>{const q=at(a,b);prism(mesh,...q,h+z,w,d,w*.63,d*.70,t,color,5,yaw);};
 const color=spec.shape==='ooze'?oozeTint(spec.color,o):spec.color,light=spec.accent,shadow=shade(color,-.23),gait=Math.sin(o.gait??time*14)*(o.stride??0)*.10;
 if(o.dead||o.hp<=0){gem(0,0,0,.38,.25,.12,shadow);return;}
 const cue=o.presentation?o.presentation.cue:o.combatCue,clock=attackAnimationClock(cue,o.presentation?.time??combatTime);
 const start=cue?.hitAt!=null?cue.impact:cue?.start;
 const snap=cue&&clock>=start&&clock<(cue.contactEnd??0)? .12*Math.sin(Math.PI*minmax((clock-start)/(cue.contactEnd-start),0,1)):0;
 const eye=(a,b,z)=>box(a,b,z,.039,.033,.025,'#ffe09d');
 if(spec.shape==='ooze'){
  const k=oozeMass(o),wobble=.04*Math.sin(1.6*time+idNumber(o.id)%17);
  const spit=cue?.kind==='ranged'&&clock>=cue.start&&clock<=cue.end;
  const brace=spit?.08*Math.sin(Math.PI*minmax((clock-cue.start)/(cue.end-cue.start),0,1)):0;
  const gel=(a,b,z,w,d,t,hue,n)=>gem(a*k,b*k,z*k,w*k,d*k,t*k,hue,n);
  gel(.12+snap,0,0,.31+brace,.32,.31+wobble-brace*.32,color,7);
  gel(-.21,0,0,.30,.25,.15-wobble,shadow,6);
  for(const d of [-1,1])eye(.26*k,d*.099*k,.149*k);
  gel(-.05,0,.17,.075,.09,.10,light,5);return;
 }
 if(spec.shape==='spider'){
  gem(-.144,0,.16,.31,.29,.39,color);gem(.195+snap,0,.14,.17,.16,.22,shadow);
  for(const d of [-1,1])for(let i=0;i<4;i++){
   const b=d*(.39+.045*(i===1||i===2)),u=(i-1.6)*.18+gait*(i%2?1:-1);
   limb(u,b,.017,.032,.036,.22,shadow);
   box(u,d*.26,.205,.059,.26,.05,color);
   eye(.315,d*(.046+i*.027),.257);
  }
  gem(-.2,0,.45,.076,.13,.05,light,5);return;
 }
 if(spec.shape==='shell'){
  gem(-.046,0,.07,.43,.34,.50,color,8);gem(.19,0,.19,.32,.27,.31,shadow,7);
  for(const d of [-1,1])for(let i=0;i<3;i++)limb((i-1)*.18+gait*(i%2?1:-1),d*.29,0,.057,.05,.145,shadow);
  box(.39+snap,0,.11,.21,.24,.10,light);
  for(const d of [-1,1]){gem(.52+snap,d*.18,.10,.13,.095,.12,color,5);eye(.40,d*.084,.204);}
  return;
 }
 const tusk=spec.shape==='tusk',stinger=spec.shape==='stinger',raptor=spec.shape==='raptor';
 const tall=raptor?.67:tusk?.50:stinger?.63:.48,span=stinger?.56:tusk?.46:raptor?.30:.40;
 gem(-.07,0,tall*.46,span,tusk?.28:.22,tall*.64,color,7);
 const feet=raptor?[-.12]:[-.28,.18];
 for(const d of [-1,1])for(const fore of feet){
  limb(fore+d*gait*(fore<0?-1:1),d*(tusk?.17:.14),0,.054,.061,tall*.64,shadow);
  box(fore+.038+d*gait*(fore<0?-1:1),d*.15,0,.12,.11,.047,shadow);
 }
 const z=tall*.91+(raptor?.05:0);
 if(raptor){gem(.17,0,tall*.63,.16,.12,.38,color,6);gem(-.50,0,tall*.54,.34,.061,.13,shadow,5);}
 gem(.30+snap,0,z-.15,raptor?.16:.21,tusk?.16:.145,.28,light,6);
 box(.47+snap,0,z-.075,.18,.15,.098,tusk?color:shadow);
 for(const d of [-1,1]){
  eye(.423+snap,d*.097,z+.02);
  if(tusk)gem(.52+snap,d*.107,z-.12,.09,.034,.13,'#ead3a1',4);
  else if(!raptor)gem(.235,d*.108,z+.075,.047,.059,.142,color,4);
 }
 if(stinger){
  for(let i=0;i<5;i++)gem(-.41-.13*Math.sin(i*.51),0,.33+i*.105,.115-i*.01,.085-i*.009,.19,color,5);
  gem(-.48,0,.84,.106,.052,.105,light,5);
 }else if(!raptor)gem(-.48,0,tall*.68,.18,.05,.16,shadow,5);
}
// Jaw width, temple width, face length, and cheek height. The same
// proportions drive the 3D actor and the classic-map avatar.
const heads={
 oval:[.88,1,1.03,.99],round:[1.01,1.08,.91,.94],square:[1.14,1.04,.95,.96],
 long:[.93,.91,1.12,1.07],heart:[.72,1.08,1.01,.99],angular:[1.02,.94,1.05,1.04]
};
export function humanHeadShape(look){return Object.hasOwn(heads,look.head)?heads[look.head]:heads.oval;}
// Motion interpolation builds fresh actor objects every frame. Keep stable
// cosmetic identity by actor rather than recalculating seeded options on
// every graphics pass. A changed save record replaces the cache entry.
const humanVisualCache=new Map();
export function humanVisual(o,seed=0){
 const id=o.familyIdentity??o.id??o.name;
 if(id==null){const look=humanAppearance(o,seed);return {look,visual:appearancePalette(look)};}
 const key=seed+'/'+id+'/'+(o.role?o.life??0:'resident');
 const prev=humanVisualCache.get(key);
 if(prev&&prev.source===o.appearance&&prev.gender===o.gender)return prev;
 const look=humanAppearance(o,seed);
 const next={source:o.appearance,gender:o.gender,look,visual:appearancePalette(look)};
 if(humanVisualCache.size>=2048)humanVisualCache.delete(humanVisualCache.keys().next().value);
 humanVisualCache.set(key,next);
 return next;
}
export function actorVisualHeight(o,seed=0){
 if(o.creature||o.dead)return 1;
 return (o.child?.66:1)*humanVisual(o,seed).visual.height;
}
function humanHair(joint,box,style,tone,lean,width,cap,n,detail){
 if(style==='bald')return;
 const shadow=shade(tone,-.14),highlight=shade(tone,.15);
 const band=(a,b,z,x,y,w,d,h,c=tone,k=7)=>joint(a*width,b+lean,z+n,x,y*width,w,d*width,h,c,k);
 const tuft=(a,b,z,w,d,h,c=tone,turn=0)=>box(a*width,b+lean,z+n,w*width,d,h,c,turn);
 if(style==='cropped'){
  band(0,0,.914,.106*cap,.103,.075*cap,.072,.046,tone,detail?7:5);tuft(0,-.067,.866,.139,.050,.069,shadow);return;
 }
 if(!detail){
  // Keep the bulk/outline from each style; merge the small braids, coils and
  // locks into a few solid forms that are still legible at distant scale.
  const top=style==='crest'?.118:style==='undercut'?.086:style==='curly'?.078:.069;
  band(0,-.012,.914,.109*cap,style==='undercut'?.095:.109,.075*cap,.074,top,tone,5);
  if(style==='braid'||style==='ponytail'){
   const braid=style==='braid';
   tuft(braid?-.063:.006,-.129,braid?.68:.73,.069,.088,braid?.24:.19,shadow,braid?.16:0);
  }else if(style==='shoulder'||style==='locks'){
   for(const d of [-1,1])tuft(d*.088,-.054,.72,style==='locks'?.075:.061,.144,.21,shadow,d*.13);
  }else if(style==='bun')band(0,-.091,.930,.058,.059,.041,.041,.085,highlight,5);
  else if(style==='sidepart'||style==='swept')
   tuft(style==='sidepart'?.042:-.045,.055,.928,.13,.104,.056,highlight,style==='sidepart'?.26:-.26);
  else tuft(0,-.069,.843,.153,.064,.080,shadow);
  return;
 }
 const crown=.069+(style==='crest'?.025:style==='curly'?.012:0);
 band(0,-.012,.911,.109*cap,style==='undercut'?.095:.109,.075*cap,.074,crown,tone,8);
 if(style==='sidepart'||style==='swept'){
  const sign=style==='sidepart'?1:-1;
  tuft(sign*.047,.071,.927,style==='sidepart'?.119:.133,.093,.054,highlight,sign*.26);
  tuft(-sign*.047,-.004,.877,.052,.145,.082,shadow,-sign*.14);
  tuft(0,-.069,.870,.157,.064,.057,tone);
 }else if(style==='curly'){
  for(let i=0;i<7;i++){
   const phi=i*tau/7,a=Math.sin(phi)*.082,b=Math.cos(phi)*.075;
   band(a,b,i%2?.904:.922,.034,.035,.023,.022,.056,i%3?highlight:shadow,5);
  }
  tuft(0,-.073,.843,.152,.064,.078,tone);
 }else if(style==='undercut'||style==='crest'){
  const lofty=style==='crest';
  for(let i=0;i<(lofty?4:3);i++)band(lofty?.008:.027,.064-i*.052,.945,.035,.043,.022,.019,lofty?.087:(.055-i*.007),i%2?tone:highlight,5);
  for(const d of [-1,1])tuft(d*.080,-.030,.882,.025,.094,.047,shadow);
 }else if(style==='bun'){
  tuft(0,-.074,.861,.145,.061,.066,shadow);
  band(0,-.091,.930,.061,.062,.039,.039,.087,highlight,7);
  tuft(0,-.113,.942,.060,.044,.027,shadow);
 }else if(style==='ponytail'||style==='braid'){
  const braided=style==='braid',a=braided?-.062:.005;
  tuft(0,-.073,.843,.155,.062,.087,shadow);
  for(let i=0;i<(braided?5:4);i++){
   const side=a+(braided?(i%2?.017:-.017):0),behind=-.105-i*.015;
   band(side,behind,.873-i*.048,.046-i*.004,.050-i*.005,.030-i*.003,.037-i*.004,.058,i%2?highlight:tone,6);
  }
  tuft(a,-.103,.893,.053,.033,.029,'#bd8754');
 }else if(style==='shoulder'||style==='locks'){
  const locks=style==='locks';
  for(const d of [-1,1]){
   tuft(d*.079,-.039,.759,.062,.134,.172,shadow,d*.16);
   for(let i=0;i<(locks?3:2);i++){
    const a=d*(.072+i*.017);
    band(a,-.058+i*.025,.718+i*.027,.031,.034,.022,.027,.133,i%2?highlight:tone,locks?5:6);
   }
  }
  tuft(0,-.081,.766,.133,.063,.148,shadow);
 }else tuft(0,-.077,.852,.153,.055,.075,shadow);
}
export function addActorModel(mesh,o,h,time=0,combatTime=time,seed=0,detail=true){
 const beast=wildType(o);if(beast){addBeastModel(mesh,o,h,beast,time,combatTime);return;}
 const x=o.x,y=o.y,num=idNumber(o.succeededAdvisor??(o.life?(o.id+':life:'+o.life):o.id??o.name)),yaw=actorForward(o);
 const sideX=-Math.sin(yaw),sideY=Math.cos(yaw),faceX=Math.cos(yaw),faceY=Math.sin(yaw);
 const role=o.role,monster=!!o.creature||!!o.dead,watch=!!(o.watch||o.unit);
 const orc=o.warKind==='Orc',hob=o.warKind==='Hobgoblin';
 const ogre=monster&&(orc||!o.warKind&&(o.tier>=3||/ogre/i.test(o.creature??''))),wight=monster&&!ogre&&!o.warKind&&(o.tier===2||/wight/i.test(o.creature??''));
 const {look,visual}=!monster?humanVisual(o,seed):{};
 const skinColor=visual?.skin??skin[num%skin.length];
 const goblin=monster&&!ogre&&!wight,scale=(o.child?.66:orc?1.16:ogre?1.37:hob?1.04:goblin?.79:1)*(visual?.height??1);
 const build=visual?(o.child?.75:1)*visual.shoulder:(o.child?.75:ogre?1.23:hob?1.08:goblin?.94:.89+(num%7)*.035);
 const waist=visual?visual.waist/visual.shoulder:1,hips=waist*(look?.gender==='female'?1.06:1);
 const leather=o.armor==='leathers',robe=o.armor==='robes',plate=o.armor==='armor';
 const hue=o.ghost?'#91c2cf':o.factionColor??(monster?(orc?'#783e38':hob?'#76604f':ogre?'#786751':wight?'#565889':'#806845'):role===2?'#bd713f':role?'#428878':watch?'#49647c':cloth[num%cloth.length]),hairColor=visual?.hair??hair[(num>>>5)%hair.length];
 const sx=(a,b)=>x+sideX*a*build+faceX*b,sy=(a,b)=>y+sideY*a*build+faceY*b;
 const p=(a,b,z)=>[sx(a,b),sy(a,b),h+z*scale];
 const box=(a,b,z,w,d,t,color,turn=0)=>mesh.box(sx(a,b),sy(a,b),h+z*scale,d,w*build,t*scale,color,yaw+turn);
 const joint=(a,b,z,rx,ry,rx2,ry2,t,color,n=6)=>prism(mesh,sx(a,b),sy(a,b),h+z*scale,rx,ry*build,rx2,ry2*build,t*scale,color,n,yaw);
 if(o.rest?.settled&&o.hp>0){
  box(0,0,.21,.30,.59,.105,'#866f65');
  jewel(mesh,sx(0,-.30),sy(0,-.30),h+.24,.093,.093,.13,skinColor,6,yaw);
  return;
 }
 if(o.hp<=0||o.dead){
  box(0,0,.025,.37,.68,.115,shade(hue,-.16),.56);
  jewel(mesh,sx(0,.34),sy(0,.34),h+.01,.10,.095,.18,monster?'#8b8c62':skinColor,6,yaw);
  return;
 }
 const gait=(o.stride??0)*.048*Math.sin(o.gait??time*12),steps=[-.105*hips,.105*hips];
 const boot=monster?'#4c442f':'#494242',pants=o.armor==='armor'?'#78838e':shade(hue,-.36);
 const face=orc?'#78904e':hob?'#ae7758':ogre?'#9a9463':wight?'#c0c5bc':goblin?'#849d4f':skinColor;
 for(let i=0;i<2;i++){
  const a=steps[i],travel=i?-gait:gait;
  box(a,travel+.017,0,.119,.17,.105,boot);
  joint(a,travel*.7,.08,.067,.069,.062,.061,.31,pants,5);
 }
 const cue=o.presentation?o.presentation.cue:o.combatCue,clock=attackAnimationClock(cue,o.presentation?.time??combatTime);
 const active=cue&&clock>=cue.start-.03&&clock<cue.end;
 const guard=o.guardHeld||(o.guardUntil??0)>combatTime;
 const swing=active&&cue.kind==='melee';
 const direction=swing?meleeVisualHeading(o,cue)-yaw:0;
 const strikeEnd=swing?(cue.contactEnd??cue.impact+.125):0;
 const prepare=swing?minmax((clock-cue.start)/Math.max(.001,cue.impact-cue.start),0,1):0;
 const contact=swing?minmax((clock-cue.impact)/Math.max(.001,strikeEnd-cue.impact),0,1):0;
 const settle=swing?minmax((clock-strikeEnd)/Math.max(.001,cue.end-strikeEnd),0,1):0;
 const angle=direction+(guard?1.36:swing&&clock<cue.impact?ratio(prepare,.38,1.08):ratio(settle,ratio(contact,1.08,-1.08),.32));
 const dx=Math.sin(angle),dy=Math.cos(angle);
 const handA=swing||guard?dx*(guard?.13:.22):.282,handB=swing||guard?(guard?.30:.12+dy*.22):.032;
 const handH=guard?.58:swing?ratio(settle,ratio(contact,.66,.50),.51):.46;
 // Shift the upper body into the actual contact phase while the feet stay
 // planted. Bows and implements brace from the same cue, not a second clock.
 const bowDraw=active&&cue.kind==='ranged',casting=active&&['magic','heal','shield'].includes(cue.kind);
 const charge=(bowDraw||casting)?minmax((clock-cue.start)/Math.max(.001,cue.impact-cue.start),0,1):0;
 const lean=swing?clock<cue.impact?-.045*prepare:.12*Math.sin(contact*Math.PI*.75)*(1-settle):guard?.045:-.035*charge;
 const chestLow=plate?'#707b88':look&&leather?'#754b36':look&&robe?'#574480':hue;
 const chestTop=plate?'#9ea9ad':look&&leather?'#89634b':look&&robe?'#7865a0':shade(hue,.14);
 joint(0,lean*.42,.33,.12,.158*hips,.14,.217,.30,chestLow,7);
 joint(0,lean,.63,.14,.217,.084,.118,.10,chestTop,7);
 box(0,0,.404,.314*waist,.253,.045,'#544436');
 box(.004,.133,.403,.055,.030,.049,role?'#d5aa5c':'#8c835d');
 if(plate){
  const breast=lean*.67;
  for(let row=0;row<3;row++){
   const high=.455+row*.052,span=.136+row*.023,depth=.123+breast+row*.006;
   box(0,depth,high,span*2,.032,.040,row%2?'#9aa7ae':'#7b8d98');
   for(const sign of [-1,1])box(sign*span*.70,depth+.024,high+.012,.023,.014,.019,'#c5b18b');
  }
 }else if(leather){
  for(const a of [-1,1])box(a*.111,.132+lean*.55,.445,.063,.024,.16,a<0?'#70523d':'#866144',a*.12);
  box(0,.149+lean*.60,.529,.097,.021,.063,'#b08453');
 }else if(robe){
  if(look)joint(0,0,.13,.154,.157*hips,.125,.137*waist,.285,'#574480',8);
  for(const a of [-1,1])box(a*.052,.136+lean*.68,.46,.022,.019,.171,'#c5a565');
  jewel(mesh,sx(0,.154+lean*.72),sy(0,.154+lean*.72),h+scale*.566,.041,.030,.06,'#81c6c3',5,yaw);
 }
 const armored=plate||monster&&watch;
 for(const a of [-1,1]){
  const elbow=.226*a,relay=a*.022,travel=a*gait;
  joint(elbow,travel*.32,.46,.062,.067,.071,.082,.213,armored?'#7b8a96':look&&leather?'#704b38':look&&robe?'#655187':shade(hue,a<0?-.05:.07),5);
  if(a===1&&(guard||active)){
   const aa=(swing||guard)?handA:.22-charge*.11,bb=(swing||guard)?handB:bowDraw?.25-charge*.15:.19,hh=(swing||guard)?handH:.53+charge*.1;
   const a0=p(elbow,.02,.52),a1=p(aa,bb,hh);
   const corners=(v,side,up)=>[v[0]+sideX*side,v[1]+sideY*side,v[2]+up];
   mesh.quad(corners(a0,-.046,0),corners(a1,-.041,0),corners(a1,.041,0),corners(a0,.046,0),shade(hue,.12));
   mesh.quad(corners(a0,-.046,.035),corners(a0,-.046,-.035),corners(a1,-.041,-.03),corners(a1,-.041,.03),hue);
   joint(aa,bb,hh-.035,.055,.053,.054,.05,.075,face,5);
  }else joint(elbow+relay,travel*.80,.393,.046,.047,.046,.047,.093,face,5);
  if(armored)jewel(mesh,sx(elbow,.011),sy(elbow,.011),h+scale*.594,.085,.091*build,scale*.123,'#a7b1b8',5,yaw);
  else if(look&&leather)box(elbow,.008,.469,.127,.132,.081,'#614737',a*.11);
 }
 if(look){
  const [jaw,brow,length,cheek]=humanHeadShape(look),width=visual.face/(o.child?visual.shoulder:build);
  const rise=(length-1)*.10,cap=length*.20+.80;
  if(detail){
   joint(0,lean,.688,.060,.057*width,.066,.067*width,.088,shade(face,-.06),6);
   joint(0,.023+lean,.751,.079,.072*jaw*width,.098,.105*brow*width,.116*cheek,face,8);
   joint(0,.015+lean,.751+.116*cheek,.098,.105*brow*width,.097,.101*brow*width,.052+rise,face,8);
   joint(0,.015+lean,.803+.116*cheek+rise,.097,.101*brow*width,.065,.071*width,.044,face,8);
   box(0,.115+lean,.797+rise,.035*width,.035,.042,shade(face,.04));
   box(0,.114+lean,.788+rise,.055*width,.011,.009,shade(face,-.34));
   for(const a of [-1,1]){
    box(a*.043*width,.115+lean,.841+rise,.024*width,.023,.016,'#352a29');
    joint(a*.094*brow*width,.007+lean,.813,.029,.018*width,.021,.014*width,.042,shade(face,-.08),5);
   }
  }else{
   joint(0,lean,.688,.057,.057*width,.066,.067*width,.088,shade(face,-.06),5);
   joint(0,.019+lean,.751,.079,.072*jaw*width,.098,.105*brow*width,.116*cheek,face,5);
   joint(0,.015+lean,.751+.116*cheek,.098,.105*brow*width,.065,.071*width,.096+rise,face,5);
  }
  if(plate){
   joint(0,lean,.869+rise,.121,.120*brow*width,.118,.122*brow*width,.063,'#83949f',8);
   joint(0,lean,.932+rise,.118,.122*brow*width,.081,.084*width,.062,'#a3afb5',8);
   box(0,.126+lean,.829+rise,.166*brow*width,.038,.036,'#526674');
   box(0,.141+lean,.859+rise,.181*brow*width,.023,.020,'#b8c1c2');
  }else{
   humanHair(joint,box,look.hair,hairColor,lean,width*brow,cap,rise,detail);
   if(robe){
    for(const a of [-1,1])box(a*.113*width,-.013+lean,.812+rise,.051*width,.152,.137,'#655386',a*.15);
    joint(0,-.057+lean,.892+rise,.120,.119*brow*width,.066,.075*width,.106,'#78639c',8);
    box(0,-.072+lean,.799+rise,.170*width,.058,.130,'#5e4b83');
   }
  }
  if(plate&&o.factionColor)box(0,.156+lean*.85,.511,.104,.025,.153,o.factionColor);
 }else{
 joint(0,lean,.688,.060,.058,.066,.069,.085,shade(face,-.06),6);
 joint(0,.017+lean,.752,.091,.092,.103,.105,.153,face,8);
 joint(0,.014+lean,.905,.103,.105,.065,.072,.056,face,8);
 if(armored&&!monster){
  joint(0,0+lean,.874,.110,.115,.111,.117,.061,'#83949f',8);
  joint(0,0+lean,.935,.111,.117,.081,.084,.065,'#9caab1',8);
  box(0,.118+lean,.829,.145,.036,.041,'#526674');
  if(o.factionColor)box(0,.156+lean*.85,.511,.104,.025,.153,o.factionColor);
 }else if(o.weapon==='wand'||o.weapon==='spellstaff'||wight){
  joint(0,0+lean,.885,.135,.152,.089,.105,.071,shade(hue,-.16),8);
  joint(0,0+lean,.956,.089,.105,.038,.043,.044,wight?'#797c9b':shade(hue,.08),8);
 }else{
  joint(0,0+lean,.910,.106,.105,.078,.083,.090,monster?shade(face,-.23):hairColor,8);
  box(0,-.066+lean,.842,.165,.072,.103,monster?shade(face,-.21):hairColor);
  if(!monster&&num%4===1)box(.061,-.083+lean,.755,.074,.13,.11,hairColor,-.14);
  if(!monster&&num%5===0)joint(0,.075+lean,.757,.031,.060,.04,.068,.061,shade(hairColor,.08),6);
 }
 for(const a of [-1,1])box(a*.043,.113+lean,.842,.024,.023,.019,monster?(wight?'#e5b2ec':'#e8c66c'):'#423431');
 if(goblin||ogre){
  for(const a of [-1,1])mesh.tri(p(a*.089,.01+lean,.872),p(a*.149,.005+lean,.912),p(a*.088,.058+lean,.798),face);
  if(ogre)for(const a of [-1,1])joint(a*.063,.115+lean,.777,.014,.013,.008,.008,.068,'#e6d6a8',5);
 }
 }
 if(role||o.party){
  const cape=o.factionColor??(role===2?'#a94139':role?'#377e75':'#6e8277');
  mesh.quad(p(-.14,-.112,.665),p(.14,-.112,.665),p(.175,-.171,.31),p(-.175,-.171,.31),cape);
  mesh.quad(p(-.175,-.171,.31),p(.175,-.171,.31),p(.14,-.112,.665),p(-.14,-.112,.665),shade(cape,-.07));
 }else if(!monster&&!watch){
  const apron=linen[(num>>>9)%linen.length];
  box(0,.112,.365,.218,.035,.165,apron);
  if(num%3!==0)box(-.162,.056,.36,.068,.094,.119,'#765441');
 }
 const weapon=o.weapon??o.watch?.issued??(monster?(ogre?(swing?'greatclub':'wand'):wight?'bow':'axe'):o.job?'hammer':null);
 const wood='#735136',metal='#bbc2b9',grip=[.282,.032];
 if(guard||swing){
  if(!weapon||weapon==='gauntlet'){
   if(weapon)box(handA,handB,handH-.032,.10,.108,.065,metal,-angle);
   return;
  }
  const staff=/staff|club/.test(weapon),ax=/axe|hammer/.test(weapon),len=staff?.73:ax?.50:.58;
  const blade=guard?.03:clock<cue.impact?ratio(prepare,.15,.43):ratio(settle,ratio(contact,.43,-.10),.16);
  const a=staff?-.29:-.10,z=handH+.017;
  const at=(along,side,up)=>p(handA+dx*along+dy*side,handB+dy*along-dx*side,z+up+along*blade);
  const bar=(from,to,wide,high,c)=>{
   const A=at(from,-wide,-high),B=at(from,wide,-high),C=at(to,wide,-high),D=at(to,-wide,-high);
   const E=at(from,-wide,high),F=at(from,wide,high),G=at(to,wide,high),H=at(to,-wide,high);
   mesh.quad(E,F,G,H,c);mesh.quad(B,A,E,F,shade(c,-.15));mesh.quad(A,D,H,E,shade(c,-.20));
   mesh.quad(C,B,F,G,shade(c,-.16));mesh.quad(D,C,G,H,shade(c,.10));
  };
  bar(a,staff||ax?len:.06,.024,.027,wood);
  if(ax)bar(len-.14,len+.044,.10,.045,metal);
  else if(!staff){bar(.075,len,.043,.019,metal);bar(.11,len-.065,.012,.026,'#e0dfc7');bar(.05,.093,.10,.032,'#c49b62');}
  return;
 }
 if(!weapon)return;
 if(/bow/.test(weapon)){
  const lean=active?.13:.035,gr=grip[0],b=grip[1];
  for(const k of [-1,1]){
   box(gr,b+.065,.52+k*.19,.034,.079,.12,wood);
   box(gr,b+.033,.52+k*.12,.038,.066,.13,wood);
  }
  box(gr,b-.014,.27+lean,.047,.046,.49,'#514232');
  box(gr,b-.051,.28+lean,.014,.014,.49,'#dbccaa');
 }else if(/wand|spell|staff|club/.test(weapon)){
  const wand=weapon==='wand',b=active?.19:.065,base=wand?.40:.035,height=wand?.46:.94;
  box(grip[0],b,base,.037,.042,height,wood);
  if(/wand|spell/.test(weapon))jewel(mesh,sx(grip[0],b),sy(grip[0],b),h+(base+height-.07)*scale,.056,.049,.13*scale,wight?'#bd8df1':'#7ed7b0',5,yaw);
  if(weapon==='greatclub')joint(grip[0],b,.67,.082,.089,.106,.105,.217,'#7d6041',5);
 }else{
  const b=active?.13:.068,axe=/axe|hammer/.test(weapon);
  box(grip[0],b,axe?.12:.22,.035,.038,axe?.72:.66,axe?wood:metal);
  if(axe)box(grip[0],b+.048,.711,.12,.169,.120,metal);
  else box(grip[0],b,.49,.13,.045,.036,'#c49b62');
 }
}

export function drawEntrancePlaque(ctx,sign,x,y,zoom,offset=0){
 const font=Math.max(9,Math.min(14,zoom*.31)),text=sign.label;
 ctx.save();ctx.font='700 '+font+'px system-ui';ctx.textAlign='center';
 const width=Math.max(text.length*font*.54,ctx.measureText?.(text)?.width??0)+9,height=font+5;
 const yy=y+offset;
 if(offset){
  ctx.strokeStyle='#c9a77a';ctx.lineWidth=1.35;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x,yy);ctx.stroke();
 }
 ctx.fillStyle='#34251d';ctx.fillRect(x-width*.5,yy-height*.5,width,height);
 ctx.strokeStyle='#b38e58';ctx.lineWidth=1;ctx.strokeRect(x-width*.5+.5,yy-height*.5+.5,width-1,height-1);
 ctx.textBaseline='middle';ctx.fillStyle='#f8e6be';ctx.fillText(text,x,yy+.25);ctx.restore();
}

// Furnishing locations, proportions, and height are shared between Classic and
// Relief. The door and center axis stay clear. Housing stairs have reserved
// landing strips and a separate room plan.
const furnishingSets=Object.freeze({
 gatherer:[['basket',-.67,-.48],['basket',-.40,-.55],['barrel',-.11,-.65],['shelf',-.58,.60],['bowl',.43,.66]],
 lumber:[['bench',-.52,-.57],['logs',-.58,.55],['rack',.16,-.68],['log',.41,.63]],
 mine:[['mine',-.58,.02],['cart',-.05,-.47],['ore',.42,-.58],['rack',.20,.53]],
 store:[['crate',-.61,-.57],['crate',-.50,.52],['sack',-.14,-.60],['sack',.15,-.60],['shelf',-.13,.67],['barrel',.52,.57]],
 market:[['counter',-.59,-.51],['basket',-.52,.55],['basket',-.14,.62],['sack',.13,.62],['scales',-.58,-.48,.48]],
 bank:[['counter',-.49,-.52],['scales',-.49,-.50,.48],['chest',-.60,.56],['table',.28,.59],['ledger',.29,.59,.36],['shelf',-.68,.04]],
 school:[['slate',-.79,0],['shelf',-.67,-.58],['books',-.69,.58],['desk',-.19,-.55],['desk',-.19,.55],['desk',.21,-.55],['desk',.21,.55],['bench',.61,-.55],['bench',.61,.55]],
 tavern:[['counter',.10,-.55],['barrel',.58,-.51],['hearth',-.66,0],['table',.21,.48],['bench',.57,.48],...TAVERN_COTS.map(([x,y])=>['cot',x,y])],
 smith:[['forge',-.57,-.49],['anvil',-.17,.47],['barrel',.45,-.56],['rack',.19,.63],['bench',-.64,.52]],
 builder:[['table',-.55,-.44],['ledger',-.55,-.44,.36],['cart',-.40,.48],['rack',.19,-.63],['crate',.28,.60]],
 barracks:[['cot',-.55,-.52],['cot',-.55,.55],['rack',.38,-.67],['chest',-.56,.03],['table',.18,.55]],
 range:[['target',-.74,-.35],['target',-.74,.35],['rack',.05,-.67],['bench',.30,.58],['crate',-.22,.59]],
 university:[['books',-.57,-.50],['books',-.57,.53],['lectern',-.55,0],['table',.30,-.49],['ledger',.30,-.49,.36],['stool',.32,.55]],
 tower:[['chest',-.44,-.42],['rack',-.36,.50],['brazier',.21,-.47]],
 bloomery:[['kiln',-.56,-.47],['ore',-.27,.54],['brazier',.18,-.62],['barrel',.45,.52],['anvil',-.53,.52]],
 joinery:[['bench',-.55,-.56],['logs',-.61,.48],['rack',.15,-.65],['crate',.40,.50],['stool',-.06,-.49]],
 tannery:[['vat',-.52,-.41],['vat',-.50,.44],['rack',.20,.65],['bench',.19,-.53],['barrel',.50,-.49]],
 dyehouse:[['vat',-.56,-.47],['vat',-.56,.47],['loom',.07,-.59],['rack',.33,.57],['bowl',.40,-.50]],
 pottery:[['kiln',-.55,-.47],['wheel',-.34,.48],['shelf',.22,-.61],['jar',.28,.55],['jar',.50,.46]],
 glassworks:[['kiln',-.55,-.43],['bench',-.31,.53],['shelf',.25,-.57],['jar',.29,.56],['brazier',-.13,-.51]],
 gristmill:[['millstone',-.47,.03],['sack',-.11,-.54],['sack',-.17,.57],['chest',.20,-.46]],
 bakehouse:[['kiln',-.55,-.49],['table',-.27,.50],['sack',.24,-.57],['loaf',-.29,.51,.36],['shelf',.40,.58]],
 farmstead:[['crib',-.59,-.44],['sack',-.58,.56],['barrel',-.19,.53],['rack',.03,-.65],['basket',.24,.64],['bench',.36,-.50]],
 loomhouse:[['loom',-.53,-.45],['loom',-.56,.53],['sack',.17,-.59],['rack',.32,.64],['stool',.48,-.53]]
});
const catalog={
 basket:[.24,.22,.18,'#ad8b53','#c5a668'],barrel:[.25,.25,.32,'#826144','#b4966f'],shelf:[.49,.19,.55,'#6c513b','#c49e71'],bowl:[.22,.20,.12,'#886c5b','#ab8847'],
 slate:[.075,.68,.96,'#7f6941','#526568'],desk:[.31,.32,.38,'#82583c','#b29760'],
 bench:[.54,.24,.34,'#886046','#c29a70'],logs:[.50,.32,.23,'#936643','#caab70'],log:[.34,.18,.15,'#7c5b43','#b78e64'],rack:[.40,.17,.58,'#775644','#aaa095'],
 mine:[.52,.50,.11,'#2f2826','#9a8068'],cart:[.34,.21,.28,'#805e3f','#ac8863'],ore:[.24,.22,.21,'#706e75','#9f9397'],
 crate:[.30,.28,.27,'#95704d','#bd976d'],sack:[.21,.20,.27,'#b59d7b','#d6bf98'],counter:[.56,.30,.48,'#845b42','#be9163'],
 scales:[.22,.14,.22,'#716450','#d1b575'],chest:[.34,.25,.26,'#795642','#a5a09f'],table:[.43,.32,.36,'#896548','#b58d63'],ledger:[.17,.11,.032,'#e0caae','#b58568'],
 forge:[.48,.33,.55,'#66616a','#e2855d'],anvil:[.24,.22,.31,'#775940','#989ba5'],cot:[.51,.30,.21,'#84624c','#7f8574'],
 target:[.18,.21,.55,'#8b705b','#d7b471'],books:[.40,.20,.76,'#694a3e','#9c7270'],lectern:[.27,.25,.56,'#815940','#b58c62'],
 crib:[.48,.28,.43,'#90724a','#c2aa68'],stool:[.20,.18,.23,'#876448','#a88b63'],brazier:[.22,.21,.24,'#666162','#e59459'],kiln:[.43,.38,.66,'#886b60','#e18a60'],
 vat:[.41,.32,.30,'#83705d','#798b6e'],loom:[.33,.24,.64,'#79573d','#ac8895'],wheel:[.29,.26,.33,'#8f7457','#b19a87'],
 jar:[.17,.16,.30,'#a88876','#c5a49b'],millstone:[.43,.38,.26,'#888785','#aba9a3'],loaf:[.15,.09,.09,'#c09555','#d9b277']
};
catalog.hearth=[.29,.24,.42,'#605457','#db8862'];
export function architectureFurnishings(b,story=0,plan=null){
 const {w,h}=architectureBounds(b),layout=residenceLayout(b,story,plan)??furnishingSets[b.type]??[];
 const scale=Math.max(.44,Math.min(1.35,w,h*1.24));
 const flight=plan?.ramps?.filter(r=>r.lower===story||r.lower+1===story)??[];
 return layout.flatMap(([kind,x,y,z=0])=>{
  const [a,c,t,ink,trim]=catalog[kind];
  const item={kind,x:x*w,y:y*h,z,w:a*scale,d:c*scale,t,ink,trim};
  if(flight.some(r=>Math.abs(item.y-r.v)<r.half+item.d*.5+.06))return [];
  return [item];
 });
}
function drawFixture(box,o){
 const {x,y,z,w,d,t,ink,trim,kind}=o;
 if(['vat','millstone','jar','wheel','barrel','basket','sack','bowl','brazier','kiln'].includes(kind)){
  // Build faceted contents in the building's local frame; the darker mouth
  // of a vat and the rim of a millstone are visible from either camera.
  const top=t*(kind==='sack'?.78:kind==='kiln'?.73:1);
  box(x,y,z,w*.68,d,t*.65,ink);box(x,y,z,w,d*.68,t*.65,ink);
  box(x,y,z+t*.61,w*.77,d*.77,Math.max(.028,top-t*.60),shade(ink,.08),Math.PI/4);
  box(x,y,z+top*.90,w*.64,d*.64,.033,trim,Math.PI/4);
  if(kind==='kiln')box(x+w*.14,y,z+.085,w*.80,d*.41,.14,'#3a2d2c');
 }else if(kind==='slate'){
  box(x,y,z+.17,w,d,t*.83,ink);
  box(x+w*.52,y,z+.27,.027,d*.88,t*.63,trim);
  box(x+w*.59,y,z+.29,.039,d*.84,.05,'#b69763');
  for(let i=0;i<3;i++)box(x+w*.70,y+d*(i-1)*.20,z+t*(.62+(i%2)*.10),.014,d*.14,.019,'#d9d0ac');
 }else if(['table','bench','counter','cot','anvil','lectern','desk'].includes(kind)){
  const foot=Math.min(.075,w*.22,d*.24);
  for(const a of [-1,1])for(const b of [-1,1])box(x+a*w*.32,y+b*d*.32,z,foot,foot,t*.78,ink);
  box(x,y,z+t*.72,w,d,t*.22,ink);
  box(x,y,z+t*.94,w*.94,d*.91,Math.max(.028,t*.12),trim);
  if(kind==='cot')box(x-w*.29,y,z+t,Math.max(.04,w*.24),d*.68,.067,'#d9c9aa');
  if(kind==='counter')box(x+w*.13,y,z,w*.69,d*.82,t*.67,shade(ink,-.15));
  if(kind==='anvil')box(x,y,z+t*1.03,w*1.11,d*.56,.088,'#828b91');
 }else if(kind==='rack'||kind==='loom'||kind==='shelf'||kind==='books'){
  for(const a of [-1,1])box(x+a*w*.41,y,z,.036,d*.70,t,ink);
  for(let i=0;i<3;i++)box(x,y,z+.08+i*(t*.36),w,d*.95,.046,trim);
  for(let i=0;i<3;i++)box(x+(i-1)*w*.23,y,z+.128,w*.13,d*.61,t*.18,shade(ink,(i-1)*.32));
 }else{
  box(x,y,z,w,d,t,ink);
  box(x,y,z+t*.77,w*.90,d*.91,Math.max(.025,t*.23),trim);
  if(kind==='hearth'||kind==='forge'||kind==='mine'){
   box(x+w*.32,y,z+.035,w*.42,d*.73,Math.max(.041,t*.35),'#453739');
   for(const i of [-1,1])box(x-w*.09,y+i*d*.44,z,w*.78,d*.14,t*.82,shade(ink,.15));
  }
 }
}
function interiorStuff(box,b,story,plan){
 for(const prop of architectureFurnishings(b,story,plan))drawFixture(box,prop);
 if(plan){
  if(plan.screen){const q=plan.screen;box(q.u,(q.v0+q.v1)/2,0,.09,q.v1-q.v0,.72,'#936b50');}
  for(const r of plan.ramps){
   if(r.lower!==story&&r.lower+1!==story)continue;
   const up=r.lower===story,step=(r.to-r.from)/8,y=r.v,base=up?0:-1.74;
   for(let i=0;i<8;i++){
    const col=i===0?'#e4bb77':up?(i%2?'#96714e':'#aa825a'):(i%2?'#695748':'#7e6450');
    box(r.from+step*(i+.5),y,base+i*.245,Math.abs(step)+.015,r.half*2,.17,col);
   }
   for(const q of [-1,1]){
    const first=up?.10:0;
    for(let i=up?0:6;i<8;i+=2)box(r.from+step*(i+.45),y+q*(r.half+.019),base+i*.245+first,.060,.055,.35,'#8e684a');
   }
  }

 }
}
function localFaces(mesh,b,h,a){
 const cos=Math.cos(a),sin=Math.sin(a);
 return ([x,y,z])=>[b.x+x*cos-y*sin,b.y+x*sin+y*cos,h+z];
}
function addSignHardware(box,b){
 const sign=entranceSign(b);
 if(!sign)return;
 const {u,v,z,width}=sign,metal='#655347';
 // A short wrought bracket attached to the entrance post, with a painted
 // double-sided plank hanging below the arm.
 box(u-.07,v,z+.16,.25,.055,.060,metal);
 for(const d of [-1,1])box(u+.035,v+d*width*.32,z+.084,.025,.029,.107,metal);
 box(u+.035,v,z-.074,.065,width,.168,'#533b2b');
}
function deck(mesh,at,poly,h,t,c){
 for(let i=0;i<poly.length;i++){
  const [x,y]=poly[i],[u,v]=poly[(i+1)%poly.length],top=h+t;
  mesh.tri(at([0,0,top]),at([x,y,top]),at([u,v,top]),shade(c,.08));
  mesh.quad(at([x,y,h]),at([u,v,h]),at([u,v,top]),at([x,y,top]),shade(c,-.08));
 }
}
function edgeBox(box,x,y,u,v,h,t,color,width=.12){
 const length=Math.hypot(u-x,v-y);
 if(length<=.025)return;
 box((x+u)/2,(y+v)/2,h,length+.012,width,t,color,Math.atan2(v-y,u-x));
}
function shell(box,poly,story,h,t,wall,timber,v,cutaway=false){
 for(let i=0;i<poly.length;i++){
  const [x,y]=poly[i],[u,k]=poly[(i+1)%poly.length];
  const front=i===0,back=x<-.001&&u<-.001;
  const short=cutaway&&!back,high=short?(front?.18:.22):t,color=shade(wall,((i+v)%3-1)*.046);
  if(front&&story===0){
   const side=Math.min(.47,Math.max(0,k-.032));
   edgeBox(box,x,y,u,-side,h,high,color);
   edgeBox(box,x,side,u,k,h,high,color);
   if(!cutaway)edgeBox(box,x,-side,u,side,h+.89,.16,timber);
  }else edgeBox(box,x,y,u,k,h,high,color);
  if(!cutaway&&(i%2===0||poly.length===4)){
   box(x,y,h,.102,.102,t,shade(timber,i%2?.09:-.06));
  }
  if(!cutaway&&story>=0&&!front&&Math.hypot(x-u,y-k)>.49){
   const dx=(u-x),dy=(k-y),len=Math.hypot(dx,dy),angle=Math.atan2(dy,dx),xx=(x+u)*.5+dy/len*.063,yy=(y+k)*.5-dx/len*.063;
   box(xx,yy,h+.49,.26,.056,.32,timber,angle);
   box(xx+dy/len*.034,yy-dx/len*.034,h+.528,.175,.04,.216,'#a29679',angle);
  }
 }
}
const roofCourses={
 thatch:[.98,.80,.56,.27,.10],cruck:[.98,.77,.53,.30,.09],turf:[1,.91,.72,.48,.25],
 gable:[1,.79,.55,.30,.10],jetty:[1,.79,.55,.30,.10],shed:[1,.99,.99,.99],
 lean:[1,.94,.86,.76],schoolbell:[1,.80,.62,.38,.12],hall:[1,.9,.72,.47,.17],barn:[1,.89,.63,.32,.13],hayloft:[1,.94,.83,.54,.18],
 forge:[1,.88,.62,.35,.12],buttress:[1,.78,.54,.31,.12],pavilion:[1,.77,.51,.25,.05],
 clerestory:[1,.86,.57,.53,.26],kiln:[1,.83,.65,.44,.26],mill:[1,.83,.64,.43,.20]
};
function roofModel(mesh,at,box,poly,w,d,z,style,snow,v){
 const {roof,wall,tiles}=style,roofColor=mixColor(tiles,'#edf0e9',minmax(snow,0,1)*.56);
 if(roof==='crenel'){
  deck(mesh,at,poly.map(([x,y])=>[x*1.09,y*1.11]),z,.19,shade(wall,-.22));
  for(let i=0;i<poly.length;i++){
   const [x,y]=poly[i],[u,w]=poly[(i+1)%poly.length];
   const n=Math.max(1,Math.round(Math.hypot(x-u,y-w)/.33));
   for(let j=0;j<n;j++){const t=(j+.5)/n;box(x+(u-x)*t,y+(w-y)*t,z+.19,.16,.16,.29,shade(wall,j%2?.09:.02));}
  }
  return;
 }
 box(0,0,z,w*1.09,d*.91,.075,shade(roofColor,-.14));
 const bands=roofCourses[roof]??roofCourses.gable,hip=['pavilion','kiln','mill','buttress','turf'].includes(roof);
 const step=roof==='cruck'?.19:roof==='turf'?.115:roof==='shed'?.10:roof==='hall'?.145:.15;
 const lean=roof==='lean'||roof==='shed';
 for(let i=0;i<bands.length;i++){
  const f=bands[i],long=hip?f:1-i*.018,offset=lean?(-i*d*.118):0;
  const ring=poly.map(([x,y])=>[x*long*(1+.13/w),y*f*(1+.14/d)+offset]);
  if(lean)box(0,offset,z+i*step,w*2.24,d*(2.14-i*.24),step,shade(roofColor,i*.028-.10));
  else deck(mesh,at,ring,z+i*step,step,shade(roofColor,i*.06-.12));
 }
 if(roof==='forge'||roof==='kiln'||['house','home','hovel'].includes(v.type)){
  const vx=(v.index&1?.49:-.49)*w,high=roof==='kiln'?.70:.55;
  box(vx,-d*.34,z+step*2,.25,.24,high,shade(wall,-.29));
  box(vx,-d*.34,z+step*2+high,.32,.31,.082,shade(wall,.16));
 }
 if(roof==='schoolbell'){
  // Small open timber belfry above the front gable.
  const u=w*.64,z0=z+.50;
  box(u,0,z0,.43,.36,.08,'#6c5142');
  for(const a of [-1,1])for(const b of [-1,1])box(u+a*.16,b*.13,z0+.07,.047,.047,.35,'#8b704f');
  box(u,0,z0+.09,.16,.16,.155,'#b99a53');
  box(u,0,z0+.08,.22,.22,.058,'#d0aa56');
  box(u,0,z0+.40,.49,.41,.072,shade(roofColor,-.1));
  box(u,0,z0+.46,.36,.29,.085,roofColor);
  box(u,0,z0+.54,.21,.15,.085,shade(roofColor,.12));
 }
 if(roof==='hayloft'){
  box(-.18*w,.99*d,z-.51,w*1.45,.10,.75,'#644a35');
  box(0,1.17*d,z-.14,w*2.11,d*.57,.089,shade(roofColor,-.19));
  box(0,1.31*d,z-.21,w*2.11,d*.17,.070,shade(roofColor,-.30));
  for(const a of [-1,1])box(a*w*.85,d*1.31,.035,.079,.078,z-.19,'#815d42');
 }
 if(roof==='mill'){
  const height=z+.62,center=-.22*d;
  box(-w-.10,center,height,.25,.16,.15,'#77604e');
  for(let i=0;i<4;i++){
   const a=(i+.5)*Math.PI*.5,raise=Math.sin(a),side=Math.cos(a);
   const from=[-w-.28,center,height],to=[-w-.28,center+.61*side,height+.61*raise];
   mesh.quad(at(from),at([from[0],from[1]+raise*.09,from[2]-side*.09]),at([to[0],to[1]+raise*.15,to[2]-side*.15]),at(to),'#c8b38e');
  }
 }
}
export function addBuildingModel(mesh,b,h,story=null,plan=null,snow=0){
 if(!b)return;
 const a=Number.isFinite(b.angle)?b.angle:(b.facing??0)*Math.PI/2,rad=b.radius??.85,{w,h:d}=architectureBounds(b);
 const type=b.type,style=architectureStyle(b,plan),stories=plan?.stories??(type==='tower'?2:1),v=plan?.variant??idNumber(type)%4;
 const exterior=story==null,level=exterior?0:minmax(story,0,stories-1),poly=architectureOutline(b);
 const box=localBoxes(mesh,b.x,b.y,h+level*2,a),at=localFaces(mesh,b,h+level*2,a);
 if(b.hp===0){
  for(let i=0;i<6;i++)box((phase(v,i)-.5)*w*1.7,(phase(v,i+6)-.5)*d*1.5,0,.17+i*.024,.17,.15+i*.032,'#766d63',i*.15);
  return;
 }
 if(type==='flag'){
  box(0,0,0,.12,.12,1.47,'#7f5b3f');
  box(0,0,1.45,.18,.18,.10,'#c9a260');
  const c=b.factionColor??'#d08257';
  mesh.quad([b.x,b.y+.032,h+1.39],[b.x+.55,b.y+.04,h+1.34],[b.x+.51,b.y+.055,h+1.02],[b.x,b.y+.032,h+1.00],c);
  mesh.quad([b.x,b.y+.032,h+1.00],[b.x+.51,b.y+.055,h+1.02],[b.x+.55,b.y+.04,h+1.34],[b.x,b.y+.032,h+1.39],shade(c,-.09));
  return;
 }
 if(type==='well'){
  const outer=.57,inner=.40,tall=.37;
  for(let i=0;i<12;i++){
   const angle=i*Math.PI/6,next=(i+1)*Math.PI/6;
   const make=(r,z,theta)=>at([Math.cos(theta)*r,Math.sin(theta)*r,z]);
   const col=['#918c80','#a39b88','#8d8576'][i%3];
   mesh.quad(make(outer,0,angle),make(outer,0,next),make(outer,tall,next),make(outer,tall,angle),col);
   mesh.quad(make(outer,tall,angle),make(outer,tall,next),make(inner,tall,next),make(inner,tall,angle),'#beb59e');
   mesh.quad(make(inner,tall,angle),make(inner,tall,next),make(inner,.08,next),make(inner,.08,angle),'#536064');
  }
  prism(mesh,b.x,b.y,h+.08,.39,.39,.39,.39,.013,'#548889',12,a,'#668e90');
  box(-.46,0,.18,.10,.11,1.07,'#785537');box(.46,0,.18,.10,.11,1.07,'#785537');
  box(0,0,1.12,1.10,.075,.09,'#976b46');box(0,0,.39,.024,.025,.76,'#ba9f68');
  box(0,0,.32,.16,.17,.14,'#795334');return;
 }
 if(type==='tent'){
  const c=Math.cos(a),z=Math.sin(a),vtx=(u,v,t)=>[b.x+u*c-v*z,b.y+u*z+v*c,h+t];
  const tall=1.28,cloth=mixColor(['#c6a777','#ab8b73','#bca175','#a9a28b'][v]??'#c6a777','#e8e6dc',snow*.42);
  // A single A-frame canvas, stitched ridge, two support poles and guy lines.
  box(0,0,.012,w*1.85,d*1.90,.024,'#9a7650');
  for(const end of [-1,1]){
   box(end*w,0,0,.057,.059,tall,'#76523b');
   for(const side of [-1,1]){
    const sx=end*w*.83,vy=side*d*1.29,foot=vtx(sx,vy,.005),tie=vtx(sx,side*d*.29,tall*.67),edge=vtx(sx+.016,vy,.005);
    mesh.tri(tie,foot,edge,'#8b7158');box(sx,vy,0,.054,.054,.13,'#70523f');
   }
  }
  if(exterior&&plan&&v===2){
   // Bell tent with eight tension panels meeting at the central crown.
   const corners=architectureOutline({type:'tower',radius:rad});
   const tip=vtx(0,0,1.41);
   for(let i=0;i<corners.length;i++){
    const [x,y]=corners[i],[u,k]=corners[(i+1)%corners.length],color=shade(cloth,(i%3-1)*.096);
    if(i===0&&(b.door?.open||b.door?.hp===0)){
     mesh.tri(vtx(x,y,.055),vtx(x,y*.22,.34),tip,color);
     mesh.tri(vtx(u,k*.22,.34),vtx(u,k,.055),tip,shade(color,.09));
    }else mesh.tri(vtx(x,y,.055),vtx(u,k,.055),tip,color);
   }
   box(0,0,0,.060,.061,1.41,'#76523b');
  }else if(exterior){
   for(const side of [-1,1]){
    const t=side*d;
    mesh.quad(vtx(-w,t,.08),vtx(w,t,.08),vtx(w,0,tall),vtx(-w,0,tall),shade(cloth,side*.068));
    mesh.quad(vtx(-w,t,.09),vtx(w,t,.09),vtx(w,t*.965,.13),vtx(-w,t*.965,.13),'#9e794f');
    const opening=b.door?.open||b.door?.hp===0,flap=opening?side*.28:0;
    mesh.tri(vtx(w,side*d,.08),vtx(w,flap,.08),vtx(w,0,tall),shade(cloth,side*.065-.12));
   }
   mesh.tri(vtx(-w,-d,.08),vtx(-w,d,.08),vtx(-w,0,tall),shade(cloth,-.15));
   box(0,0,tall-.014,w*2+.1,.049,.036,'#ad8c62');
  }else{
   for(const side of [-1,1])box(0,side*d,.03,w*2,.042,.23,shade(cloth,side*.05));
   interiorStuff(box,b,0,plan);
  }
  addSignHardware(box,b);
  return;
 }
 const material=shade(style.wall,(v-1.5)*.036),timber=style.roof==='crenel'?'#6e635c':'#664935';
 const board=level===0?'#927451':'#957556';
 if(exterior){
  deck(mesh,at,architectureOutline(b,.045),0,.128,shade(material,-.19));
  for(let story=0;story<stories;story++){
   const z=story*2,p=story>0&&style.roof==='jetty'?architectureOutline(b,.11):poly;
   shell(box,p,story,z+.08,1.81,material,timber,v+story);
   if(style.roof==='pavilion')for(const [x,y] of p)box(x,y,z+.77,.155,.155,1.12,timber);
   deck(mesh,at,p.map(([x,y])=>[x*1.035,y*1.04]),z+1.89,.11,timber);
  }
  if(['buttress','crenel'].includes(style.roof))for(const [x,y] of poly)if(x<0||Math.abs(y)>.49*d)box(x,y,.12,.19,.19,1.58,shade(material,-.15));
  roofModel(mesh,at,box,poly,w,d,stories*2,style,snow,{index:v,type});
 }else{
  deck(mesh,at,architectureOutline(b,.014),-.06,.095,board);
  box(0,0,0,w*1.16,d*.88,.038,board);
  for(let j=0;j<poly.length;j++){
   const [x,y]=poly[j],[u,v]=poly[(j+1)%poly.length];
   edgeBox(box,x*.96,y*.96,u*.96,v*.96,.032,.014,shade(board,.19),.035);
  }
  shell(box,poly,level,.036,1.01,material,timber,v,true);
  interiorStuff(box,b,level,plan);
 }
 if(level===0&&b.door?.hp!==0){
  const side=Math.min(.47,Math.max(.12,poly[1][1]-.025)),len=side*2,theta=b.door?.open?Math.PI/2:0;
  box(w+.058+Math.sin(theta)*len*.5,side-Math.cos(theta)*len*.5,.042,.065,len,.81,b.door?.locked?'#90594b':'#986947',theta);
  box(w+.09+Math.sin(theta)*len*.73,side-Math.cos(theta)*len*.73,.44,.048,.057,.053,'#c7a66b',theta);
 }
 if(level===0)addSignHardware(box,b);
}
// Outdoor furnishing kits. These meshes are independent of a building's
// roof/cutaway and use the same ground anchor as the Classic 2D silhouettes.
export function addYardProp(mesh,o,h){
 const {x,y,kind}=o,a=o.angle??0,c=Math.cos(a),s=Math.sin(a),v=o.variant??.5;
 const xy=(u,w)=>[x+u*c-w*s,y+u*s+w*c];
 const point=(u,w,z)=>[...xy(u,w),h+z];
 const box=localBoxes(mesh,x,y,h,a),wood=['#674b34','#80603e','#98754b'][Math.min(2,Math.floor(v*3))],iron='#55514c';
 const vessel=(u,w,z,r,col,pot=true)=>{
  const [i,j]=xy(u,w),rim=shade(col,.17);
  prism(mesh,i,j,h+z,r*.64,r*.64,r,r,r*(pot?.71:.23),col,8,a,shade(col,-.41));
  prism(mesh,i,j,h+z+r*(pot?.71:.23),r,r,r,r,r*.08,rim,8,a,shade(col,-.39));
 };
 const rack=(u=0,w=0)=>{
  for(const i of [-1,1])for(const j of [-1,1])box(u+i*.36,w+j*.14,0,.07,.068,.76,wood);
  for(const z of [.18,.44,.68])box(u,w,z,.85,.38,.048,shade(wood,.16));
 };
 if(kind==='handcart'){
  // A low planked body astride a single axle, a pair of large spoked
  // wheels and hand-pulled twin shafts (not a four-wheel horse wagon).
  for(const w of [-.20,-.07,.07,.20])box(-.09,w,.30,.84,.126,.047,shade(wood,w<0?.15:.07));
  for(const w of [-.267,.267]){
   box(-.09,w,.33,.88,.041,.105,shade(wood,.02));
   box(-.09,w,.44,.88,.043,.098,shade(wood,.16));
   box(.43,w*.83,.285,.98,.061,.065,shade(wood,.04));
   box(.83,w*.83,.287,.16,.072,.066,shade(wood,.21));
   box(-.42,w*.78,.012,.062,.064,.30,wood);
  }
  box(0,0,.266,.102,.82,.058,iron);
  for(const u of [-.53,.34])box(u,0,.345,.040,.56,.178,shade(wood,.12));
  for(const w of [-.338,.338]){
   const rim=(i,r,offset=0)=>{const t=i*Math.PI/6;return point(Math.cos(t)*r,w+offset,.298+Math.sin(t)*r);};
   for(let i=0;i<12;i++){
    mesh.quad(rim(i,.295),rim(i+1,.295),rim(i+1,.251),rim(i,.251),i%3?wood:shade(wood,.20));
    mesh.quad(rim(i,.300,.026),rim(i+1,.300,.026),rim(i+1,.300,-.023),rim(i,.300,-.023),iron);
    if(i%2===0){
     const t=i*Math.PI/6,si=Math.sin(t)*.018,co=Math.cos(t)*.018;
     mesh.quad(point(-si,w,.298+co),point(.257*Math.cos(t)-si,w,.298+.257*Math.sin(t)+co),
      point(.257*Math.cos(t)+si,w,.298+.257*Math.sin(t)-co),point(si,w,.298-co),shade(wood,.25));
    }
   }
   box(0,w,.252,.097,.079,.093,wood);
  }
  if(v>.37){vessel(-.18,0,.348,.133,'#aa7f54');box(.09,.06,.351,.21,.20,.15,'#86613b');}
  return;
 }
 if(kind==='timber'||kind==='firewood'){
  const count=kind==='timber'?5:3,L=kind==='timber'?1.04:.61;
  box(0,0,.025,L*1.1,.58,.072,wood);
  for(let i=0;i<count;i++){
   const u=(i%3-1)*.161,w=i>2?.19:.04,z=i>2?.234:.096;
   box((i%2)*.07-.03,u,z,L-i*.036,.141,.127,shade(wood,i%2?.10:-.04),i%2?.08:-.05);
   box((L-i*.036)*.5+(i%2)*.07-.026,u,w+.055,.021,.116,.101,'#b48b5a');
  }
  return;
 }
 if(kind==='baskets'){
  vessel(-.23,-.14,0,.215,'#aa8453');vessel(.24,.08,0,.164,'#a07747');vessel(.05,.27,0,.143,'#bd9a64');
  box(.24,.08,.129,.23,.034,.025,'#987347');return;
 }
 if(kind==='cookware'){
  for(const u of [-.29,.29])for(const w of [-.12,.12])box(u,w,0,.073,.070,.36,wood);
  box(0,0,.343,.79,.41,.058,shade(wood,.15));
  vessel(-.22,0,.401,.155,'#9f7052');vessel(.15,.01,.401,.134,iron,false);box(.30,.015,.429,.22,.045,.023,iron);
  vessel(.23,-.26,0,.155,'#765847');return;
 }
 rack();
 if(kind==='toolrack'){
  for(const u of [-.25,0,.23]){box(u,.03,.489,.028,.04,.259,wood,.1);box(u,.03,.708,.11,.054,.065,iron,.16);}
  box(-.18,0,.228,.32,.27,.147,'#715643');vessel(.24,.07,.487,.105,iron,false);return;
 }
 const glaze=kind==='ceramics'?'#ac6650':'#9b7f54';
 for(const [u,w,z,r,q] of [[-.22,0,.228,.127,glaze],[.20,.02,.228,.113,'#bd9673'],[-.25,.03,.488,.107,'#825d4c'],[.025,.0,.488,.092,'#8b8b72'],[.26,.02,.488,.104,glaze],[-.14,.02,.728,.12,glaze]]){
  vessel(u,w,z,r,q);
 }
}
export function drawYardProp(ctx,o,x,y,z){
 const v=o.variant??.5,wood=['#77593e','#8d6846','#a17c52'][Math.min(2,Math.floor(v*3))],iron='#4a4642';
 ctx.save();ctx.translate(x,y);ctx.rotate(o.angle??0);ctx.scale(z,z);
 const rect=(x,y,w,h,color)=>{ctx.fillStyle=color;ctx.fillRect(x-w/2,y-h/2,w,h);};
 const disc=(x,y,r,color)=>{ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();};
 const pot=(x,y,r,color)=>{disc(x,y,r,'#42372e');disc(x,y,r*.85,color);disc(x,y,r*.61,'#5d4b3a');};
 ctx.fillStyle='#302b2837';ctx.beginPath();ctx.ellipse(.03,.059,.64,.314,0,0,Math.PI*2);ctx.fill();
 if(o.kind==='handcart'){
  for(const w of [-.35,.35]){
   rect(0,w,.56,.094,iron);for(const u of [-.22,0,.22])rect(u,w,.023,.098,'#be9a60');
   rect(.46,w*.67,.93,.068,wood);
  }
  for(const w of [-.198,-.065,.065,.198])rect(-.09,w,.86,.122,wood);
  for(const w of [-.267,.267])rect(-.09,w,.88,.056,'#ba9666');
  for(const u of [-.52,.34])rect(u,0,.065,.58,'#b48e5d');
  if(v>.37){pot(-.19,0,.126,'#ba8e5e');rect(.10,.065,.19,.18,'#a17a4a');}
 }else if(o.kind==='firewood'||o.kind==='timber'){
  const l=o.kind==='timber'?1:.60;
  for(const w of [-.15,0,.15]){
   rect(0,w,l,.128,wood);rect(l/2-.025,w,.078,.11,'#c29a67');rect(0,w-.038,l*.84,.018,'#594333');
  }
 }else if(o.kind==='baskets'){
  pot(-.23,-.11,.19,'#b68a57');pot(.22,.08,.158,'#bd9565');pot(.06,.24,.111,'#c6a474');
 }else{
  rect(0,0,.86,.39,wood);
  for(const w of [-.183,.183])rect(0,w,.86,.035,'#b18a5d');
  if(o.kind==='cookware'){pot(-.25,0,.144,'#ac6e4c');disc(.12,0,.13,iron);rect(.30,0,.19,.043,iron);pot(.25,-.27,.127,'#915e4c');}
  else if(o.kind==='toolrack'){for(const u of [-.26,0,.23]){rect(u,.025,.037,.25,'#ac8255');rect(u,-.09,.13,.067,iron);}}
  else for(const [u,w,q] of [[-.26,-.034,'#c48361'],[-.013,.035,'#bd9a6c'],[.24,-.01,'#ad7356']])pot(u,w,.106,q);
 }
 ctx.restore();
}

export function addWorldProp(mesh,kind,o,h){
 if(kind==='wall'||kind==='roadWall'){
  const a=o.a,b=o.b;if(!a||!b)return;
  const yaw=Math.atan2(b.y-a.y,b.x-a.x),length=Math.hypot(b.x-a.x,b.y-a.y);
  if(length<=.01)return;
  const stone=o.kind==='stone',col=stone?'#999083':'#94684a',width=stone?.25:.19,box=localBoxes(mesh,(a.x+b.x)/2,(a.y+b.y)/2,h,yaw);
  const n=Math.max(1,Math.ceil(length/(stone?.47:.24)));
  for(let i=0;i<n;i++){
   const x=(i+.5)/n*length-length/2,w=length/n-.02;
   box(x,0,0,Math.max(.06,w),width,.48,shade(col,i%2?.08:-.09));
   box(x,0,.48,Math.max(.06,w),width*.92,.46,shade(col,i%2?-.04:.08));
   if(stone&&(i===0||i%3===0))box(x,0,.94,Math.max(.07,w),width,.17,shade(col,.14));
  }
  return;
 }
 const x=o.x,y=o.y;if(!Number.isFinite(x)||!Number.isFinite(y))return;
 if(kind==='construction'){
  const r=o.radius??.85;
  for(const a of [-1,1])for(const b of [-1,1])mesh.box(x+a*r*.73,y+b*r*.73,h,.065,.065,.32,'#ad8055');
  if(o.work>0){
   const fill=Math.max(.1,Math.min(1,o.work/o.labor));
   mesh.box(x-r*.24,y+r*.27,h,.48*fill,.30,.13,'#a88056');
   mesh.box(x+r*.27,y-r*.16,h,.42,.26*fill,.14,'#939083');
  }
  return;
 }
 if(kind==='corpse'){
  const c=o.corpse;if(!c)return;
  const a=c.angle??0,box=localBoxes(mesh,x,y,h,a),col=c.color??'#806b59';
  if(c.shape==='ooze'){
   jewel(mesh,x,y,h,.40,.29,.105,shade(col,-.18),7,a);
   box(-.27,.13,0,.23,.16,.039,shade(col,.02));
   return;
  }
  if(c.shape==='person'){
   box(-.03,0,.025,.53,.33,.17,shade(col,-.13));
   box(-.40,-.08,.014,.37,.10,.12,shade(col,-.34),.18);
   box(-.42,.079,.015,.34,.10,.12,shade(col,-.40),-.16);
   box(.004,-.23,.015,.36,.09,.10,shade(col,-.04),-.15);
   box(.12,.21,.013,.31,.09,.095,shade(col,-.17),.33);
   jewel(mesh,x+Math.cos(a)*.35,y+Math.sin(a)*.35,h+.016,.112,.11,.18,'#8c895c',6,a);
   return;
  }
  const big=['tusk','stinger','shell'].includes(c.shape)?1.16:.90;
  const p=(u,v)=>[x+Math.cos(a)*u-Math.sin(a)*v,y+Math.sin(a)*u+Math.cos(a)*v];
  const [hx,hy]=p(.39*big,.03);
  jewel(mesh,x,y,h+.016,.43*big,.255*big,.24,shade(col,-.14),7,a);
  jewel(mesh,hx,hy,h+.009,.18*big,.135*big,.14,shade(col,.04),6,a);
  if(c.shape!=='shell'){
   const legs=c.shape==='spider'?4:2;
   for(const side of [-1,1])for(let j=0;j<legs;j++)
    box((j-(legs-1)/2)*.24*big,side*.26*big,.014,.074,.23*big,.065,shade(col,-.35),side*(j%2?.22:-.30));
  }
  if(c.shape==='tusk')for(const sign of [-1,1])box(.55*big,sign*.094,.052,.121,.030,.038,'#d7c4a0',sign*.36);
  if(['hound','raptor','stinger'].includes(c.shape))box(-.53*big,.077,.025,.31*big,.070,.075,shade(col,-.30),-.33);
  return;
 }
 if(kind==='drop'){
  const cols=o.reserved?['#91866d','#b0a087']:['#9b7650','#d5a175'];
  jewel(mesh,x,y,h,.21,.165,.28,cols[0],7,.4);
  mesh.box(x,y,h+.191,.125,.11,.058,cols[1],.4);
 }else if(kind==='ballista'){
  const box=localBoxes(mesh,x,y,h,Number.isFinite(o.angle)?o.angle:0);
  box(0,0,0,.42,.42,.15,'#675543');
  box(0,0,.14,.82,.15,.13,'#b68c55');
  box(.14,0,.22,.14,.71,.095,'#8d6844');
  for(const i of [-1,1])box(-.04,i*.24,.19,.15,.17,.215,'#5d5146');
 }else if(kind==='cart'||kind==='caravan'){
  const box=localBoxes(mesh,x,y,h,actorForward(o));
  for(const i of [-1,1]){
   box(-.24,i*.28,0,.31,.076,.31,'#564939');
   box(.24,i*.28,0,.31,.076,.31,'#564939');
  }
  box(0,0,.18,.70,.47,.20,'#997653');
  box(0,0,.38,.48,.35,.23,'#bb9b72');
 }else if(kind==='stakes'||kind==='project'){
  for(const i of [-1,1])for(const j of [-1,1])mesh.box(x+i*.29,y+j*.29,h,.047,.047,.22,'#d7a466');
 }
}
