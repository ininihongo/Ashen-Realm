import {W,H,items,dist,clamp,name,forecast,allTargets,activeNodes} from './model.mjs';
const rng=(seed)=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const colors=['#194840','#275448','#37604a','#41694c'];
const land=[[106,74],[170,58],[265,83],[361,67],[472,79],[582,56],[730,79],[814,68],[875,114],[898,174],[879,260],[898,338],[878,449],[888,498],[827,545],[731,536],[648,553],[562,526],[485,547],[387,529],[279,550],[189,528],[100,536],[69,470],[87,384],[65,303],[78,213],[61,145]];
const glow=(c,x,y,rx,color)=>{let g=c.createRadialGradient(x,y,0,x,y,rx);g.addColorStop(0,color);g.addColorStop(1,'transparent');c.fillStyle=g;c.fillRect(x-rx,y-rx,2*rx,2*rx)};
function poly(c,coords,col){c.beginPath();coords.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.fillStyle=col;c.fill();}
function oval(c,x,y,rx,ry,col){c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fillStyle=col;c.fill();}
function box(c,x,y,w,h,col){c.fillStyle=col;c.fillRect(x,y,w,h);}
function line(c,points,col,w=1){c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.strokeStyle=col;c.lineWidth=w;c.stroke();}
function pine(c,x,y,size,tone=0){
 c.save();c.translate(x,y);c.scale(size,size);
 oval(c,5,1,24,8,'#0d352b70');box(c,-3,-13,6,17,'#a28559');
 poly(c,[[-25,-9],[-14,-21],[-21,-20],[-9,-37],[-15,-35],[0,-61],[16,-35],[9,-37],[22,-20],[14,-21],[26,-9],[9,-5],[-10,-5]],colors[tone]);
 poly(c,[[0,-61],[-14,-35],[-8,-37],[-20,-20],[-13,-21],[-23,-10],[-7,-8],[3,-12]],'#759761');
 poly(c,[[0,-57],[3,-34],[14,-20],[8,-22],[22,-10],[4,-7],[1,-20]],'#163d34');
 line(c,[[-3,-44],[-9,-34],[-1,-35]],'#adc081',2);c.restore();
}
function shrub(c,x,y,left){
 oval(c,x,y+4,21,8,'#16382c96');
 oval(c,x-10,y,12,10,'#355e43');oval(c,x+9,y,13,10,'#406d50');oval(c,x,y-8,13,11,'#4d8056');
 for(let i=0;i<left*3;i++){const dx=[-12,-6,4,12,0,10][i],dy=[-1,-10,-5,1,4,-9][i];oval(c,x+dx,y+dy,3.5,3.5,'#f56a91');oval(c,x+dx-1,y+dy-1,1,1,'#ffb5ba');}
}
function spring(c,x,y,n,t){
 glow(c,x,y,32,'#4bdccc40');oval(c,x,y+1,27,18,'#77958a');oval(c,x,y+1,23,14,'#23646c');oval(c,x-3,y-1,17,9,n?'#367f87':'#2f5760');
 for(let i=0;i<3;i++){const dx=Math.sin(t*1.2+i)*3;line(c,[[x-15+dx,y-4+i*5],[x-7+dx,y-4+i*5]],'#9ce4da',1.6);}
}
function object(c,t,x,y){const hex=items[t]?.color??'#fff';oval(c,x,y+3,11,4,'#102c25a0');if(t==='wood'){line(c,[[x-11,y+4],[x+10,y-4]],'#563b2b',9);line(c,[[x-11,y+2],[x+9,y-6]],hex,5);oval(c,x+10,y-5,3,3,'#f0c094');}
else if(t==='berries'){for(const [dx,dy] of [[-4,2],[3,2],[0,-4]]){oval(c,x+dx,y+dy,4,4,hex);oval(c,x+dx-1,y+dy-1,1,1,'#ffe2e9');}}
else if(t==='water'){poly(c,[[x,y-10],[x+7,y],[x+4,y+7],[x-4,y+7],[x-7,y]],hex);line(c,[[x-3,y-1],[x,y-7]],'#effffd',1.5);}
else{poly(c,[[x,y-9],[x+3,y-2],[x+10,y],[x+3,y+3],[x,y+9],[x-3,y+3],[x-10,y],[x-3,y-2]],hex);}}
export function makeArt(canvas){
 const c=canvas.getContext('2d');
 const bg=document.createElement('canvas');bg.width=W;bg.height=H;const b=bg.getContext('2d');
 const r=rng(433);
 const water=b.createLinearGradient(0,0,W,H);water.addColorStop(0,'#123642');water.addColorStop(.52,'#1a4c52');water.addColorStop(1,'#0e2f3e');box(b,0,0,W,H,water);
 for(let i=0;i<700;i++){let x=r()*W,y=r()*H;box(b,x,y,3+r()*12,1,i%4?'#6ea99d19':'#a1d4c436');}
 for(const [scale,color] of [[1.05,'#427877'],[1.024,'#95ac87'],[1,'#bcaa78'],[.975,'#748555'],[.928,'#456649'],[.874,'#345a45']]){
  poly(b,land.map(([x,y])=>[480+(x-480)*scale,300+(y-300)*scale]),color);
 }
 b.save();b.beginPath();land.forEach(([x,y],i)=>i?b.lineTo(x,y):b.moveTo(x,y));b.closePath();b.clip();
 for(let i=0;i<3800;i++){const x=r()*W,y=r()*H;box(b,x,y,1+r()*3,1+r()*2,i%3?'#0a352526':'#cde18720');}
 line(b,[[168,216],[260,274],[355,279],[480,270],[555,311],[689,322],[804,370]],'#bba17048',16);
 line(b,[[395,146],[424,207],[480,270],[454,359],[472,445],[550,494]],'#c1aa774b',13);
 oval(b,479,269,76,50,'#998a5c42');oval(b,479,269,61,39,'#d1b57824');
 b.restore();
 const backdrop=[[132,166,.91],[178,136,.6],[208,116,.82],[278,127,.63],[337,115,.83],[506,121,.67],[554,118,.8],[675,131,.86],[765,127,.9],[808,160,.75],[114,284,.81],[167,342,1.02],[151,419,.72],[191,474,.77],[268,484,.73],[325,459,.92],[431,481,.68],[519,482,.9],[661,495,.67],[722,497,.62],[807,464,.68],[839,365,.82],[815,311,.54],[752,321,.49],[572,362,.57],[559,235,.5],[296,319,.54],[202,303,.52],[680,370,.55]];
 for(const [i,[x,y,z]] of backdrop.entries())pine(b,x,y,z,i%4);
 for(let i=0;i<110;i++){const x=151+r()*660,y=113+r()*390;if(Math.hypot(x-479,y-283)<89)continue;line(b,[[x-3,y],[x,y-4],[x+2,y]],i%4?'#94ad6548':'#dac38980');}
 const farBg=document.createElement('canvas');farBg.width=W;farBg.height=H;
 const f=farBg.getContext('2d'), fr=rng(1177);
 const sea=f.createLinearGradient(0,0,W,H);sea.addColorStop(0,'#182f49');sea.addColorStop(.9,'#314d64');
 box(f,0,0,W,H,sea);
 const shore=[[106,109],[201,72],[438,66],[603,79],[774,74],[869,105],[911,200],[883,380],[903,481],[838,537],[640,564],[503,544],[357,563],[232,530],[122,537],[81,448],[69,316],[96,219]];
 for(const [scale,color] of [[1.04,'#608294'],[1,'#b9b5a2'],[.98,'#777f7d'],[.94,'#546771'],[.88,'#435660']])poly(f,shore.map(([x,y])=>[480+(x-480)*scale,300+(y-300)*scale]),color);
 f.save();f.beginPath();shore.forEach(([x,y],i)=>i?f.lineTo(x,y):f.moveTo(x,y));f.closePath();f.clip();
 for(let i=0;i<3500;i++){const x=fr()*W,y=fr()*H;box(f,x,y,1+fr()*5,1+fr()*2,i%3?'#181b442e':'#e2dfbb38');}
 line(f,[[149,479],[222,432],[324,408],[364,359],[454,302],[565,260],[671,275],[748,307]],'#cabd976d',15);
 line(f,[[450,228],[561,206],[682,231]],'#b6c4c17a',19);
 for(let i=0;i<27;i++){const x=121+fr()*723,y=113+fr()*389;if(Math.hypot(x-566,y-230)<165)continue;poly(f,[[x-19,y],[x-5,y-17],[x+17,y-14],[x+25,y-3],[x+8,y+3]],i%2?'#70838a':'#586d74');}
 f.restore();
 return function(s,target){
  const far=s.region==='far';c.drawImage(far?farBg:bg,0,0);
  const t=s.t;
  for(let i=0;i<29;i++){const x=(i*181)%964,y=(i*91)%602;if(x>60&&x<903&&y>57&&y<553)continue;const dw=Math.sin(t*.8+i)*7;
    line(c,[[x+dw,y],[x+19+dw,y]],i%2?'#9ad5c04d':'#9ad5c02d');}
  if(!far&&s.fire)glow(c,479,255,105,'#ff9a4560');
  const moving=s.player.action==='Move',botMoving=s.bot.action==='Move';
  const render=[
   ...activeNodes(s).map(o=>({y:o.y,fun:()=>{if(o.type==='wood'){pine(c,o.x,o.y,1.08,3);if(o.left)object(c,'wood',o.x+17,o.y+6);}
    else if(o.type==='berries')shrub(c,o.x,o.y,o.left);else if(o.type==='water')spring(c,o.x,o.y,o.left,t);else if(o.left)object(c,o.type,o.x,o.y);
    if(!o.left)label(o.x,o.y+19,'REGROWING','#dbd2a0',10);}})),
   ...s.dropped.filter(o=>(o.region??'cove')===s.region).map(o=>({y:o.y,fun:()=>{const v=o.air?clamp((t-o.born)/o.air,0,1):1;object(c,o.type,o.startX+(o.x-o.startX)*v,o.startY+(o.y-o.startY)*v-Math.sin(v*Math.PI)*33);}})),
   ...allTargets(s).filter(o=>o.id==='cairn'||o.id==='headland'||o.id==='landing'||o.id==='home'||o.id==='lookout'||o.id.endsWith('lever')||o.id==='tower').map(o=>({y:o.y,fun:()=>landmark(o)})),
   {y:251,fun:()=>{if(far)return;if(s.shelter){poly(c,[[389,250],[421,211],[450,250]],'#d3c28b');poly(c,[[407,250],[421,229],[435,250]],'#5c5539');}if(s.cache){box(c,522,244,22,15,'#d1a16a');box(c,530,247,6,6,'#f0ce78');}}},
   ...(!far&&s.beacon?[{y:s.scout.y,fun:()=>actor({...s.scout,dx:-1,dy:0},'SABLE','#d2aef2',s.scout.phase==='working'&&s.scout.branch==='escort'||s.scout.phase==='complete'&&s.scout.branch==='recruit'&&s.scout.job!=='unload')}]:[]),
   {y:270,fun:()=>{if(!far)camp(s.fire,t)}}, {y:s.player.y,fun:()=>actor(s.player,'YOU','#f2cd86',moving)}, {y:s.bot.y,fun:()=>actor(s.bot,s.liveRole===1?'PLAYER 2':'DAEDALUS','#96dfbc',botMoving)}
  ];
  if(target){c.beginPath();c.ellipse(target.x,target.y+4,27,14,0,0,Math.PI*2);c.strokeStyle='#fce2a1';c.lineWidth=2;c.setLineDash([4,4]);c.stroke();c.setLineDash([]);}
  render.sort((a,b)=>a.y-b.y).forEach(v=>v.fun());
  if(forecast(t)==='Cold rain'){
   box(c,0,0,W,H,'#15283d39');
   for(let i=0;i<48;i++){const x=(i*181+t*72)%W,y=(i*109+t*221)%H;line(c,[[x,y],[x-5,y+12]],'#a1d6f871');}
  }
  if(target&&target.type!=='bot')label(target.x,target.y+(target.type==='camp'?-25:29),name(target.type).toUpperCase(),'#f3e7c4',12);
  function landmark(o){
   const {x,y}=o;
   if(o.id==='tower'){
    oval(c,x,y+8,45,17,'#18192795');
    poly(c,[[x-25,y+5],[x-19,y-78],[x+19,y-78],[x+25,y+5]],'#a0aaa6');
    poly(c,[[x+3,y+4],[x+8,y-78],[x+19,y-78],[x+25,y+5]],'#5d6d79');
    poly(c,[[x-25,y-69],[x,y-106],[x+26,y-69]],'#253b50');
    box(c,x-12,y-54,24,29,s.tower.open?'#f2b76d':'#35465d');
    if(s.tower.open)glow(c,x,y-43,77,'#e2a762a0');
    else{line(c,[[x-10,y-52],[x+10,y-28]],'#a28c70',3);line(c,[[x+10,y-52],[x-10,y-28]],'#a28c70',3);}
    label(x,y+26,name(o.type),s.winch?'#a9e3b7':'#f4d592',12);return;
   }
   if(o.id.endsWith('lever')){
    box(c,x-17,y-6,34,13,'#172c41');box(c,x-10,y-15,20,15,'#728396');
    const held=s.tower.lever?.id===o.id||s.tower.open;
    line(c,[[x,y-8],[x+(held?15:-15),y-34]],held?'#e8c984':'#b99475',5);
    label(x,y+27,name(o.type),held?'#a9e3b7':'#f4d592',12);return;
   }
   oval(c,x,y+3,23,8,'#102f2caa');
   for(let i=0;i<3;i++)oval(c,x,y-(['landing','home'].includes(o.id)?-1:1)*i*7,17-i*4,6,'#a3b6ae');
   if(o.id==='headland'&&s.beacon){
    line(c,[[x-13,y],[x,y-34],[x+13,y]],'#e7b480',4);
    glow(c,x,y-34,44,'#ffa850ad');oval(c,x,y-34,6,8,'#ffd890');
   }
   label(x,y+24,name(o.type),s.survey[o.id]?'#a9e3b7':'#f4d592',12);
  }
  function label(x,y,txt,col,sz){c.font='bold '+sz+'px system-ui';c.textAlign='center';const a=c.measureText(txt).width;box(c,x-a/2-4,y-sz,a+8,sz+5,'#10211fdb');c.fillStyle=col;c.fillText(txt,x,y);}
  function actor(a,title,col,move){
   const x=a.x,y=a.y,bob=move?Math.sin(t*18)*2:0;
   oval(c,x,y+1,16,7,'#132d2996');
   box(c,x-7,y-9,4,9+(move?bob:0),'#1b2828');box(c,x+3,y-9,4,9-(move?bob:0),'#1b2828');
   poly(c,[[x-8,y-21+bob],[x+7,y-21+bob],[x+12,y-8],[x-11,y-8]],col);
   box(c,x-6,y-14,11,3,'#3c4f40');oval(c,x,y-25+bob,7,7,'#e7ba97');box(c,x-8,y-29+bob,16,4,'#29413a');box(c,x-5,y-34+bob,10,6,col);
   box(c,x+a.dx*4-1,y-25+bob,2,2,'#182923');
   const xx=x+a.dx*21,yy=y+a.dy*13+5;
   if(a.carry)object(c,a.carry,xx,yy-10);else line(c,[[x+a.dx*14,y+a.dy*10+5],[xx,yy]],col,2);
   label(x,y-42,title,col,13);
  }
  function camp(fire,t){
   const x=479,y=270;
   oval(c,x,y+5,38,21,'#434838');
   for(let i=0;i<10;i++){const a=i*.628;oval(c,x+Math.cos(a)*31,y+Math.sin(a)*15,7+(i%3),4+(i%2),i%2?'#a6a990':'#858e7b');}
   line(c,[[x-16,y+10],[x+13,y-2]],'#b88354',6);line(c,[[x+16,y+9],[x-13,y-2]],'#916945',6);
   if(fire){const q=Math.sin(t*9)*5;
    poly(c,[[x-13,y+4],[x-9,y-14],[x-4,y-10],[x+q,y-34],[x+8,y-15],[x+14,y-20],[x+15,y+2],[x+6,y+10],[x-6,y+10]],'#ee8b48');
    poly(c,[[x-6,y+5],[x-6,y-5],[x+1,y-19],[x+8,y-3],[x+5,y+8]],'#ffde82');
    for(let i=0;i<5;i++){const z=(t*17+i*13)%36;box(c,x+Math.sin(t*2+i)*14,y-27-z,2,2,'#ffca7b');}
   }
  }
 };
}
