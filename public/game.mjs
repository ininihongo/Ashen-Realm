import {W,H,REACH,MAX,MAX_GROUND,items,recipes,name,dist,newGame,walk,look,allTargets,tick,examine,pickup,store,release,consume,craft,trade,chat,upgrade,quests,skills,forecast,specialize,supply,recipeIssue,level,speedOf,stockLimit,landscape,scoutSpeech,scoutCommand,scoutQuestText,scoutJobText,journey,taskText,replayMotion,MOTION_MS,MOTION_STEPS,objectPreview,recoverCamp} from './model.mjs';
import {makeArt} from './art.mjs';
import {connect,playerOneKey,savedRoom,rememberRoom,forgetRoom,inviteLink} from './live.mjs';
const $=id=>document.getElementById(id);
let conn=null,net=null,mode='',room=savedRoom(),view=null;
let pendingObjects=[],overlay=null,objectId=0,radioUnread=0;
let local=null,path=[],pathMs=0,flyingMs=0,motionDirty=false,inMotion=false,motionAt=0,receivedAt=0;
const controls={
 has:()=>motionDirty||path.length>0,
 take:()=>{
  if(!controls.has())return null;
  const packet={region:s.region,path,active:inMotion};
  flyingMs=pathMs;path=[];pathMs=0;motionDirty=false;return packet;
 }
};
function resetMotion(){
 pendingObjects=[];overlay=null;local=null;path=[];pathMs=0;flyingMs=0;motionDirty=false;inMotion=false;motionAt=0;
}
const reality=()=>conn&&local?{...s,player:{...s.player,...local}}:s;
const course=()=>{
 const w=reality();
 return overlay?{...w,player:{...w.player,inv:overlay.player.inv,carry:overlay.player.carry},nodes:overlay.nodes,dropped:overlay.dropped}:w;
};
function syncObjects(){overlay=pendingObjects.length?objectPreview(reality(),pendingObjects):null;}
function roomPresence(v=net){
 if(v?.world?.ended)return 'The crew needs camp recovery. You can also use the radio.';
 if(!v?.online?.[3-v.role])return 'Partner away. Radio and food or drinks from your pack still work.';
 return v.survivalActive?'Both castaways are active.':'Both connected. Survival is on hold until both are playing.';
}
const focused=()=>look(course(),selected);
const oneKey=playerOneKey();
const soloKey='ember.solo.v2';
function readSolo(){
 try{const v=JSON.parse(localStorage.getItem(soloKey)||'null');return v?.player?.inv&&v?.bot?.inv?upgrade(v):null;}catch{return null;}
}
function writeSolo(){if(active&&!conn){try{localStorage.setItem(soloKey,JSON.stringify(s));}catch{}}}
let resume=readSolo(),lastSave=0;
const journalKey='ember-and-tide.notes.v1', botKey='ember-and-tide.daedalus-notes.v1', canvas=$('world'), draw=makeArt(canvas), dialog=$('dialog'), body=$('body');
let s=newGame(),active=false,started=false,keys=new Set(),selected=null,destination=null,hintEnd=0,history=[],lastTime=0,lastPaint=0,lastArt=0;
const esc=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function getNotes(key=journalKey){
 try{const raw=JSON.parse(localStorage.getItem(key)||'{}');return raw&&typeof raw==='object'&&!Array.isArray(raw)?raw:{}}catch{return {}}
}
function saveNotes(){try{localStorage.setItem(journalKey,JSON.stringify(s.memory));return true}catch{return false}}
s.memory=getNotes();s.botMemory=getNotes(botKey);
let botNotesCount=Object.keys(s.botMemory).length;
const nearby=()=>dist(local??s.player,s.bot)<=REACH;
function hint(text){$('notice').textContent=text;hintEnd=performance.now()+3900;}
function updateHtml(el,value){if(el.dataset.content!==value){el.innerHTML=value;el.dataset.content=value;}}
function hud(){
 const a=course().player,b=s.bot;
 const actor=(p,colour,title,sub)=>{
  let v='<div class="actor"><div class="actorname"><strong><span class="token" style="background:'+colour+'"></span>'+title+'</strong><span class="dim">'+sub+'</span></div>';
  for(const [label,k,c] of [['Health','hp','#e8887f'],['Food','food','#edba79'],['Water','water','#73d5dc'],['Warmth','warmth','#d7a1db']]){
   v+='<div class="meter"><span>'+label+'</span><progress aria-label="'+title+' '+label+'" value="'+Math.ceil(p[k])+'" max="100" style="--tone:'+c+'"></progress><b>'+Math.ceil(p[k])+'</b></div>';
  }
  return v+'<p class="fine">Lv. '+level(p)+' · '+p.xp+' XP'+(p.skill?' · '+skills[p.skill]?.name:'')+'</p></div>';
 };
 updateHtml($('playerStats'),actor(a,'#f2cd86',net?.role===1?'Daedalus (you)':'You','PLAYER '+(net?.role??2)));
 updateHtml($('botStats'),actor(b,'#96dfbc',net?.role===1?'Player 2':'Daedalus',conn?(net?.online?.[3-net?.role]?b.action.toUpperCase():'AWAY'):(active?b.action.toUpperCase():'WAITING')));
 $('room').hidden=!conn;
 $('recover').hidden=!(conn&&s.ended);
 $('survivalState').textContent=conn?(s.ended?'Recovery needed':s.victory?'Free play':net?.survivalActive?'Survival active':'Survival on hold'):'';
 $('chat').textContent=conn?'Radio'+(radioUnread?' · '+radioUnread:''):'Chat';
 let inv='';for(const [k,v] of Object.entries(items)){const useful=['berries','water','stew'].includes(k);
  inv+='<div class="packrow"><span><span style="color:'+v.color+'">'+v.icon+'</span> '+v.name+'</span><span>'+((useful&&(a.inv[k]||a.carry===k))?'<button data-eat="'+k+'">'+(k==='water'?'Drink':'Eat')+'</button> ':'')+'<strong>'+a.inv[k]+'</strong></span></div>';
 }
 updateHtml($('inventory'),inv);
 $('capacity').textContent=Object.values(a.inv).reduce((x,y)=>x+y,0)+' / '+MAX;
 const next=quests.find(q=>!s.quest[q.id]&&!q.locked?.(s));
 $('objective').textContent=next?.name??'Campaign complete';
 updateHtml($('regionTag'),s.region==='far'?'<b>02</b> FAR SHORE':'<b>01</b> NORTH COVE');
 $('subgoal').textContent=next?taskText(s,next):'A cutter answered your call. Explore in free play or start another expedition.';
 $('log').textContent=s.events.at(-1)??(conn?(!net?.online?.[3-net?.role]?'Waiting for Player '+(3-(net?.role??2))+'. The survival clock is paused.':'Both players connected in the same expedition.'):(active?(b.carry?'Daedalus is carrying '+name(b.carry).toLowerCase()+'.':'Forage, share supplies, and meet at camp.'):'Choose live mode or play with the bot.'));
 const sec=Math.floor(s.t);$('clock').textContent=String(Math.floor(sec/60)).padStart(2,'0')+':'+String(sec%60).padStart(2,'0')+' · '+forecast(s.t);
 const t=focused();
 $('target').textContent=t?name(t.type)+(t.cap?' · '+t.left+' / '+t.cap+' available':t.type==='camp'?(s.fire?' · lit':' · unlit'):''):'Face a resource or tap it to approach.';
 $('carry').textContent=a.carry?'Holding: '+name(a.carry):'';
 $('act').firstChild.textContent=t?.type==='camp'?(s.tower.open&&!s.victory?'Signal ':'Craft '):['landing','home'].includes(t?.type)?'Cross ':t?.type==='tower'?'Repair ':t?.type?.endsWith('lever')?'Hold ':t?.type==='bot'?'Interact ':t?.type==='scout'?'Talk ':landscape[t?.type]?'Survey ':t?'Pick up ':'Interact ';
 for(const id of ['exam','act','store','drop','throw','craft','chat','trade','journal','quests','supplies'])$(id).disabled=!active;
 for(const id of ['store','drop','throw'])$(id).disabled=!active||!a.carry;
}
function join(fresh=false){
 if(conn){conn.close();conn=null;net=null;view=null;resetMotion();s=newGame();s.memory=getNotes();s.botMemory=getNotes(botKey);botNotesCount=Object.keys(s.botMemory).length;history=[]; started=false;}
 if(s.ended||started){const m=s.memory,b=s.botMemory;s=newGame();s.memory=m;s.botMemory=b;history=[];}
 if(!fresh&&resume&&!resume.ended){s=resume;resume=null;s.memory={...getNotes(),...s.memory};}
 if(resume?.ended)resume=null;
 started=true;active=true;keys.clear();destination=null;selected=null;
 $('soloRecover').hidden=true;$('lobby').hidden=true;s.events.push('Daedalus: Try the berry bushes and blue springs. Then meet me at the camp ring.');
 hint('Connected · Player 2');writeSolo();hud();
}
function end(){
 if(conn){hint('A castaway collapsed. Choose Recover at camp to keep your progress.');return;}
 writeSolo();active=false;destination=null;selected=null;keys.clear();if(dialog.open)dialog.close();
 $('lobbyTitle').textContent='The tide came in';
 $('lobbyText').textContent=s.events.at(-1);
 $('lobbyFine').textContent='Your field notes will carry over.';
 $('join').textContent='Start over';$('soloRecover').hidden=false;$('lobby').hidden=false;hud();
}
function action(id){
 if(!active||dialog.open)return;
 const a=s.player,o=focused();
 if(conn){networkAction(id,o);return;}
 if(id==='exam'){
  if(!examine(s,o)){hint('Face something nearby, or click it to approach.');return;}
  hint(saveNotes()?name(o.type)+' added to field notes.':'Examined · storage unavailable in this browser');hud();return;
 }
 if(id==='act'){
  if(!o){hint('Nothing in reach. Walk toward an object or Daedalus.');return;}
  if(o.type==='bot'){openDialog('partner');return;}
  if(o.type==='scout'){openDialog('scout');return;}
  if(landscape[o.type]){action('exam');return;}
  if(mapAction(o))return;
  if(a.carry){hint('Store, put down, or throw what you are holding first.');return;}
  if(pickup(s,o)){selected=null;hint('Carrying '+name(a.carry)+'. R stores it.');}else hint('Nothing to pick up here yet.');
 }else if(id==='store'){hint(store(s)?'Item stored in your pack.':a.carry?'Your pack is full.':'You aren’t carrying anything.');}
 else if(id==='drop'||id==='throw'){hint(release(s,id==='throw')?(id==='throw'?'Thrown in the direction you’re facing.':'Set down in front of you.'):a.carry&&s.dropped.length>=MAX_GROUND?'Too many loose items. Store it or clear some ground first.':'Nothing in your hands.');}
 else openDialog(id);
 hud();
}
for(const id of ['exam','act','store','drop','throw','craft','chat','trade','journal','quests','supplies'])$(id).addEventListener('click',()=>action(id));
$('join').addEventListener('click',()=>join());
if(resume){
 $('join').textContent=resume.ended?'Start over':'Resume solo';
 $('soloRecover').hidden=!resume.ended;
}
$('soloRecover').addEventListener('click',()=>{
 if(resume?.ended)s=resume;
 resume=null;
 if(!recoverCamp(s))return;
 started=true;active=true;keys.clear();selected=null;destination=null;
 $('soloRecover').hidden=true;$('lobby').hidden=true;writeSolo();hud();
});
window.addEventListener('pagehide',writeSolo);
$('joinLive').addEventListener('click',()=>startLive(oneKey||room?.key));
$('room').addEventListener('click',()=>openDialog('room'));
$('recover').addEventListener('click',()=>openDialog('recover'));
if(room?.key&&!oneKey){$('joinLive').textContent='Rejoin live room';$('newLive').hidden=false;}
$('newLive').addEventListener('click',()=>openDialog('newLive'));
if(oneKey){$('joinLive').textContent='Join as Player 1';$('lobbyText').textContent='You have the Player 1 invite. Join this live expedition as Daedalus.';}

$('reset').addEventListener('click',()=>{
 if(conn){openDialog('room');return;}
 if(active){openDialog('reset');return;}
 if(resume||started)openDialog('reset');
});
canvas.addEventListener('pointerdown',e=>{
 if(!active||dialog.open)return;
 const b=canvas.getBoundingClientRect(),x=(e.clientX-b.left)*W/b.width,y=(e.clientY-b.top)*H/b.height;
 const target=allTargets(s).filter(a=>Math.hypot(x-a.x,y-(a.type==='wood'?a.y-20:['bot','scout'].includes(a.type)?a.y-11:a.type==='tower'?a.y-39:a.y))< (['camp','tower'].includes(a.type)?40:25))
   .sort((a,b)=>Math.hypot(x-a.x,y-a.y)-Math.hypot(x-b.x,y-b.y))[0];
 selected=target?.id??null;
 if(conn)advanceLive(performance.now());
 destination=target?{id:target.id}:{x:Math.min(825,Math.max(138,x)),y:Math.min(500,Math.max(114,y))};
});
const dir={w:[0,-1],a:[-1,0],s:[0,1],d:[1,0],arrowup:[0,-1],arrowleft:[-1,0],arrowdown:[0,1],arrowright:[1,0]};
const shortcuts={e:'act',q:'exam',r:'store',g:'drop',f:'throw',c:'craft',j:'journal',t:'trade',l:'quests'};
window.addEventListener('keydown',e=>{
 if(!active||dialog.open||e.ctrlKey||e.metaKey||e.altKey)return;
 const k=e.key.toLowerCase();
 if(dir[k]){e.preventDefault();if(conn)advanceLive(performance.now());keys.add(k);destination=null;selected=null;}
 if(shortcuts[k]){e.preventDefault();if(!e.repeat){if(conn)advanceLive(performance.now());action(shortcuts[k]);}}
});
window.addEventListener('keyup',e=>{
 if(conn&&keys.has(e.key.toLowerCase()))advanceLive(performance.now());
 keys.delete(e.key.toLowerCase());
 if(conn&&!keys.size&&!destination)stopLiveMotion();
});
window.addEventListener('blur',()=>{
 if(conn){advanceLive(performance.now());destination=null;stopLiveMotion();}
 keys.clear();
});
function stopLiveMotion(){
 if(inMotion){inMotion=false;motionDirty=true;}
 if(local?.action==='Move')local.action='Wait';
}
function advanceLive(now){
 const dt=motionAt?Math.max(0,Math.min(55,now-motionAt)):0;
 motionAt=now;
 if(!local||!net?.online?.[3-net.role]||s.ended||dialog.open||document.hidden){stopLiveMotion();return;}
 const a=local;
 let x=0,y=0,ms=dt;
 for(const k of keys){x+=dir[k][0];y+=dir[k][1];}
 if(!keys.size&&destination){
  const dest=destination.id?allTargets(s).find(t=>t.id===destination.id):destination;
  const d=dest?dist(a,dest):0;
  const stop=destination.id?36:0;
  if(!dest||d<=stop+.04){destination=null;stopLiveMotion();return;}
  x=dest.x-a.x;y=dest.y-a.y;ms=Math.min(ms,(d-stop)*1000/speedOf(s.player));
 }
 const mag=Math.hypot(x,y);
 if(!mag){stopLiveMotion();return;}
 if(!inMotion){inMotion=true;motionDirty=true;}
 ms=Math.min(ms,MOTION_MS-pathMs-flyingMs);
 if(ms<=0)return;
 x/=mag;y/=mag;
 const old=path.at(-1);
 if(old&&Math.abs(old[0]-x)<1e-6&&Math.abs(old[1]-y)<1e-6)old[2]+=ms;
 else if(path.length<MOTION_STEPS)path.push([x,y,ms]);else return;
 pathMs+=ms;
 walk(a,x,y,ms/1000,speedOf(s.player));
}
function step(dt,now){
 const a=s.player;
 if(conn){advanceLive(now);return;}
 if(dialog.open)return;
 let x=0,y=0;for(const k of keys){x+=dir[k][0];y+=dir[k][1];}
 if(x||y)walk(a,x,y,dt,speedOf(a));
 else if(destination){
  const dest=destination.id?allTargets(s).find(t=>t.id===destination.id):destination;
  if(!dest){destination=null;a.action='Wait';}
  else if(dist(a,dest)<(destination.id?41:4)){
   const d=dist(a,dest);if(d>1){a.dx=(dest.x-a.x)/d;a.dy=(dest.y-a.y)/d;}
   destination=null;a.action='Wait';
  }else walk(a,dest.x-a.x,dest.y-a.y,dt,speedOf(a));
 }else if(a.action==='Move')a.action='Wait';
 tick(s,dt);
 const n=Object.keys(s.botMemory).length;if(n!==botNotesCount){botNotesCount=n;try{localStorage.setItem(botKey,JSON.stringify(s.botMemory));}catch{}}
 if(s.ended)end();
}
function loop(now){
 const dt=Math.min(.05,Math.max(0,(now-lastTime)/1000));lastTime=now;
 if(active&&!document.hidden)step(dt,now);
 if(hintEnd&&hintEnd<now){hintEnd=0;$('notice').textContent='';}
 if(active&&!document.hidden&&now-lastArt>=(conn||s.player.action==='Move'||s.bot.action==='Move'?15:30)){
  const ease=1-Math.exp(-(now-lastArt)/65);lastArt=now;
  if(conn&&net){
   const b=s.bot, target={...b}, peer=net.peerMotion;
   const age=Math.min(.18,Math.max(0,(now-receivedAt)/1000));
   if(peer?.goal){
    const dx=peer.goal.x-b.x,dy=peer.goal.y-b.y,d=Math.hypot(dx,dy);
    walk(target,dx,dy,Math.min(age,d/speedOf(b)),speedOf(b));
   }else if(peer)walk(target,peer.dx,peer.dy,age,speedOf(b));
   if(!view)view={x:target.x,y:target.y};
   view.x+=(target.x-view.x)*ease;view.y+=(target.y-view.y)*ease;
   draw({...course(),t:s.t+(net.online[3-net.role]?Math.min(.22,(now-receivedAt)/1000):0),bot:{...b,...view}},focused());
  }else draw(s,focused());
 }
 if(now-lastSave>3000){lastSave=now;writeSolo();}
 if(now-lastPaint>130){hud();lastPaint=now;}
 requestAnimationFrame(loop);
}
function options(inv,skipEmpty=false){return Object.entries(items).filter(([k])=>!skipEmpty||inv[k]).map(([k,v])=>'<option value="'+k+'">'+v.name+' ('+inv[k]+')</option>').join('');}
function openDialog(m){
 if((['trade','partner'].includes(m)||m==='chat'&&!conn)&&!nearby()){hint('Walk up to Daedalus first.');return;}
 if(conn){advanceLive(performance.now());stopLiveMotion();}
 keys.clear();destination=null;mode=m;
 if(m==='room'){renderRoom();if(!dialog.open)dialog.showModal();return;}
 if(m==='craft')renderCraft();
 if(m==='scout')renderScout();
 if(m==='cross'){$('dialogTitle').textContent=s.region==='far'?'Return to North Cove':'Cross to the Far Shore';body.innerHTML='<p>'+(conn?'Both castaways must be near the crossing.':'Daedalus will come with you.')+'</p><button class="primary" data-route="cross">Cross together</button>';}
 if(m==='recover'){$('dialogTitle').textContent='Recover at camp'; body.innerHTML='<p>Return both players to North Cove and restore enough health and supplies to continue. Your packs, camp, quests and discoveries stay intact.</p><button class="primary" data-recover="yes">Recover both castaways</button>';}
 if(m==='signal'){$('dialogTitle').textContent='Send the homeward signal';body.innerHTML='<p>Use the tower chart to call a cutter. '+(conn?'Both castaways must be at camp.':'Finish the campaign, then explore at your own pace.')+'</p><div class="roomtools"><button class="primary" data-route="signal">Send signal</button><button data-panel="craft">Open crafting</button></div>';}
 if(m==='victory'){$('dialogTitle').textContent='Homeward Signal';body.innerHTML='<p><strong>Campaign complete.</strong> A cutter saw your signal and answered. You made it off the island together.</p><p>You can keep exploring without hunger, thirst, or cold.</p><button data-panel="quests">Review expedition journal</button>';}
 if(m==='quests')renderQuests();
 if(m==='supplies')renderSupplies();
 if(m==='journal'){
  $('dialogTitle').textContent='Field notes';
  const entries=book=>Object.values(book).map(e=>'<article class="entry"><strong>'+esc(e.name)+'</strong><p>'+esc(e.note)+'</p></article>').join('');
  body.innerHTML='<h3>Your discoveries</h3>'+(entries(s.memory)||'<p>Face a resource and press Q to examine it.</p>')+
    '<h3>Daedalus’s discoveries</h3>'+(entries(s.botMemory)||'<p>Nothing recorded yet.</p>');
 }
 if(m==='partner'){
  $('dialogTitle').textContent=net?.role===1?'Player 2':'Daedalus';body.innerHTML=(conn?'<p>Open chat or offer an item to your teammate.</p>':'<p>“Ready when you are.”</p>')+'<div class="sidebuttons"><button data-panel="chat">Chat</button><button data-panel="trade">Trade</button></div>';
 }
 if(m==='chat'){
  $('dialogTitle').textContent=(conn?'Radio · ':'Talk to ')+(net?.role===1?'Player 2':'Daedalus');
  radioUnread=0;hud();
  if(!conn&&!history.length)history.push(['Daedalus','Hey, partner. Ask me about food, water, trade, or the signal fire.']);
  body.innerHTML=(conn?'<p class="dim" id="radioStatus">'+roomPresence()+'</p>':'')+'<div class="talklog" id="talklog" aria-live="polite"></div><form id="talkform" class="talkform"><input id="speech" maxlength="160" autocomplete="off" aria-label="Message to partner" placeholder="Ask me something"><button class="primary">Send</button></form><p id="sendStatus" aria-live="polite"></p>';
  renderChat();
  $('talkform').addEventListener('submit',async e=>{
   e.preventDefault();
   const el=$('speech'),msg=el.value.trim(),button=e.currentTarget.querySelector('button');
   if(!msg||button.disabled)return;
   if(conn){
    button.disabled=true;$('sendStatus').textContent='Sending…';
    const result=await command({action:'chat',text:msg},false);
    button.disabled=false;
    if($('speech')!==el)return;
    if(result?.actionOk&&el.value.trim()===msg)el.value='';
    $('sendStatus').textContent=result?.actionOk?(net?.online?.[3-net.role]?'Sent.':'Saved for their return.'):(result?.message||'Could not send. Your message is still here.');
    return;
   }
   history.push(['You',msg],['Daedalus',chat(s,msg)]);history=history.slice(-30);el.value='';renderChat();
  });
 }
 if(m==='trade'){if(conn)renderLiveTrade();else renderTrade();}
 if(m==='newLive'){
  $('dialogTitle').textContent='Start a new live expedition?';body.innerHTML='<p>This browser will replace its rejoin shortcut. The old room is not deleted.</p><button class="primary" data-new-live="yes">Start a new live room</button>';
 }
 if(m==='reset'){
  $('dialogTitle').textContent='Start over?';body.innerHTML='<p>This resets the island and both inventories. Your field notes stay on this browser.</p><button class="primary" data-reset="yes">Start a fresh game</button>';
 }
 if(!dialog.open)dialog.showModal();
 if(m==='chat')$('speech').focus();
}
function renderChat(){const el=$('talklog');el.innerHTML=history.map(([n,v])=>'<div class="talkline"><strong>'+esc(n)+'</strong> '+esc(v)+'</div>').join('');el.scrollTop=el.scrollHeight;}
function renderCraft(message=''){
 $('dialogTitle').textContent='Crafting';
 body.innerHTML='<p class="dim">Use materials in your pack. Structures are shared.</p>'+Object.entries(recipes).map(([k,r])=>{
  const issue=recipeIssue(course(),k);
  const cost=Object.entries(r.cost).map(([t,n])=>n+' '+name(t).toLowerCase()).join(' + ');
  return '<div class="recipe"><strong>'+r.name+'</strong><p>'+r.desc+'</p><p>'+cost+'</p><button class="primary" data-recipe="'+k+'" '+(issue?'disabled':'')+'>'+(issue||'Craft '+r.name.toLowerCase())+'</button></div>';
 }).join('')+'<p aria-live="polite">'+esc(message)+'</p>';
}
function renderQuests(message=''){
 const a=s.player;
 $('dialogTitle').textContent='Expedition journal';
 body.innerHTML='<p>Level '+level(a)+' · '+a.xp+' XP. Milestone rewards go to both castaways.</p>'+
 quests.map(q=>'<article class="entry"><strong>'+(s.quest[q.id]?'✓ ':'')+q.name+'</strong><p>'+taskText(s,q)+' · '+q.reward+' XP</p></article>').join('')+
 (scoutJobText(s)?'<p>Sable: '+scoutJobText(s)+' Delivered: '+s.scout.delivered+' berries.</p>':'')+
 '<h3>Specialization</h3>'+(a.skill?'<p>'+skills[a.skill].name+' · '+skills[a.skill].desc+'</p>':
 '<p>Pick one permanent trait at level 2.</p>'+Object.entries(skills).map(([k,v])=>'<div class="recipe"><strong>'+v.name+'</strong><p>'+v.desc+'</p><button data-skill="'+k+'" '+(level(a)<2?'disabled':'')+'>Choose '+v.name+'</button></div>').join(''))+
 '<p aria-live="polite">'+esc(message)+'</p>';
}
function renderScout(message=''){
 const q=s.scout;
 const close=dist(local??s.player,q)<=REACH;
 const button=(k,label,disabled=false)=>'<button data-scout="'+k+'" '+(!close||disabled?'disabled':'')+'>'+label+'</button>';
 $('dialogTitle').textContent='Sable · Shore scout';
 const buttons=q.phase==='choice'?button('recruit','Offer a place at camp')+button('escort','Walk the shoreline'):
 q.phase==='arrived'?button('finish','Mark the tide stair'):
 q.phase==='working'&&q.branch==='recruit'?button('stew',q.paid.stew?'Broth delivered':'Hand over berry broth',q.paid.stew||!s.player.inv.stew)+button('water',q.paid.water?'Water delivered':'Hand over spring water',q.paid.water||!s.player.inv.water):'';
 body.innerHTML='<p class="scout-speech">'+esc(scoutSpeech(s))+'</p><p class="dim">'+esc(scoutQuestText(s))+'</p>'+
 (close?'':'<p>Move closer to Sable to continue.</p>')+'<div class="roomtools">'+buttons+'</div>'+
 (q.phase==='working'&&q.branch==='escort'?'<button data-scout="follow">Return to the trail</button>':'')+
 '<p aria-live="polite">'+esc(message)+'</p>';
}
function renderSupplies(message=''){
 $('dialogTitle').textContent='Camp supply chest';
 if(!s.cache){body.innerHTML='<p>Craft a supply chest at the camp ring first.</p><button data-panel="craft">Open crafting</button>';return;}
 const close=s.region==='cove'&&dist(local??s.player,s.camp)<=REACH;
 const total=Object.values(s.stock).reduce((a,b)=>a+b,0);
 body.innerHTML='<p>'+total+' / '+stockLimit+' shared slots. '+(close?'Each transfer moves one item.':'Go to the camp ring to transfer supplies.')+'</p>'+
 Object.keys(items).filter(k=>s.stock[k]||s.player.inv[k]).map(k=>'<div class="recipe"><strong>'+name(k)+'</strong><p>Chest: '+s.stock[k]+' · Pack: '+s.player.inv[k]+'</p><button data-item="'+k+'" data-transfer="deposit" '+(!close||!s.player.inv[k]||total>=stockLimit?'disabled':'')+'>Deposit</button> <button data-item="'+k+'" data-transfer="withdraw" '+(!close||!s.stock[k]||Object.values(s.player.inv).reduce((a,b)=>a+b,0)>=MAX?'disabled':'')+'>Withdraw</button></div>').join('')+
 '<p aria-live="polite">'+esc(message)+'</p>';
}
function renderTrade(message=''){
 const your=options(s.player.inv,true),theirs=options(s.bot.inv,true);
 $('dialogTitle').textContent='Trade with Daedalus';
 body.innerHTML='<p class="dim">Offer one stored item. Pick an item in return, or offer a gift.</p><form id="tradeform" class="trades"><label>You give<select id="give" '+(!your?'disabled':'')+'>'+ (your||'<option>Pack is empty</option>')+'</select></label><label>You get<select id="get"><option value="">Nothing (gift)</option>'+theirs+'</select></label><button class="primary" '+(!your?'disabled':'')+'>Send offer</button></form><p aria-live="polite">'+esc(message)+'</p>';
 $('tradeform').addEventListener('submit',e=>{e.preventDefault();const give=$('give').value,get=$('get').value;const reply=trade(s,give,get);s.events.push('Daedalus: '+reply);s.events=s.events.slice(-20);renderTrade(reply);hud();});
}
body.addEventListener('click',e=>{
 const d=e.target.closest('button')?.dataset;if(!d)return;
 if(d.panel)openDialog(d.panel);
 if(d.liveTrade)command({action:d.liveTrade}).then(v=>{if(mode==='trade')renderLiveTrade(v?.message);});
 if(d.leave)leaveLive();
 if(d.recover)command({action:'recover'}).then(v=>{if(v?.actionOk&&dialog.open&&mode==='recover')dialog.close();});
 if(d.copy){
  const v=d.copy==='code'?room?.invite:inviteLink(room?.invite);
  if(v)navigator.clipboard.writeText(v).then(()=>{const t=$('copyStatus');if(t)t.textContent='Copied.';}).catch(()=>{const t=$('copyStatus');if(t)t.textContent='Select and copy the code above.';});
 }
 if(d.newLive){dialog.close();startLive(undefined,true);}
 if(d.reset){resume=null;dialog.close();join(true);}
 if(d.route)takeRoute(d.route);
 if(d.scout){
  if(d.scout==='follow'||d.scout==='escort'&&!conn){
   if(d.scout==='escort'){const [ok,reply]=scoutCommand(s,d.scout);if(!ok){renderScout(reply);return;}writeSolo();hint('Stay close to Sable.');}
   dialog.close();return;
  }
  if(conn)command({action:'scout',choice:d.scout}).then(v=>{
   if(mode!=='scout')return;
   if(v?.actionOk&&d.scout==='escort')dialog.close();else renderScout(v?.message);
  });
  else{const [,reply]=scoutCommand(s,d.scout);writeSolo();renderScout(reply);hud();}
 }
 if(d.skill){
  if(conn)command({action:'specialize',skill:d.skill}).then(v=>{if(mode==='quests')renderQuests(v?.message);});
  else{specialize(s,d.skill);writeSolo();renderQuests();hud();}
 }
 if(d.transfer){
  if(conn)command({action:'supply',transfer:d.transfer,item:d.item}).then(v=>{if(mode==='supplies')renderSupplies(v?.message);});
  else{const ok=supply(s,d.transfer,d.item);writeSolo();renderSupplies(ok?'Supply chest updated.':'The transfer is not available.');hud();}
 }
 if(d.recipe&&conn){command({action:'craft',recipe:d.recipe}).then(v=>{if(mode==='craft')renderCraft(v?.message);});return;}
 if(d.recipe){const ok=craft(s,d.recipe);renderCraft(ok?'Crafted '+recipes[d.recipe].name+'.':'Crafting requirements not met.');hud();}
});
$('inventory').addEventListener('click',e=>{
 const k=e.target.closest('button')?.dataset.eat;
 if(k&&active&&conn){command({action:'eat',item:k});return;}
 if(k&&active&&consume(s,k)){hint('Consumed '+name(k)+'.');writeSolo();hud();}
});
$('close').addEventListener('click',()=>dialog.close());
dialog.addEventListener('close',()=>{keys.clear();mode='';});
hud();draw(s,null);requestAnimationFrame(loop);

function applyRemote(v,flight,completed){
 const prev=net;net=v;
 if(completed)pendingObjects=pendingObjects.filter(op=>op.id!==completed);
 const w=v.world, role=v.role;
 s=role===1?{...w,player:w.bot,bot:w.player,memory:w.botMemory,botMemory:w.memory,liveRole:1}:w;
 const recovered=prev?.world.ended&&!w.ended;
 const jumped=prev&&(prev.world.region!==w.region||recovered);
 if(jumped||(!v.online[3-role]&&prev?.online?.[3-role])){
  view=null;selected=null;destination=null;keys.clear();resetMotion();
  if(jumped&&dialog.open&&mode!=='room'&&mode!=='chat')dialog.close();
  if(recovered)hint('Recovered at camp. Your progress is intact.');
 }
 local={x:s.player.x,y:s.player.y,dx:s.player.dx,dy:s.player.dy,action:s.player.action,skill:s.player.skill};
 receivedAt=performance.now();
 if(v.online[3-role]&&!w.ended){
  flyingMs=!jumped&&flight?.region===s.region?flight.path.reduce((n,x)=>n+x[2],0):0;
  if(flyingMs)replayMotion(local,flight.path);
  replayMotion(local,path);
  if(!inMotion&&local.action==='Move')local.action='Wait';
 }
 syncObjects();
 if(prev&&!prev.world.victory&&w.victory&&active)openDialog('victory');
 if(prev&&prev.online[3-role]!==v.online[3-role])hint(v.online[3-role]?'Partner connected. You’re on the same island.':'Partner away. You can drink, eat, or use the radio.');
 if($('radioStatus'))$('radioStatus').textContent=roomPresence(v);
 if(v.messages.length){
  const latest=v.messages.at(-1),old=prev?.messages.at(-1);
  history=v.messages.map(m=>[m.role===role?'You':role===1?'Player 2':'Daedalus',m.text]);
  const changed=!old||latest.id!==old.id||latest.text!==old.text||latest.role!==old.role||v.messages.length!==prev?.messages.length;
  if(changed){
   if(dialog.open&&mode==='chat'){radioUnread=0;renderChat();}
   else{
    const fresh=latest.id?v.messages.filter(m=>m.id>(old?.id??0)&&m.role!==role):latest.role!==role?[latest]:[];
    if(fresh.length){radioUnread=Math.min(24,radioUnread+fresh.length);hint((role===1?'Player 2: ':'Daedalus: ')+fresh.at(-1).text);}
   }
  }
 }
 const offerChanged=JSON.stringify(prev?.offer??null)!==JSON.stringify(v.offer??null);
 if(offerChanged&&v.offer?.from===3-role)hint('Your partner sent a trade offer. Open Trade to respond.');
 if(mode==='trade'&&dialog.open&&offerChanged)renderLiveTrade();
 if(prev&&dialog.open){
  if(mode==='quests'&&(JSON.stringify(prev.world.quest)!==JSON.stringify(w.quest)||prev.world.scout.phase!==w.scout.phase||prev.world.scout.branch!==w.scout.branch||prev.world.scout.delivered!==w.scout.delivered||prev.world.winch!==w.winch))renderQuests();
  if(mode==='scout'&&(prev.world.scout.phase!==w.scout.phase||prev.world.scout.branch!==w.scout.branch||JSON.stringify(prev.world.scout.paid)!==JSON.stringify(w.scout.paid)))renderScout();
  if(mode==='supplies'&&(prev.world.cache!==w.cache||JSON.stringify(prev.world.stock)!==JSON.stringify(w.stock)))renderSupplies();
 }
 if(mode==='room'&&dialog.open&&$('roomStatus'))$('roomStatus').textContent=roomPresence(v);
 if(prev&&!prev.world.ended&&w.ended)end();
 hud();
}
async function startLive(key,fresh=false){
 if(conn||active)return;
 $('joinLive').disabled=true;$('join').disabled=true;
 resetMotion();radioUnread=0;history=[];
 conn=connect(applyRemote,text=>{if(active)hint(text);},controls);
 try{
  const v=await conn.start(key);
  if(v.role===2){
   room={key:v.key??key,invite:v.invite??(fresh?null:room?.invite)};
   rememberRoom(room);
  }
  started=true;active=true;selected=null;view=null;
  $('lobby').hidden=true;hud();
  if(v.world.ended){openDialog('recover');}
  else if(v.role===2&&!key&&!v.online[1])openDialog('room');
  else hint(v.online[3-v.role]?'Connected to live expedition':'Partner away. You can eat or drink while waiting.');
 }catch(e){
  conn.close();conn=null;net=null;
  if(/missing or expired/.test(e.message)&&!oneKey){forgetRoom();room=null;$('newLive').hidden=true;}
  $('lobbyText').textContent=e.message;$('joinLive').textContent=room?.key?'Rejoin live room':'Connect live';
 }finally{$('joinLive').disabled=false;$('join').disabled=false;}
}
async function command(args,show=true){
 if(!conn)return;
 let marker=null;
 if(['pickup','store','drop','throw'].includes(args.action)){
  if(!net?.online?.[3-net.role]){if(show)hint('The expedition is paused. You can still use the radio.');return;}
  if(pendingObjects.length>=6){hint('Waiting for the last actions to sync.');return;}
  const {x,y,dx,dy}=local??s.player;
  marker=++objectId;pendingObjects.push({...args,id:marker,position:{x,y,dx,dy},t:s.t});
  syncObjects();hud();
 }
 try{
  const v=await conn.send(args,marker);
  if(show&&v.message)hint(v.message);
  if(v.actionOk&&args.action==='examine'){
   const k=v.role===1?botKey:journalKey;
   try{localStorage.setItem(k,JSON.stringify({...getNotes(k),...s.memory}));}catch{}
  }
  return v;
 }catch(e){
  if(marker){pendingObjects=pendingObjects.filter(op=>op.id!==marker);syncObjects();hud();}
  if(show)hint(e.message);
 }
}
function mapAction(o){
 if(o.type==='camp'){openDialog(s.tower.open&&!s.victory?'signal':'craft');return true;}
 if(o.type==='tower'){openDialog('craft');return true;}
 if(['landing','home'].includes(o.type)){openDialog('cross');return true;}
 if(['westlever','eastlever'].includes(o.type)){takeRoute(o.type);return true;}
 return false;
}
async function takeRoute(route){
 if(conn){
  const v=await command({action:'journey',route});
  if(v?.actionOk&&route==='cross'&&dialog.open&&mode==='cross')dialog.close();
  return;
 }
 const [ok,msg]=journey(s,route);hint(msg);
 if(ok){
  if(route==='cross'){selected=null;destination=null;keys.clear();dialog.close();}
  if(route==='signal')openDialog('victory');
  writeSolo();hud();
 }
}
function networkAction(id,o){
 if(id==='act'){
  if(!o){hint('Nothing in reach.');return;}
  if(mapAction(o))return;
  if(o.type==='bot'){openDialog('partner');return;}
  if(o.type==='scout'){openDialog('scout');return;}
  if(landscape[o.type]){networkAction('exam',o);return;}
  if(o.pending){hint('Waiting for this item to sync.');return;}
  command({action:'pickup',target:o.id});return;
 }
 if(id==='exam'){if(!o){hint('Nothing in reach.');return;}command({action:'examine',target:o.id});return;}
 if(['store','drop','throw'].includes(id)){command({action:id});return;}
 openDialog(id);
}
function renderRoom(){
 $('dialogTitle').textContent='Live expedition';
 const role=net?.role??2,invite=role===2?room?.invite:null;
 body.innerHTML='<p id="roomStatus" class="roomstatus">'+roomPresence()+'</p>'+
 (invite?'<p>Paste this Player 1 code into your chat with Daedalus. The invite link also works in another browser signed in to this private Site.</p><code class="roomcode">'+esc(invite)+'</code><div class="roomtools"><button data-copy="code">Copy Player 1 code</button><button data-copy="link">Copy invite link</button></div><p id="copyStatus" aria-live="polite"></p>':'')+
 '<div class="roomtools"><button data-panel="chat">Open radio</button>'+(s.ended?'<button data-panel="recover">Recover at camp</button>':'')+'<button data-leave="yes">Leave room</button></div>';
}
async function leaveLive(){
 if(dialog.open)dialog.close();
 const c=conn;if(!c)return;
 await command({action:'leave'},false);if(conn!==c)return;
 conn.close();conn=null;net=null;resetMotion();active=false;started=false;view=null;selected=null;history=[];s=newGame();s.memory=getNotes();s.botMemory=getNotes(botKey);botNotesCount=Object.keys(s.botMemory).length;
 $('lobby').hidden=false;$('newLive').hidden=!room?.key||!!oneKey;$('joinLive').textContent=oneKey?'Join as Player 1':room?.key?'Rejoin live room':'Connect live';$('join').textContent=resume?'Resume solo':'Play with bot';
 $('lobbyText').textContent=oneKey?'Join this live expedition as Daedalus.':'Play a live expedition in two browsers, or start now with the offline companion.';
 $('lobbyFine').textContent='Live mode starts when both players connect';
 hud();
}
function renderLiveTrade(message=''){
 const a=s.player,b=s.bot,o=net?.offer,role=net?.role??2;
 $('dialogTitle').textContent='Live trade';
 if(o){
  const outgoing=o.from===role;
  body.innerHTML='<p>'+esc((outgoing?'You offered ':'Your partner offers ')+name(o.give)+(o.want?' for '+name(o.want):' as a gift')+'.')+'</p><div class="roomtools">'+(!outgoing?'<button class="primary" data-live-trade="accept">Accept</button>':'')+'<button data-live-trade="decline">'+(outgoing?'Withdraw':'Decline')+'</button></div><p aria-live="polite">'+esc(message)+'</p>';return;
 }
 const yours=options(a.inv,true);
 body.innerHTML='<p>Send a trade offer. Nothing changes hands until your partner accepts.</p><form id="tradeform" class="trades"><label>You give<select id="give">'+(yours||'<option>Pack is empty</option>')+'</select></label><label>You get<select id="get"><option value="">Nothing (gift)</option>'+options(b.inv,true)+'</select></label><button class="primary" '+(!yours?'disabled':'')+'>Send offer</button></form><p aria-live="polite">'+esc(message)+'</p>';
 $('tradeform').addEventListener('submit',async e=>{e.preventDefault();const v=await command({action:'offer',give:$('give').value,want:$('get').value});if(mode==='trade')renderLiveTrade(v?.message);});
}
