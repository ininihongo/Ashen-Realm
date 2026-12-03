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
const plaster=['#c9ab7e','#b29271','#c3b498','#ac936f'];
const roofColors={tent:'#aa835e',hovel:'#916542',house:'#aa5844',home:'#8c4b47',lumber:'#866347',mine:'#60677a',store:'#827853',market:'#b87954',bank:'#a29470',smith:'#576173',barracks:'#964d47',range:'#6d7345',university:'#645679',tower:'#807f72',gatherer:'#807550'};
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
 return Number.isFinite(cap)&&cap>0?minmax(.61+.067*cap,.68,1.35):1;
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
 addLandscapeModel(tree,'tree',0,0,0,variation,climate,k);
}
export function addLandscapeModel(mesh,kind,x,y,h,variation=.5,climate,sizeScale=1){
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
  for(let i=0;i<3;i++){
   const a=angle+i*tau/3,dx=Math.cos(a)*.17*sizeScale,dy=Math.sin(a)*.13*sizeScale,z=(.31+phase(r,i)*.19)*sizeScale;
   jewel(mesh,x+dx,y+dy,h,.22*sizeScale,.18*sizeScale,z,mixColor(i%2?q[1]:q[0],'#dce9e4',snow*.33),6,a);
   const berries=climate?.index===3&&snow>.38?1:2;
   for(let b=0;b<berries;b++)jewel(mesh,x+dx+.12*Math.cos(a+b),y+dy+.115*Math.sin(a+b),h+z*(.57+b*.13),.032,.031,.056,q[3],5,a+b);
  }
  return;
 }
 if(kind==='sapling'){
  prism(mesh,x,y,h,.043,.043,.026,.026,.44,'#745239',5,angle);
  jewel(mesh,x,y,h+.25,.15,.13,.42,q[1],6,angle);
  return;
 }
 if(kind==='tree'){
  const size=(.82+r*.32)*sizeScale;
  // Three recognizable silhouettes: spruce, round oak, and narrow birch.
  if(r<.34){
   prism(mesh,x,y,h,.105,.10,.067,.063,1.33*size,'#71545e',6,angle);
   for(let n=0;n<3;n++){
    const a=h+size*(.56+n*.39),radius=size*(.56-.13*n);
    prism(mesh,x,y,a,radius,radius*.88,.035,.034,size*.70,mixColor(q[n%2],'#ddebe8',snow*(.10+.12*n)),7,angle+n*.39);
    if(snow>.30)prism(mesh,x,y,a+size*.27,radius*.69,radius*.61,.016,.014,size*.45,mixColor(q[2],'#e9f1ed',snow*.89),7,angle+n*.39+.04);
   }
  }else if(r<.76){
   prism(mesh,x,y,h,.13,.104,.082,.072,1.02*size,'#6d4e37',7,angle,'#9e7653',.045,-.035);
   const a=[[0,0,.51,1.03],[.30,.08,.37,.72],[-.23,-.13,.36,.77],[.02,.26,.28,.62]];
   for(let i=0;i<a.length;i++){
    const [dx,dy,rad,tall]=a[i],cx=x+dx*size,cy=y+dy*size;
    jewel(mesh,cx,cy,h+size*(.61+(i===0?.14:0)),rad*size,rad*.84*size,tall*size,mixColor(q[i%3],'#e5ede3',snow*.36),7,angle+i*.61);
   }
  }else{
   prism(mesh,x,y,h,.077,.071,.046,.045,size*1.30,'#c6b292',6,angle,'#e0cfad',-.075,.019);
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
export function addActorModel(mesh,o,h,time=0,combatTime=time){
 const x=o.x,y=o.y,num=idNumber(o.id??o.name),yaw=actorForward(o),skinColor=skin[num%skin.length];
 const sideX=-Math.sin(yaw),sideY=Math.cos(yaw),faceX=Math.cos(yaw),faceY=Math.sin(yaw);
 const role=o.role,monster=!!o.creature||!!o.dead,watch=!!(o.watch||o.unit);
 const ogre=monster&&(o.tier>=3||/ogre/i.test(o.creature??'')),wight=monster&&!ogre&&(o.tier===2||/wight/i.test(o.creature??''));
 const goblin=monster&&!ogre&&!wight,scale=ogre?1.37:goblin?.79:1;
 const build=ogre?1.23:goblin?.94:.89+(num%7)*.035;
 const hue=o.ghost?'#91c2cf':monster?(ogre?'#786751':wight?'#565889':'#806845'):role===2?'#bd713f':role?'#428878':watch?'#49647c':cloth[num%cloth.length],hairColor=hair[(num>>>5)%hair.length];
 const sx=(a,b)=>x+sideX*a*build+faceX*b,sy=(a,b)=>y+sideY*a*build+faceY*b;
 const p=(a,b,z)=>[sx(a,b),sy(a,b),h+z*scale];
 const box=(a,b,z,w,d,t,color,turn=0)=>mesh.box(sx(a,b),sy(a,b),h+z*scale,d,w*build,t*scale,color,yaw+turn);
 const joint=(a,b,z,rx,ry,rx2,ry2,t,color,n=6)=>prism(mesh,sx(a,b),sy(a,b),h+z*scale,rx,ry*build,rx2,ry2*build,t*scale,color,n,yaw);
 if(o.hp<=0||o.dead){
  box(0,0,.025,.37,.68,.115,shade(hue,-.16),.56);
  jewel(mesh,sx(0,.34),sy(0,.34),h+.01,.10,.095,.18,monster?'#8b8c62':skinColor,6,yaw);
  return;
 }
 const gait=(o.stride??0)*.048*Math.sin(o.gait??time*12),steps=[-.105,.105];
 const boot=monster?'#4c442f':'#494242',pants=o.armor==='armor'?'#78838e':shade(hue,-.36);
 const face=ogre?'#9a9463':wight?'#c0c5bc':goblin?'#849d4f':skinColor;
 for(let i=0;i<2;i++){
  const a=steps[i],travel=i?-gait:gait;
  box(a,travel+.017,0,.119,.17,.105,boot);
  joint(a,travel*.7,.08,.067,.069,.062,.061,.31,pants,5);
 }
 const chestLow=o.armor==='armor'?'#707b88':hue,chestTop=o.armor==='armor'?'#9ea9ad':shade(hue,.14);
 joint(0,0,.33,.12,.158,.14,.217,.30,chestLow,7);
 joint(0,0,.63,.14,.217,.084,.118,.10,chestTop,7);
 box(0,0,.404,.314,.253,.045,'#544436');
 box(.004,.133,.403,.055,.030,.049,role?'#d5aa5c':'#8c835d');
 const cue=o.presentation?o.presentation.cue:o.combatCue,clock=o.presentation?.time??combatTime;
 const active=cue&&clock>=cue.start-.03&&clock<cue.end;
 const guard=o.guardHeld||(o.guardUntil??0)>combatTime;
 const swing=active&&cue.kind==='melee';
 const direction=swing?Math.atan2(cue.y,cue.x)-yaw:0;
 const strikeEnd=swing?(cue.contactEnd??cue.impact+.125):0;
 const prepare=swing?minmax((clock-cue.start)/Math.max(.001,cue.impact-cue.start),0,1):0;
 const contact=swing?minmax((clock-cue.impact)/Math.max(.001,strikeEnd-cue.impact),0,1):0;
 const settle=swing?minmax((clock-strikeEnd)/Math.max(.001,cue.end-strikeEnd),0,1):0;
 const angle=direction+(guard?1.36:swing&&clock<cue.impact?ratio(prepare,.38,1.08):ratio(settle,ratio(contact,1.08,-1.08),.32));
 const dx=Math.sin(angle),dy=Math.cos(angle);
 const handA=swing||guard?dx*(guard?.13:.22):.282,handB=swing||guard?(guard?.30:.12+dy*.22):.032;
 const handH=guard?.58:swing?ratio(settle,ratio(contact,.66,.50),.51):.46;
 const armored=o.armor==='armor'||watch;
 for(const a of [-1,1]){
  const elbow=.226*a,relay=a*.022,travel=a*gait;
  joint(elbow,travel*.32,.46,.062,.067,.071,.082,.213,armored?'#7b8a96':shade(hue,a<0?-.05:.07),5);
  if(a===1&&(guard||active)){
   const aa=(swing||guard)?handA:.22,bb=(swing||guard)?handB:.19,hh=(swing||guard)?handH:.53;
   const a0=p(elbow,.02,.52),a1=p(aa,bb,hh);
   const corners=(v,side,up)=>[v[0]+sideX*side,v[1]+sideY*side,v[2]+up];
   mesh.quad(corners(a0,-.046,0),corners(a1,-.041,0),corners(a1,.041,0),corners(a0,.046,0),shade(hue,.12));
   mesh.quad(corners(a0,-.046,.035),corners(a0,-.046,-.035),corners(a1,-.041,-.03),corners(a1,-.041,.03),hue);
   joint(aa,bb,hh-.035,.055,.053,.054,.05,.075,face,5);
  }else joint(elbow+relay,travel*.80,.393,.046,.047,.046,.047,.093,face,5);
  if(armored)jewel(mesh,sx(elbow,.011),sy(elbow,.011),h+scale*.594,.085,.091*build,scale*.123,'#a7b1b8',5,yaw);
 }
 joint(0,0,.688,.060,.058,.066,.069,.085,shade(face,-.06),6);
 joint(0,.017,.752,.091,.092,.103,.105,.153,face,8);
 joint(0,.014,.905,.103,.105,.065,.072,.056,face,8);
 if(armored&&!monster){
  joint(0,0,.874,.110,.115,.111,.117,.061,'#83949f',8);
  joint(0,0,.935,.111,.117,.081,.084,.065,'#9caab1',8);
  box(0,.118,.829,.145,.036,.041,'#526674');
 }else if(o.weapon==='wand'||o.weapon==='spellstaff'||wight){
  joint(0,0,.885,.135,.152,.089,.105,.071,shade(hue,-.16),8);
  joint(0,0,.956,.089,.105,.038,.043,.044,wight?'#797c9b':shade(hue,.08),8);
 }else{
  joint(0,0,.910,.106,.105,.078,.083,.090,monster?shade(face,-.23):hairColor,8);
  box(0,-.066,.842,.165,.072,.103,monster?shade(face,-.21):hairColor);
  if(!monster&&num%4===1)box(.061,-.083,.755,.074,.13,.11,hairColor,-.14);
  if(!monster&&num%5===0)joint(0,.075,.757,.031,.060,.04,.068,.061,shade(hairColor,.08),6);
 }
 for(const a of [-1,1])box(a*.043,.113,.842,.024,.023,.019,monster?(wight?'#e5b2ec':'#e8c66c'):'#423431');
 if(goblin||ogre){
  for(const a of [-1,1])mesh.tri(p(a*.089,.01,.872),p(a*.149,.005,.912),p(a*.088,.058,.798),face);
  if(ogre)for(const a of [-1,1])joint(a*.063,.115,.777,.014,.013,.008,.008,.068,'#e6d6a8',5);
 }
 if(role||o.party){
  const cape=role===2?'#a94139':role?'#377e75':'#6e8277';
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
  else if(!staff){bar(.075,len,.043,.019,metal);bar(.05,.093,.10,.032,'#c49b62');}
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

function tierWall(box,w,d,z,tall,color,variant=0){
 const wide=Math.max(.32,w*2-.06),deep=Math.max(.30,d*2-.10),brick=.125;
 const n=Math.max(2,Math.min(7,Math.ceil(wide/.5))),m=Math.max(2,Math.min(5,Math.ceil(deep/.45)));
 const q=z+.015;
 for(let i=0;i<n;i++){
  const value=(i+.5)/n,pos=(value-.5)*wide,t=shade(color,((i+variant)%3-1)*.065);
  box(pos,-d,q,wide/n-.019,brick,tall,t);
  box(pos,d,q,wide/n-.019,brick,tall,shade(t,-.04));
 }
 for(let i=0;i<m;i++){
  const value=(i+.5)/m,pos=(value-.5)*deep,t=shade(color,((i+1+variant)%4-1)*.05);
  box(-w,pos,q,brick,deep/m-.020,tall,shade(t,-.08));
  box(w,pos,q,brick,deep/m-.020,tall,t);
 }
}
function interiorStuff(box,b,story,plan,w,d){
 const v=plan?.variant??idNumber(b.type)%4,flip=v&1?-1:1,flop=v&2?-1:1;
 const item=(x,y,z,a,c,t,color)=>box(x*w*flip,y*d*flop,z,a*Math.min(1,w),c*Math.min(1,d),t,color);
 if(plan){
  if(story===0){
   item(-.65,-.21,0,.28,.42,.58,'#595055');
   item(-.61,-.21,.48,.27,.38,.06,'#c69364');
   item(.42,-.12,0,.43,.31,.35,'#8e623f');
   item(.43,-.12,.34,.47,.35,.053,'#bd946e');
   item(.43,-.12,.394,.11,.13,.026,'#ad876c');
   if(plan.stories===1){
    item(-.32,.47,0,.50,.32,.25,'#7b5e43');
    item(-.32,.47,.24,.47,.29,.095,'#788993');
    item(-.49,.47,.32,.13,.23,.055,'#e1d0ac');
   }
  }else if(story===1){
   item(-.64,.09,0,.63,.41,.24,'#785f4d');
   item(-.64,.09,.23,.58,.36,.09,'#7e8996');
   item(-.79,.092,.32,.17,.27,.047,'#e4d2ae');
   item(.48,-.08,0,.32,.31,.58,'#86785a');
   item(.48,-.08,.48,.35,.34,.075,'#b19367');
  }else{
   item(-.58,-.06,0,.37,.29,.57,'#68513f');
   item(-.58,-.06,.56,.40,.30,.074,'#9a694a');
   item(.37,.10,0,.32,.33,.30,'#846544');
   item(.65,.26,0,.25,.29,.52,'#75563c');
  }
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
 }else if(b.type==='smith'){
  item(-.46,-.43,0,.61,.31,.64,'#575968');
  item(-.46,-.43,.56,.51,.28,.089,'#ac6860');
  item(.35,-.27,0,.31,.30,.40,'#795941');
  item(.35,-.27,.40,.44,.29,.132,'#777d88');
 }else if(b.type==='market'||b.type==='store'||b.type==='bank'){
  item(-.47,-.43,0,.72,.31,.48,'#8a6148');
  item(-.47,-.43,.47,.77,.34,.106,'#ac8761');
  for(let j=0;j<3;j++)item(.59-j*.26,.34,0,.22,.25,.24+j*.05,j%2?'#a07b55':'#826247');
 }else{
  item(-.52,-.44,0,.57,.29,.56,'#73634c');
  item(.38,-.29,0,.44,.33,.33,'#af855a');
  item(.41,.27,0,.18,.20,.24,'#89845e');
 }
}
export function addBuildingModel(mesh,b,h,story=null,plan=null,snow=0){
 if(!b)return;
 const baseRoof=roofColors[b.type]??'#886759',a=Number.isFinite(b.angle)?b.angle:(b.facing??0)*Math.PI/2,rad=b.radius??.85,w=rad*.85,d=rad*.68;
 const stories=plan?.stories??(b.type==='tower'?2:1),v=plan?.variant??idNumber(b.type)%4,type=b.type;
 const exterior=story==null,level=exterior?0:minmax(story,0,stories-1);
 const box=localBoxes(mesh,b.x,b.y,h+level*2,a);
 if(b.hp===0){
  for(let i=0;i<6;i++)box((phase(v,i)-.5)*w*1.7,(phase(v,i+6)-.5)*d*1.5,0,.17+i*.024,.17,.15+i*.032,'#766d63',i*.15);
  return;
 }
 if(type==='flag'){
  box(0,0,0,.12,.12,1.47,'#7f5b3f');
  box(0,0,1.45,.18,.18,.10,'#c9a260');
  const c='#d08257';
  mesh.quad([b.x,b.y+.032,h+1.39],[b.x+.55,b.y+.04,h+1.34],[b.x+.51,b.y+.055,h+1.02],[b.x,b.y+.032,h+1.00],c);
  mesh.quad([b.x,b.y+.032,h+1.00],[b.x+.51,b.y+.055,h+1.02],[b.x+.55,b.y+.04,h+1.34],[b.x,b.y+.032,h+1.39],shade(c,-.09));
  return;
 }
 if(type==='tent'){
  const c=Math.cos(a),z=Math.sin(a),vtx=(u,v,t)=>[b.x+u*c-v*z,b.y+u*z+v*c,h+t];
  const tall=1.28,cloth=mixColor('#c6a777','#e8e6dc',snow*.42);
  // A single A-frame canvas, stitched ridge, two support poles and guy lines.
  box(0,0,.012,w*1.85,d*1.90,.024,'#9a7650');
  for(const end of [-1,1]){
   box(end*w,0,0,.057,.059,tall,'#76523b');
   for(const side of [-1,1]){
    const sx=end*w*.83,vy=side*d*1.29,foot=vtx(sx,vy,.005),tie=vtx(sx,side*d*.29,tall*.67),edge=vtx(sx+.016,vy,.005);
    mesh.tri(tie,foot,edge,'#8b7158');box(sx,vy,0,.054,.054,.13,'#70523f');
   }
  }
  if(exterior){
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
   interiorStuff(box,b,0,plan,w,d);
  }
  return;
 }
 const material=type==='tower'||type==='bank'?'#9a9082':plaster[v],timber=type==='tower'?'#6e635c':'#664935';
 if(exterior){
  box(0,0,0,w*2+.12,d*2+.10,.135,shade(material,-.16));
  for(let t=0;t<stories;t++){
   for(let rank=0;rank<2;rank++)tierWall(box,w,d,t*2+rank,rank===0?.962:.93,shade(material,rank===0?-.038:.026),v+t+rank);
   box(0,0,t*2+1.90,w*2+.07,d*2+.072,.095,timber);
   for(const i of [-1,1]){
    for(const j of [-1,1])box(i*w,j*d,t*2+.08,.115,.115,1.81,timber);
    if(type!=='tent'){
     box(i*w,i*.27*d,t*2+.96,.147,.284,.304,timber);
     box(i*w,i*.27*d,t*2+.99,.165,.212,.238,'#a89668');
     box(i*.28*w,i*d,t*2+.99,.236,.168,.258,'#776954');
    }
   }
  }
  box(w+.025,0,0,.12,.50,.89,timber);
  box(w+.078,-.018,.06,.032,.352,.74,'#9b714e');
  box(w+.099,.087,.47,.045,.072,.088,'#caa65c');
  const rh=stories*2;
  if(type==='tower'){
   box(0,0,rh,w*2+.22,d*2+.21,.17,shade(material,-.2));
   for(const i of [-1,0,1])for(const j of [-1,1]){
    box(i*w*.72,j*d,rh+.16,.26,.23,.29,shade(material,.08));
    if(i)box(j*w,i*d*.42,rh+.16,.22,.23,.29,shade(material,.02));
   }
  }else{
   const roof=mixColor(baseRoof,'#edf0e9',minmax(snow,0,1)*.56);
   // Discrete stepped courses: the roof is made of orthogonal manufactured units, not a plane.
   box(0,0,rh,w*2+.28,d*2+.31,.17,shade(roof,-.12));
   box(0,0,rh+.17,w*2+.17,d*1.58+.07,.16,roof);
   box(0,0,rh+.33,w*2+.08,d*1.05+.045,.16,shade(roof,.09));
   box(0,0,rh+.49,w*2+.03,d*.52+.03,.16,shade(roof,.17));
   box(0,0,rh+.65,w*2+.018,d*.15+.06,.11,shade(roof,.04));
   for(const j of [-1,1])for(let k=0;k<3;k++)box((k-1)*w*.56,j*d*.72,rh+.15,w*.36,.06,.034,shade(roof,-.075));
   if(type!=='tent'){
    const cx=(v&1?.51:-.51)*w;
    box(cx,.24*d,rh+.23,.245,.22,.65,'#695853');
    box(cx,.24*d,rh+.88,.29,.28,.095,mixColor('#887467','#e5eddf',snow*.35));
   }
  }
 }else{
  box(0,0,-.08,w*2+.06,d*2+.08,.096,timber);
  box(0,0,0,w*2-.03,d*2-.03,.038,shade(plaster[v],-.09));
  const boardCount=Math.max(4,Math.floor(d*6));
  for(let i=0;i<boardCount;i++)box(0,(i+.5)/boardCount*d*2-d,.036,w*2-.075,d*2/boardCount-.027,.010,i%3===1?'#a98362':'#94704f');
  const wallColors=[shade(material,-.15),shade(material,-.08),material];
  box(0,-d,.04,w*2,.10,1.02,wallColors[2]);
  box(-w,0,.04,.10,d*2,.73,wallColors[1]);
  box(0,d,.04,w*2,.10,.16,wallColors[0]);
  const gap=type==='tent'?.36:.47;
  if(level===0&&d>gap){
   const segment=d-gap;
   for(const side of [-1,1])box(w,side*(gap+segment*.5),.04,.10,segment,.173,material);
   if(b.door?.hp!==0){
    const theta=b.door?.open?Math.PI/2:0,len=gap*1.64;
    box(w+Math.sin(theta)*len*.5,gap*.84-Math.cos(theta)*len*.5,.04,.083,len,.72,'#9a6845',theta);
   }
  }else box(w,0,.04,.10,d*2,.17,wallColors[0]);
  interiorStuff(box,b,level,plan,w,d);
 }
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
