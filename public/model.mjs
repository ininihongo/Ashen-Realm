export const W=960,H=600,REACH=91,MAX=12,MAX_GROUND=80;
export const items={wood:{name:'Driftwood',icon:'▰',color:'#e1a167'},berries:{name:'Berries',icon:'●',color:'#fa81a6'},water:{name:'Spring water',icon:'◆',color:'#78e1e3'},tinder:{name:'Dry tinder',icon:'✦',color:'#ffce7e'},reeds:{name:'Reed fiber',icon:'≋',color:'#b2d580'},stone:{name:'Flint',icon:'⬟',color:'#b8c2db'},stew:{name:'Berry broth',icon:'◒',color:'#ffd28c'}};
export const recipes={
 tinder:{name:'Dry tinder',cost:{wood:1},desc:'Shave driftwood into kindling.',item:'tinder'},
 fire:{name:'Signal fire',cost:{wood:3,tinder:1},desc:'Attract attention and recover health at camp.',camp:true,build:'fire'},
 shelter:{name:'Reed shelter',cost:{wood:3,reeds:3},desc:'Protect both castaways from cold rain when they rest at camp.',camp:true,build:'shelter'},
 stew:{name:'Berry broth',cost:{berries:2,water:1},desc:'A hot meal restores 72 food, 32 water and 20 warmth.',camp:true,requires:'fire',item:'stew'},
 cache:{name:'Supply chest',cost:{wood:2,reeds:1},desc:'Store up to 24 supplies at camp for either player to withdraw.',camp:true,build:'cache'},
 beacon:{name:'Headland beacon',cost:{wood:2,stone:2,tinder:1},desc:'Raise a lasting marker on the eastern headland after surveying it.',headland:true,requires:'fire',survey:true,build:'beacon'},
 winch:{name:'Tower winch',cost:{wood:2,reeds:2,stone:1},desc:'Restore the shutter mechanism at the Far Shore tower.',tower:true,build:'winch'}
};
const emptyPack=()=>Object.fromEntries(Object.keys(items).map(k=>[k,0]));
export const stockLimit=24;
export const skills={forager:{name:'Forager',desc:'Berries restore 48 food instead of 36.'},pathfinder:{name:'Pathfinder',desc:'Walk 15% faster on land.'},warden:{name:'Warden',desc:'Lose half as much warmth away from shelter.'}};
export const quests=[
 {id:'first',name:'A Light in the Cove',desc:'Light the signal fire at camp.',done:s=>s.fire,reward:25},
 {id:'campcraft',name:'A Place to Weather It',desc:'Build a reed shelter and a supply chest at camp.',done:s=>s.shelter&&s.cache,reward:40},
 {id:'survey',name:'The Unmarked Coast',desc:'Examine the northern cairn and eastern headland. Either castaway can record them.',done:s=>s.survey.cairn&&s.survey.headland,reward:35},
 {id:'beacon',name:'Beyond the Cove',desc:'Build a headland beacon after lighting the fire and surveying both landmarks.',done:s=>s.beacon,reward:50},
 {id:'watch',name:'The Watch at North Cove',desc:'Meet scout Sable near the headland beacon.',done:s=>s.scout?.phase==='complete',reward:50,locked:s=>!s.beacon},
 {id:'tower',name:'The Far Shore',desc:'Cross at the tide stair, repair the tower, and operate its two levers together.',done:s=>s.tower.open,reward:60,locked:s=>!s.quest.watch},
 {id:'final',name:'Homeward Signal',desc:'Return to camp with the tower chart and send the homeward signal.',done:s=>s.victory,reward:75,locked:s=>!s.tower.open}
];
const landmarks=[{id:'cairn',type:'cairn',x:543,y:135},{id:'headland',type:'headland',x:809,y:303}];
export const landscape={cairn:'North cairn',headland:'East headland',scout:'Sable',landing:'Tide stair',home:'North Cove crossing',tower:'Sea tower',westlever:'West lever',eastlever:'East lever',lookout:'Lookout stone'};
const scoutHome={x:778,y:344}, scoutCamp={x:528,y:246}, scoutTrail=[{x:719,y:340},{x:768,y:417},{x:817,y:472}];
export const scoutQuestText=s=>{
 if(!s.beacon)return 'Raise the headland beacon to see who answers.';
 const q=s.scout;
 if(q.phase==='complete')return q.branch==='recruit'?'Sable is foraging for the camp. The tide stair is marked on both charts.':'You guided Sable to the tide stair. It is marked on both charts.';
 if(q.branch==='recruit')return 'Bring Sable one berry broth and one spring water. Cook broth at the signal fire.';
 if(q.branch==='escort')return 'Stay near Sable on the shoreline and talk again at the end of the trail.';
 return 'A stranded scout has seen your beacon. Find Sable on the eastern headland.';
};
const scoutSpoken={
 open:'“I saw your light from the shoals. A hot meal and fresh water, and I’ll forage for your camp. Or walk with me. I know an old stair the tide hasn’t swallowed yet.”',
 recruit:'“Bring me a berry broth and spring water. Either of you can hand them over, one at a time.”',
 escort:'“Stay close. The trail hugs the bluff. When we get to the stairs, talk to me again.”',
 arrived:'“There. The stones go down to the water. I’ll mark it on both your charts.”',
 resident:'“I’m gathering for the chest. If the closest bush is bare, I’ll try the other one.”',
 done:'“I’ll watch the shoals from here. When you’re ready, the stair will still be here.”'
};
export function scoutSpeech(s){
 const q=s.scout;
 return scoutSpoken[q.phase==='complete'?(q.branch==='recruit'?'resident':'done'):q.phase==='arrived'?'arrived':q.branch||'open'];
}
function startScout(){return {...scoutHome,branch:null,phase:'choice',paid:{stew:false,water:false},leg:0,job:'seek',load:0,target:null,delivered:0,next:0};}
export function scoutCommand(s,command,p=s.player){
 const q=s.scout;
 if(!s.beacon||s.region!=='cove'||s.ended||dist(q,p)>REACH)return [false,'Walk up to Sable at the headland or along the trail.'];
 if(command==='talk')return [true,scoutSpeech(s)];
 if(q.phase==='complete')return [false,'Sable’s quest is already complete.'];
 if(q.phase==='choice'&&['recruit','escort'].includes(command)){
  q.branch=command;q.phase='working';p.action='Interact';
  ev(s,command==='recruit'?'Sable agreed to join if the crew brings supplies.':'Sable set off for the old tide stair.');
  return [true,scoutSpeech(s)];
 }
 if(q.branch==='recruit'&&(command==='stew'||command==='water')){
  if(q.paid[command])return [false,'Sable already received that supply.'];
  if(p.inv[command]<1)return [false,'You don’t have '+name(command).toLowerCase()+' in your pack.'];
  p.inv[command]--;q.paid[command]=true;p.action='Interact';
  if(q.paid.stew&&q.paid.water){
   q.phase='complete';q.job='return';q.next=s.t;ev(s,'Sable joined camp and marked the tide stair on your chart.');settleQuests(s);
   return [true,'Recruited Sable. Build a supply chest so the scout can put foraged berries in it.'];
  }
  return [true,'Sable received '+name(command).toLowerCase()+'.'];
 }
 if(command==='finish'&&q.branch==='escort'&&q.phase==='arrived'){
  q.phase='complete';p.action='Interact';ev(s,'Sable marked the tide stair on your chart.');settleQuests(s);
  return [true,'Found the tide stair. It is now marked on both charts.'];
 }
 return [false,'That option isn’t available at this stage.'];
}
export function scoutJobText(s){
 const q=s.scout;
 if(q.phase!=='complete'||q.branch!=='recruit')return '';
 if(!s.cache)return 'Waiting for the camp supply chest.';
 if(q.job==='return')return q.load?'Taking berries to the supply chest.':'Heading to camp.';
 if(q.job==='unload')return 'Waiting for space in the supply chest.';
 if(q.job==='gather')return 'Foraging for berries.';
 return 'Looking for berries.';
}
function scoutStep(s,dt){
 if(!s.beacon)return;
 const q=s.scout;
 function toward(o,speed){
  const d=dist(o,q),n=Math.min(d,dt*speed);
  if(d>0){q.x+=(o.x-q.x)*n/d;q.y+=(o.y-q.y)*n/d;}
  return d<=n;
 }
 if(q.branch==='escort'&&q.phase==='working'){
  if([s.player,s.bot].some(p=>dist(p,q)<=REACH)&&toward(scoutTrail[q.leg],61)){
   q.leg++;if(q.leg===scoutTrail.length){q.phase='arrived';ev(s,'Sable has reached the tide stair. Speak to the scout to chart it.');}
  }
  return;
 }
 if(q.branch!=='recruit'||q.phase!=='complete'||s.t<q.next)return;
 if(q.job==='return'||q.job==='unload'||!s.cache){
  if(!toward(scoutCamp,65))return;
  if(q.load&&Object.values(s.stock).reduce((x,y)=>x+y,0)>=stockLimit){q.job='unload';q.next=s.t+1;return;}
  if(q.load){s.stock.berries+=q.load;q.delivered+=q.load;q.load=0;}
  q.job='seek';q.next=s.t+3;return;
 }
 const preferred=s.nodes.find(n=>n.id==='n7');
 const target=q.target?s.nodes.find(n=>n.id===q.target):null;
 if(!target?.left){
  const n=preferred?.left?preferred:s.nodes.filter(n=>!n.region&&n.type==='berries'&&n.left).sort((a,b)=>dist(a,q)-dist(b,q))[0];
  q.target=n?.id??null;q.job=n?'gather':'seek';q.next=s.t+(n?0.15:2);return;
 }
 if(toward(target,65)){
  if(takeNode(target)){q.load=1;q.job='return';q.target=null;q.next=s.t+.7;}
 }
}
const crossings={
 landing:{...scoutTrail[2],id:'landing',type:'landing'},
 home:{x:172,y:465,id:'home',type:'home'}
};
const shorePoints=[
 crossings.home,
 {id:'tower',type:'tower',x:566,y:207},
 {id:'westlever',type:'westlever',x:455,y:218},
 {id:'eastlever',type:'eastlever',x:676,y:218},
 {id:'lookout',type:'lookout',x:284,y:330}
];
const farNodes=[
 ['water',324,406,'far-water'],['berries',379,312,'far-berries'],['berries',712,370,'far-berries2'],
 ['wood',414,390,'far-wood'],['wood',593,317,'far-wood2'],['reeds',212,363,'far-reed'],['stone',733,263,'far-stone']
];
export function activeNodes(s){return s.nodes.filter(n=>(n.region??'cove')===s.region);}
export const taskText=(s,q)=>q.id==='watch'?scoutQuestText(s):q.id==='tower'?(s.tower.open?'The chart is recovered.':s.winch?'Each castaway must hold a different lever.':'Repair the tower winch with 2 driftwood, 2 reed fiber, and 1 flint.'):q.desc;
export function journey(s,op,actor=s.player,live=false){
 if(s.ended)return [false,'The expedition is over.'];
 const other=actor===s.bot?s.player:s.bot;
 if(op==='cross'){
  const far=s.region==='far',point=far?crossings.home:crossings.landing;
  if(!s.quest.watch)return [false,'Finish Sable’s quest to chart the crossing.'];
  if(dist(actor,point)>REACH)return [false,'Walk to the crossing first.'];
  if(live&&dist(other,point)>REACH)return [false,'Both castaways must reach the crossing.'];
  s.region=far?'cove':'far';
  const spawn=far?crossings.landing:crossings.home;
  for(const [index,a] of [s.player,s.bot].entries()){a.x=spawn.x-(far?24:0)+index*20;a.y=spawn.y-15;a.action='Wait';}
  s.botTarget=null;s.botPause=s.t+2;s.tower.lever=null;
  ev(s,far?'The crew returned to North Cove.':'Both castaways reached the Far Shore.');
  return [true,far?'Returned to North Cove.':'Reached the Far Shore. Find the sea tower.'];
 }
 if(op==='signal'){
  if(s.region!=='cove'||dist(actor,s.camp)>REACH||live&&dist(other,s.camp)>REACH)return [false,'Gather both castaways at the camp ring.'];
  if(!s.tower.open||!s.fire)return [false,'Recover the tower chart and light the camp fire first.'];
  if(!s.cache||!s.shelter)return [false,'Finish the reed shelter and supply chest before sending the signal.'];
  if(s.victory)return [false,'Your homeward signal has already been sent.'];
  s.victory=true;s.victoryTime=s.t;
  settleQuests(s);
  ev(s,'A cutter answered the homeward signal. You made it off the island together.');
  return [true,'Campaign complete! The cutter has your signal.'];
 }
 if(!['westlever','eastlever'].includes(op)||s.region!=='far'||!s.winch)return [false,'The tower winch needs to be repaired first.'];
 const station=shorePoints.find(p=>p.id===op);
 if(dist(actor,station)>54)return [false,'Get closer to the '+name(op).toLowerCase()+'.'];
 if(s.tower.open)return [false,'The shutters are open. The chart is already in your journal.'];
 const role=actor===s.bot?1:2, held=s.tower.lever;
 if(held&&held.role!==role&&held.id!==op&&dist(other,shorePoints.find(p=>p.id===held.id))<=54){
  s.tower.lever=null;s.tower.open=true;actor.action='Interact';settleQuests(s);
  ev(s,'The tower shutters opened. A ship’s chart shows the way back to the shipping lane.');
  return [true,'Tower chart recovered. Return to North Cove.'];
 }
 if(held&&held.role!==role)return [false,'Your partner is on that lever. Use the opposite one.'];
 s.tower.lever={id:op,role};actor.action='Interact';s.botTarget=null;
 return [true,live?'Holding the lever. Stay here while your partner works the opposite one.':'Holding the lever. Daedalus will head for the opposite one.'];
}
function updateLever(s){
 const v=s.tower.lever;if(!v)return;
 if(dist(v.role===1?s.bot:s.player,shorePoints.find(p=>p.id===v.id))>54){
  s.tower.lever=null;ev(s,'The lever sprang back when its operator moved away.');
 }
}
export const forecast=t=>{const phase=Math.floor((t%180)/45);return ['Clear','Overcast','Cold rain','Clearing'][phase];};
export const speedOf=p=>p.skill==='pathfinder'?137*1.15:137;
export const level=p=>1+Math.floor(p.xp/50);
export function upgrade(s){
 s.quest??={};s.survey??={};s.stock??=emptyPack();s.scout??=startScout();s.region??='cove';s.tower??={lever:null,open:false};s.winch??=false;s.victory??=false;
 for(const k of ['shelter','cache','beacon'])s[k]??=false;
 for(const p of [s.player,s.bot]){
  p.warmth??=100;p.xp??=0;p.skill??=null;
  for(const k of Object.keys(items))p.inv[k]??=0;
 }
 for(const [type,x,y,id] of [['reeds',205,297,'reed-west'],['reeds',698,371,'reed-east'],['stone',752,309,'flint-east'],['stone',569,176,'flint-north']])
  if(!s.nodes.some(n=>n.id===id))s.nodes.push({id,type,x,y,cap:2,left:2,regen:0});
 for(const [type,x,y,id] of farNodes)if(!s.nodes.some(n=>n.id===id))
  s.nodes.push({id,type,x,y,region:'far',cap:type==='water'?3:2,left:type==='water'?3:2,regen:0});
 settleQuests(s);
 return s;
}
function settleQuests(s){
 for(const q of quests)if(!s.quest[q.id]&&q.done(s)){
  s.quest[q.id]=true;
  for(const p of [s.player,s.bot])p.xp+=q.reward;
  ev(s,q.name+' complete · +'+q.reward+' XP for both castaways.');
 }
}
export function specialize(s,id,p=s.player){
 if(s.ended||p.skill||level(p)<2||!Object.hasOwn(skills,id))return false;
 p.skill=id;return true;
}
export function supply(s,op,item,p=s.player){
 if(s.ended||s.region!=='cove'||!s.cache||dist(p,s.camp)>REACH||!Object.hasOwn(items,item))return false;
 const [from,to,limit]=op==='deposit'?[p.inv,s.stock,stockLimit]:op==='withdraw'?[s.stock,p.inv,MAX]:[];
 if(!from||!(from[item]>0)||Object.values(to).reduce((a,b)=>a+b,0)>=limit)return false;
 from[item]--;to[item]++;p.action='Interact';return true;
}
export function recipeIssue(s,r,p=s.player){
 if(s.ended||!Object.hasOwn(recipes,r))return 'Unavailable';
 const v=recipes[r];
 if(v.build&&s[v.build])return 'Already built';
 if(v.camp&&(s.region!=='cove'||dist(p,s.camp)>REACH))return 'Return to camp';
 if(v.tower&&(s.region!=='far'||dist(p,shorePoints[1])>REACH))return 'Go to the sea tower';
 if(v.headland&&(s.region!=='cove'||dist(p,landmarks[1])>REACH))return 'Go to the east headland';
 if(v.requires&&!s[v.requires])return 'Light the signal fire first';
 if(v.survey&&!(s.survey.cairn&&s.survey.headland))return 'Survey both landmarks first';
 if(!Object.entries(v.cost).every(([t,n])=>p.inv[t]>=n))return 'Need materials';
 return '';
}
const defs=[
 ['wood',246,166],['wood',351,361],['wood',586,449],['wood',767,211],['wood',617,150],
 ['berries',317,229],['berries',234,407],['berries',657,258],['berries',771,400],
 ['water',403,154],['water',701,438]
];
export const notes={wood:'Fallen branches. Useful for tinder and a signal fire.',berries:'Sweet and tart. Eating them restores 36 food.',water:'Clear spring water. Drinking it restores 42 water.',tinder:'Dry kindling shaped from one piece of driftwood.',camp:'A sheltered ring. Build a signal fire here to call for rescue. Stay close to a lit fire to recover health.',bot:'Your expedition partner. You can chat or exchange supplies at close range.',reeds:'Sturdy fiber for shelter and a supply chest.',stone:'A hard mineral for a beacon that can survive the weather.',stew:'A hot meal made from berries and spring water.',cairn:'Stacked stone, older than the camp. The upper trail leads east.',headland:'An exposed bluff above the sea. A beacon here can be seen well beyond the cove.',scout:'A shore scout drawn by the beacon. Talk to learn why Sable came.',landing:'Tide-cut steps down to the passage to the Far Shore.',home:'The shallow crossing leads back to North Cove.',tower:'A sea tower with shutters linked to two distant levers.',westlever:'Hold this lever while your partner works the other side.',eastlever:'Hold this lever while your partner works the other side.',lookout:'A view of the shipping lane. A fixed chart could guide a cutter here.'};
export const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
export const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
export const name=t=>items[t]?.name??landscape[t]??(t==='camp'?'Camp ring':'Daedalus');
const p=(x,y,inv,dx)=>({x,y,dx,dy:0,hp:100,food:90,water:94,inv,carry:null,action:'Wait'});
const totals=p=>Object.values(p.inv).reduce((a,b)=>a+b,0);
export function newGame(){
 return upgrade({t:0,player:p(446,325,{wood:0,berries:0,water:0,tinder:0},1),bot:p(511,325,{wood:1,berries:2,water:1,tinder:0},-1),camp:{id:'camp',type:'camp',x:479,y:270},nodes:defs.map(([type,x,y],i)=>({id:'n'+i,type,x,y,cap:type==='water'?3:2,left:type==='water'?3:2,regen:0})),dropped:[],serial:0,fire:false,ended:false,events:[],memory:{},botMemory:{},think:2.8,botTarget:null,botExamined:null,botApproach:false,botPause:0});
}
const ev=(s,text)=>{s.events.push(text);if(s.events.length>20)s.events.shift()};
export function allTargets(s){
 const terrain=s.region==='far'?shorePoints:[s.camp,...landmarks,...(s.beacon?[{id:'scout',type:'scout',x:s.scout.x,y:s.scout.y}]:[]),...(s.scout.phase==='complete'?[crossings.landing]:[])];
 return [...activeNodes(s),...s.dropped.filter(o=>(o.region??'cove')===s.region),...terrain,{id:'bot',type:'bot',x:s.bot.x,y:s.bot.y}];
}
export function walk(p,dx,dy,dt,speed=137){
 const m=Math.hypot(dx,dy); if(!m)return;
 p.dx=dx/m;p.dy=dy/m;
 p.x=clamp(p.x+p.dx*speed*dt,137,826);p.y=clamp(p.y+p.dy*speed*dt,113,501);
 p.action='Move';
}
// Browser input is replayed with the same integration as the authoritative host.
export const MOTION_MS=1200, MOTION_STEPS=54;
export function replayMotion(actor,steps,limit=MOTION_MS){
 let elapsed=0;
 for(const [dx,dy,ms] of steps){
  const used=Math.min(ms,limit-elapsed);
  if(used<=0)break;
  walk(actor,dx,dy,used/1000,speedOf(actor));
  elapsed+=used;
 }
 return elapsed;
}
export function look(s,selected){
 const list=allTargets(s).filter(o=>dist(o,s.player)<=REACH);
 if(selected){const picked=list.find(o=>o.id===selected);if(picked)return picked;}
 const p=s.player;
 return list.filter(o=>dist(o,p)<30||((o.x-p.x)*p.dx+(o.y-p.y)*p.dy)/Math.max(1,dist(o,p))>.24)
 .sort((a,b)=>dist(a,p)-dist(b,p))[0];
}
export function examine(s,o,actor=s.player){
 if(!o||dist(actor,o)>REACH)return false;
 actor.action='Examine';
 if(o.type==='cairn'||o.type==='headland'){s.survey[o.type]=true;settleQuests(s);}
 const book=actor===s.bot?s.botMemory:s.memory;
 if(actor===s.bot)s.botExamined=o.type;
 book[o.type]={name:name(o.type),note:notes[o.type],seenAt:new Date().toISOString()};
 return true;
}
function takeNode(n){
 if(!n?.left)return false;
 n.left--;if(n.left===n.cap-1)n.regen=n.type==='water'?9:15;
 return true;
}
export function pickup(s,o,actor=s.player){
 if(s.ended||actor.carry||!o||!items[o.type]||dist(actor,o)>REACH)return false;
 if(s.nodes.some(n=>n.id===o.id)){
  if(!takeNode(s.nodes.find(n=>n.id===o.id)))return false;
 }else{
  const i=s.dropped.findIndex(d=>d.id===o.id);if(i<0)return false;
  s.dropped.splice(i,1);
 }
 actor.carry=o.type;actor.action='Interact';return true;
}
export function store(s,actor=s.player){
 if(s.ended||!actor.carry||totals(actor)>=MAX)return false;
 const t=actor.carry;actor.inv[t]++;actor.carry=null;actor.action='Interact';return true;
}
export function release(s,throwIt=false,actor=s.player){
 if(s.ended||!actor.carry||s.dropped.length>=MAX_GROUND)return false;
 const range=throwIt?138:33, x=clamp(actor.x+actor.dx*range,138,825),y=clamp(actor.y+actor.dy*range,114,500);
 s.dropped.push({id:'d'+(++s.serial),type:actor.carry,region:s.region,x,y,startX:actor.x,startY:actor.y,born:s.t,air:throwIt?.36:0});
 actor.carry=null;actor.action='Interact';return true;
}
// Predict only reversible visuals for common object commands. Keep saved state authoritative.
export function objectPreview(world,operations){
 if(!operations.length)return world;
 const copy={...world,player:{...world.player,inv:{...world.player.inv}},nodes:world.nodes.map(n=>({...n})),dropped:[...world.dropped]};
 for(const op of operations){
  const a=copy.player, at=op.position;
  const actor={...a,...at};
  if(op.action==='pickup')pickup(copy,allTargets(copy).find(o=>o.id===op.target&&!o.pending),actor);
  if(op.action==='store')store(copy,actor);
  if((op.action==='drop'||op.action==='throw')&&release(copy,op.action==='throw',actor)){
   const o=copy.dropped.at(-1);o.born=op.t;o.pending=true;o.id='preview-'+op.id;
  }
  a.carry=actor.carry;a.action=actor.action;
 }
 return copy;
}
export function consume(s,t,actor=s.player){
 if(s.ended||!['berries','water','stew'].includes(t)||(actor.carry!==t&&actor.inv[t]<1))return false;
 if(actor.inv[t]>0)actor.inv[t]--;else actor.carry=null;
 if(t==='water')actor.water=clamp(actor.water+42,0,100);
 else actor.food=clamp(actor.food+(t==='stew'?72:actor.skill==='forager'?48:36),0,100);
 if(t==='stew'){actor.water=clamp(actor.water+32,0,100);actor.warmth=clamp(actor.warmth+20,0,100);}
 actor.action='Interact';return true;
}
export function craft(s,r,actor=s.player){
 if(recipeIssue(s,r,actor))return false;
 const v=recipes[r];
 for(const [t,n] of Object.entries(v.cost))actor.inv[t]-=n;
 if(v.item)actor.inv[v.item]++;
 if(v.build){s[v.build]=true;ev(s,v.name+' built.');}
 settleQuests(s);
 actor.action='Interact';return true;
}
export function trade(s,give,get){
 const a=s.player,b=s.bot;
 if(s.ended||dist(a,b)>REACH||!items[give]||a.inv[give]<1|| (get&&(!items[get]||b.inv[get]<1||get===give)))return 'Offer unavailable. Check the packs and stay close.';
 if(get==='water'&&b.water<38&&b.inv.water===1)return 'I’m low on water. I need to keep this one.';
 if(get==='berries'&&b.food<35&&b.inv.berries===1)return 'I’m low on food. Can we trade for something else?';
 if(!get&&totals(b)>=MAX)return 'My pack is full.';
 a.inv[give]--; b.inv[give]++;
 if(get){b.inv[get]--;a.inv[get]++;}
 b.action='Interact';return get?'Deal. Here’s your '+name(get).toLowerCase()+'.':'Thanks. I’ll put it to use.';
}
export function chat(s,msg){
 const a=s.player,b=s.bot;const q=msg.toLowerCase();
 if(dist(a,b)>REACH)return 'I’m out of range. Come a little closer.';
 s.botPause=s.t+6;
 if(/water|thirst|drink/.test(q))return b.inv.water?'I have spring water. Open Trade, or follow the bank to a blue spring.':'I’m out of water too. There’s a freshwater spring up north and another southeast.';
 if(/food|hungry|berr|eat/.test(q))return b.inv.berries?'I’ve got berries to trade. If you forage, pink bushes mark the edible ones.':'The pink bushes have berries. They grow back after a short wait.';
 if(/fire|craft|help|goal|wood/.test(q))return s.fire?'The signal is lit. We can rest by it, but keep eating and drinking.':'Bring three driftwood and one dry tinder to the camp ring. Tinder takes one more piece of wood.';
 if(/thank|nice|good job/.test(q))return 'Anytime. We’re better off looking out for each other.';
 if(/hello|^hi\b|^hey\b/.test(q))return 'Hey, partner. The camp is ours. Let’s make a signal before we run out of supplies.';
 if(/trade/.test(q))return 'Open Trade next to me to see what I can spare.';
 if(/come|wait|stay/.test(q)){s.botPause=s.t+14;return 'I’ll stay here a moment.';}
 return a.water<40?'Let’s talk by the spring. You’re getting low on water.':a.food<40?'I’m listening. You might want to eat something first.':s.fire?'Good moment to catch our breath. The fire’s holding.':'I’m here. Ask me about food, water, trade, or the signal fire.';
}
function botStep(s,dt){
 const b=s.bot;
 if(s.region==='far'&&s.tower.lever?.role===2){
  const op=s.tower.lever.id==='westlever'?'eastlever':'westlever';
  const target=shorePoints.find(p=>p.id===op);
  if(dist(target,b)>46)walk(b,target.x-b.x,target.y-b.y,dt,105);else journey(s,op,b);
  return;
 }
 if(s.t<s.botPause){b.action='Wait';return;}
 if(s.botTarget){
  const o=allTargets(s).find(v=>v.id===s.botTarget);
  if(o&&dist(o,b)>42){walk(b,o.x-b.x,o.y-b.y,dt,105);return;}
  if(o&&s.botExamined!==o.type){examine(s,o,b);s.think=s.t+.65;return;}
  if(o&&s.t<s.think)return;
  s.botTarget=null;
  if(o){
   if(o.type==='camp'){if(craft(s,'fire',b))b.action='Interact';}
   else if(pickup(s,o,b)){s.think=s.t+.7;return;}
  }
  s.think=s.t+.9;return;
 }
 if(s.t<s.think){if(b.action==='Move')b.action='Wait';return;}
 s.think=s.t+1;
 if(b.water<63&&consume(s,'water',b))return;
 if(b.food<60&&consume(s,'berries',b))return;
 if(b.carry){if(!store(s,b))release(s,false,b);return;}
 let need=b.water<64&&!b.inv.water?'water':b.food<61&&!b.inv.berries?'berries':null;
 if(!need&&s.region==='cove'&&s.t>24&&!s.fire){
  if(!b.inv.tinder&&b.inv.wood>=2){craft(s,'tinder',b);return;}
  if(b.inv.tinder&&b.inv.wood>=3){s.botTarget='camp';return;}
  need='wood';
 }
 if(!need)need=b.inv.berries<2?'berries':b.inv.water<2?'water':null;
 const next=need?activeNodes(s).filter(n=>n.type===need&&n.left).sort((a,c)=>dist(a,b)-dist(c,b))[0]:null;
 if(next&&totals(b)<MAX){s.botTarget=next.id;return;}
 b.action='Wait';
}
export function recoverCamp(s){
 if(!s.ended||s.victory)return false;
 s.ended=false;s.region='cove';s.tower.lever=null;s.botTarget=null;s.botPause=s.t+3;
 for(const [i,a] of [s.player,s.bot].entries()){
  a.x=s.camp.x+(i?24:-24);a.y=s.camp.y+36;a.dx=0;a.dy=-1;a.action='Wait';
  a.hp=Math.max(a.hp,75);a.food=Math.max(a.food,45);a.water=Math.max(a.water,55);a.warmth=Math.max(a.warmth,75);
 }
 ev(s,'The crew recovered at camp. Your progress and packs are intact.');
 return true;
}
export function tick(s,dt,auto=true,drain=true){
 if(s.ended)return;
 s.t+=dt;updateLever(s);
 for(const n of s.nodes)if(n.left<n.cap){n.regen-=dt;if(n.regen<=0){n.left++;n.regen=n.type==='water'?9:15;}}
 for(const a of [s.player,s.bot]){
  if(s.victory||!drain)continue;
  a.food=clamp(a.food-dt*.24,0,100);a.water=clamp(a.water-dt*.37,0,100);
  const nearCamp=s.region==='cove'&&dist(a,s.camp)<120;
  if(forecast(s.t)==='Cold rain'&&!(nearCamp&&(s.fire||s.shelter)))a.warmth=clamp(a.warmth-dt*(a.skill==='warden'?.85:1.7),0,100);
  else a.warmth=clamp(a.warmth+dt*(nearCamp&&s.shelter?5:nearCamp&&s.fire?3:.65),0,100);
  if(!a.food||!a.water||!a.warmth)a.hp=clamp(a.hp-dt*2.5,0,100);else if(s.fire&&nearCamp)a.hp=clamp(a.hp+dt*2.1,0,100);
 }
 if(!s.player.hp||!s.bot.hp){s.ended=true;ev(s,(!s.player.hp?'You':'Daedalus')+' collapsed. Recover at camp or start a new expedition.');return;}
 scoutStep(s,dt);
 if(auto)botStep(s,dt);
}
