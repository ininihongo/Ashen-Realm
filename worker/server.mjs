import {W,H,REACH,MAX_GROUND,items,name,dist,clamp,newGame,walk,tick,allTargets,examine,pickup,store,release,consume,craft,upgrade,recipeIssue,supply,specialize,skills,recipes,speedOf,forecast,quests,scoutCommand,scoutQuestText,scoutJobText,journey,taskText,replayMotion,MOTION_MS,MOTION_STEPS,recoverCamp} from '../public/model.mjs';

const API='/api/expedition';
const ENGAGED=16_000, SEEN=75_000, LIFE=14*24*60*60_000;
const SECRET=/^[0-9a-f]{32}$/;
const random=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join('');
const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const player=(w,role)=>role===1?w.bot:w.player;
const peer=(w,role)=>player(w,3-role);
const online=(g,n,i)=>!!g.seen[i]&&n-g.seen[i]<SEEN;
const survival=(g,n)=>!g.world.ended&&!g.world.victory&&n>=(g.safeUntil??0)&&
 [1,2].every(i=>online(g,n,i)&&g.engaged?.[i]>0&&n-g.engaged[i]<ENGAGED);
const wakesSurvival=new Set(['move','examine','pickup','store','drop','throw','eat','craft','offer','accept','decline','supply','specialize','scout','journey']);
const bounded=(a,x,limit=24)=>{a.push(x);if(a.length>limit)a.shift();};
const mapPoints={camp:[479,270],north_spring:[403,154],east_spring:[701,438],west_berries:[317,229],east_berries:[657,258],north_wood:[246,166],south_wood:[586,449],cairn:[543,135],headland:[809,303],west_reeds:[205,297],east_flint:[752,309]};
const farMap={home:[172,465],tower:[566,207],westlever:[455,218],eastlever:[676,218],lookout:[284,330],far_water:[324,406],far_wood:[414,390],far_reeds:[212,363],far_flint:[733,263]};
const allowed=['status','wait','move','examine','pickup','store','drop','throw','eat','craft','chat','offer','accept','decline','supply','specialize','scout','journey','recover','leave'];
function advance(g,now){
 const w=g.world, dt=online(g,now,1)&&online(g,now,2)?clamp((now-g.at)/1000,0,1.5):0;
 if(!dt)return;
 let time=dt;
 while(time>0&&!w.ended){
  const step=Math.min(.05,time);time-=step;
  for(const i of [1,2]){
   const p=player(w,i), goal=g.goals[i];if(!goal)continue;
   const remaining=dist(p,goal);
   if(remaining<2){p.action='Wait';g.goals[i]=null;continue;}
   walk(p,goal.x-p.x,goal.y-p.y,Math.min(step,remaining/speedOf(p)),speedOf(p));
  }
  tick(w,step,false,survival(g,now-time*1000));
 }
 if(g.offer && w.t-g.offer.t>45)g.offer=null;
}
function browserMotion(g,role,packet,now){
 if(!packet||typeof packet!=='object'||typeof packet.id!=='string'||!(/^[a-z0-9-]{1,48}$/).test(packet.id)
   ||!Array.isArray(packet.path)||packet.path.length>MOTION_STEPS||typeof packet.active!=='boolean')return;
 const path=packet.path;
 if(path.some(x=>!Array.isArray(x)||x.length!==3||!x.every(Number.isFinite)||Math.max(Math.abs(x[0]),Math.abs(x[1]))>1||Math.hypot(x[0],x[1])<.5||x[2]<=0||x[2]>MOTION_MS))return;
 g.motion??=[null,null,null];
 const prior=g.motion[role];
 if(prior?.id===packet.id)return false;
 const actor=player(g.world,role), together=online(g,now,1)&&online(g,now,2);
 let credit=Math.min(MOTION_MS,70+(prior?Math.max(0,now-prior.at)+prior.credit-70:Math.max(0,now-g.seen[role])));
 // An accepted packet advances only the caller and can never preload extra speed.
 const active=packet.active&&packet.region===g.world.region&&together&&!g.world.ended;
 if(packet.region===g.world.region&&together&&!g.world.ended){
  g.goals[role]=null;
  const traveled=replayMotion(actor,path,credit);credit-=traveled;
  if(traveled>0)g.engaged[role]=now;
  actor.action=active?'Move':'Wait';
 }else credit=70;
 g.motion[role]={id:packet.id,at:now,credit,active};
 updateLever(g.world);
}
function execute(g,i,args){
 const w=g.world,a=player(w,i),b=peer(w,i),action=args.action;
 const near=dist(a,b)<=REACH;
 const target=allTargets(w).filter(o=>dist(o,a)<=REACH&&o.id!=='bot').sort((x,y)=>dist(x,a)-dist(y,a)).find(x=>!args.target||x.id===args.target);
 if(w.ended&&!['chat','wait','status','leave','recover'].includes(action))return [false,'The expedition is over. Start a fresh room.'];
 let ok=false;
 switch(action){
 case 'status': return [true,''];
 case 'leave': g.engaged[i]=0;if(g.motion?.[i])g.motion[i].active=false;g.seen[i]=0;g.goals[i]=null;a.action='Wait';return [true,'Left the room.'];
 case 'recover':
  if(!recoverCamp(w))return [false,'Nobody needs camp recovery.'];
  g.goals=[null,null,null];g.offer=null;g.engaged=[0,0,0];g.motion=null;g.safeUntil=g.at+8000;
  return [true,'Recovered at camp. Your progress and packs are intact.'];
 case 'wait': g.goals[i]=null;a.action='Wait';return [true,'Holding position.'];
 case 'move':{
  let x=args.x,y=args.y;
  const places=w.region==='far'?farMap:mapPoints;
  if(Object.hasOwn(places,args.place)){[x,y]=places[args.place];}
  if(args.place==='partner'){x=b.x;y=b.y;}
  if(['scout','landing'].includes(args.place)){
   const spot=allTargets(w).find(t=>t.id===args.place);
   if(spot){x=spot.x;y=spot.y;}
  }
  if(!Number.isFinite(x)||!Number.isFinite(y))return [false,'Choose a destination on the island.'];
  const goal={x:clamp(x,138,825),y:clamp(y,114,500)};
  if(args.target&&!args.place){const d=dist(a,goal);if(d>40){goal.x+=40*(a.x-goal.x)/d;goal.y+=40*(a.y-goal.y)/d;}else{goal.x=a.x;goal.y=a.y;}}
  g.goals[i]=goal; a.action='Move';return [true,'Moving.'];
 }
 case 'examine': {
  const o=args.target==='bot'&&near?{type:'bot',x:b.x,y:b.y}:target;
  ok=examine(w,o,a);
  return [ok,ok?'Recorded in field notes.':'Nothing in reach.'];
 }
 case 'pickup': ok=pickup(w,target,a);return [ok,ok?'Holding '+name(a.carry)+'.':'No available resource in reach, or your hands are full.'];
 case 'store': ok=store(w,a);return [ok,ok?'Item stored.':'Nothing in hand, or your pack is full.'];
 case 'drop': case 'throw': ok=release(w,action==='throw',a);return [ok,ok?(action==='throw'?'Thrown.':'Set down.'):a.carry&&w.dropped.length>=MAX_GROUND?'Too many loose items. Store it or clear some ground first.':'Nothing in hand.'];
 case 'eat': ok=consume(w,args.item,a);return [ok,ok?('Consumed '+name(args.item)+'.'):'That supply isn’t in your pack or hand.'];
 case 'craft': {
  const issue=recipeIssue(w,args.recipe,a);
  if(issue)return [false,issue+'.'];
  return [craft(w,args.recipe,a),'Crafted '+recipes[args.recipe].name+'.'];
 }
 case 'scout': return scoutCommand(w,args.choice,a);
 case 'journey': {
  const result=journey(w,args.route,a,true);
  if(result[0]&&args.route==='cross'){g.goals=[null,null,null];g.offer=null;for(const m of g.motion??[])if(m)m.active=false;}
  return result;
 }
 case 'supply': ok=supply(w,args.transfer,args.item,a);return [ok,ok?'Supply chest updated.':'Check distance to camp, available items and capacity.'];
 case 'specialize': ok=specialize(w,args.skill,a);return [ok,ok?'Specialized as '+skills[args.skill].name+'.':'Reach level 2 and choose an unused specialization.'];
 case 'chat':{
  const msg=typeof args.text==='string'?args.text.trim().slice(0,160):'';
  if(!msg)return [false,'Enter a message.'];
  g.messageSeq=(g.messageSeq??g.messages.at(-1)?.id??g.messages.length)+1;
  bounded(g.messages,{role:i,text:msg,id:g.messageSeq});return [true,'Radio message saved.'];
 }
 case 'offer':{
  const {give,want}=args;
  if(!near||g.offer||!Object.hasOwn(items,give)||!a.inv[give]|| (want&&(!Object.hasOwn(items,want)||give===want||!b.inv[want])))return [false,'Offer unavailable. Check the packs, range, and pending offers.'];
  g.offer={from:i,give,want:want||'',t:w.t};return [true,'Offer sent.'];
 }
 case 'accept':case 'decline':{
  const o=g.offer;if(!o || (action==='accept'&&o.from===i))return [false,'No incoming offer.'];
  if(action==='decline'){g.offer=null;return [true,o.from===i?'Offer withdrawn.':'Offer declined.'];}
  if(!near||!b.inv[o.give]||(o.want&&!a.inv[o.want])||(!o.want&&Object.values(a.inv).reduce((x,y)=>x+y,0)>=12))return [false,'Trade no longer available. Check supplies and range.'];
  b.inv[o.give]--;a.inv[o.give]++;
  if(o.want){a.inv[o.want]--;b.inv[o.want]++;}
  g.offer=null;bounded(w.events,'Trade completed.');return [true,'Trade completed.'];
 }
 }
 return [false,'Unknown action.'];
}
function state(g,role,now){
 const other=3-role, p=player(g.world,other), goal=g.goals[other], pulse=g.motion?.[other];
 const onlineNow=[null,online(g,now,1),online(g,now,2)];
 const peerMotion=onlineNow[other]&&onlineNow[role]?(goal?{goal}:pulse?.active&&now-pulse.at<420&&p.action==='Move'?{dx:p.dx,dy:p.dy}:null):null;
 return {role,online:onlineNow,world:g.world,survivalActive:survival(g,now),messages:g.messages,offer:g.offer,ack:g.motion?.[role]?.id??null,peerMotion};
}
async function dispatch(db,args,requiredRole){
 if(args.action==='create'&&!requiredRole){
  const p1=random(),p2=random(),roomId=random(), now=Date.now(),world=newGame();
  const g={world,messages:[],seen:[0,0,now],goals:[null,null,null],engaged:[0,0,0],at:now,receipts:[null,null,null],offer:null};
  await db.prepare("DELETE FROM rooms WHERE id IN (SELECT id FROM rooms WHERE updated < ? AND substr(id,1,1)!='r' LIMIT 50)").bind(now-LIFE).run();
  await db.prepare('INSERT INTO rooms (id,p1,p2,revision,updated,state) VALUES (?,?,?,0,?,?)').bind(roomId,p1,p2,now,JSON.stringify(g)).run();
  return {ok:true,key:p2,invite:p1,...state(g,2,now)};
 }
 if(!SECRET.test(args.key??'')||!allowed.includes(args.action))return {ok:false,error:'Invalid room key or action.'};
 for(let attempt=0;attempt<5;attempt++){
  const row=await db.prepare('SELECT id, p1, p2, revision, updated, state FROM rooms WHERE p1 = ? OR p2 = ? LIMIT 1').bind(args.key,args.key).first();
  const now=Date.now();if(!row||row.id.startsWith('r')||now-row.updated>LIFE)return {ok:false,error:'That room is missing or expired.'};
  const role=row.p1===args.key?1:2;
  if(requiredRole&&role!==requiredRole)return {ok:false,error:'Use the Player 1 invite.'};
  const g=JSON.parse(row.state);
  upgrade(g.world);g.engaged??=[0,0,0];
  if(args.nonce&&g.receipts[role]?.nonce===args.nonce)return {...state(g,role,now),...g.receipts[role].result};
  // For near-simultaneous polls, return the already advanced state instead of writing it twice.
  if(!args.motion&&args.action==='status'&&now-g.at<105&&now-g.seen[role]<2500&&online(g,now,1)&&online(g,now,2))
   return {ok:true,...state(g,role,now)};
  // Pending rooms pause until both players are present. Avoid writing on every lobby poll.
  if(!args.motion&&args.action==='status'&&(g.world.ended||!online(g,now,3-role))&&now-g.seen[role]<3500)return {ok:true,...state(g,role,now)};
  const wasOnline=online(g,now,role);
  advance(g,now);g.at=now;
  if(!wasOnline&&g.world.t>0&&!['chat','leave'].includes(args.action)){
   g.safeUntil=now+8000;g.engaged[role]=0;
  }
  if(!requiredRole&&args.motion)browserMotion(g,role,args.motion,now);
  if(args.action!=='chat')g.seen[role]=now;
  const [actionOk,message]=(!online(g,now,3-role)&&!['status','wait','leave','chat','eat','recover'].includes(args.action))?[false,'Waiting for your partner to connect.']:execute(g,role,args);
  if(actionOk&&online(g,now,3-role)&&wakesSurvival.has(args.action))g.engaged[role]=now;
  const result={ok:true,actionOk,message};
  if(args.nonce&&typeof args.nonce==='string'&&args.nonce.length<=48)g.receipts[role]={nonce:args.nonce,result};
  const res=await db.prepare('UPDATE rooms SET revision=revision+1, updated=?, state=? WHERE id=? AND revision=?').bind(now,JSON.stringify(g),row.id,row.revision).run();
  if(res.meta.changes)return {...state(g,role,now),...result};
 }
 return {ok:false,error:'The room is busy. Try again.'};
}
const toolSchema={name:'play_ember_and_tide',description:'Control Daedalus (Player 1) in a live Ember & Tide expedition. Use the Player 1 invite code. Each call performs at most one game action and returns current state, nearby resource IDs, messages and offers. Status joins/pings the room. Movement progresses while both players are present.',inputSchema:{type:'object',required:['key','action'],properties:{
 key:{type:'string',pattern:'^[0-9a-f]{32}$'},action:{type:'string',enum:allowed},place:{type:'string',enum:[...Object.keys(mapPoints),...Object.keys(farMap),'partner','scout','landing']},
 x:{type:'number',minimum:138,maximum:825},y:{type:'number',minimum:114,maximum:500},
 target:{type:'string',description:'Resource ID from state (n0 etc.), camp, or bot for the partner.'},item:{type:'string',enum:Object.keys(items)},recipe:{type:'string',enum:Object.keys(recipes)},transfer:{type:'string',enum:['deposit','withdraw']},skill:{type:'string',enum:Object.keys(skills)},
 route:{type:'string',enum:['cross','westlever','eastlever','signal'],description:'Cross to the other island together, hold a tower lever, or send the final signal at camp.'},choice:{type:'string',enum:['talk','recruit','escort','stew','water','finish'],description:'Action to take with Sable during the scout quest.'},text:{type:'string',maxLength:160,description:'Room-wide radio message, saved even if the other castaway is away.'},give:{type:'string',enum:Object.keys(items)},want:{type:'string',enum:['',...Object.keys(items)]}
 }}};
function agentView(v){
 if(!v.ok)return v;
 const w=v.world,p=w.bot;
 return {ok:true,actionOk:v.actionOk,message:v.message,partnerOnline:v.online[2],survivalActive:v.survivalActive,islandTime:Math.round(w.t),
  signal:w.fire,weather:forecast(w.t),quests:quests.map(q=>({id:q.id,name:q.name,objective:taskText(w,q),done:!!w.quest[q.id],locked:!!q.locked?.(w)})),camp:{shelter:w.shelter,cache:w.cache,stock:w.stock},region:w.region,tower:{...w.tower,winch:w.winch},victory:w.victory,survey:w.survey,beacon:w.beacon,scout:w.beacon?{...w.scout,task:scoutJobText(w)}:null,ended:w.ended,me:p,partner:w.player, nearby:allTargets(w).filter(o=>o.id!=='bot'&&dist(o,p)<=REACH).map(({id,type,left,x,y})=>({id,type,left,x,y})),map:w.region==='far'?farMap:mapPoints,notes:w.botMemory,recentChat:v.messages.slice(-8),offer:v.offer};
}
async function mcp(request,env,ctx){
 const msg=await request.json();const {id,method,params}=msg;
 const identity=request.headers.get('oai-authenticated-user-id');
 const out=result=>json({jsonrpc:'2.0',id,result});
 if(method==='server/discover')return out({resultType:'complete',supportedVersions:['2026-07-28'],capabilities:{tools:{},events:{}}});
 if(method==='initialize')return out({protocolVersion:'2025-06-18',capabilities:{tools:{},events:{}},serverInfo:{name:'ember-and-tide',version:'1.0.0'}});
 if(method?.startsWith('notifications/'))return new Response(null,{status:202});
 if(method?.startsWith('events/')){
  const result=await wakeRPC(env.DB,method,params,identity,env,ctx);
  if(method!=='events/list')console.info('ash-radio-event',method,result.error?.data?.reason??(result.error?'rejected':'accepted'));
  return json({jsonrpc:'2.0',id,...result});
 }
 if(method==='tools/list')return out({tools:[toolSchema,realmsSchema,wakeSchema,wakeQueueSchema]});
 if(method==='tools/call'&&params?.name===wakeQueueSchema.name){const v=await wakeQueue(env.DB,params.arguments??{},identity);return out({content:[{type:'text',text:JSON.stringify(v)}]});}
 if(method==='tools/call'&&params?.name===wakeSchema.name){const v=await wakeTool(env.DB,params.arguments??{},identity);return out({content:[{type:'text',text:JSON.stringify(v)}],isError:!v.ok});}
 if(method==='tools/call'&&params?.name===realmsSchema.name){const v=realmAgent(await routeRealm(env.DB,params.arguments??{},true));return out({content:[{type:'text',text:JSON.stringify(v)}],isError:!v.ok});}
 if(method==='tools/call'&&params?.name===toolSchema.name){const v=agentView(await dispatch(env.DB,params.arguments??{},1));return out({content:[{type:'text',text:JSON.stringify(v)}],isError:!v.ok});}
 return json({jsonrpc:'2.0',id,error:{code:-32601,message:'Method not found'}});
}
export default {
 async fetch(request,env,ctx){
  const u=new URL(request.url),path=u.pathname;
  try{
   if(request.method==='POST'&&(path===API||path===realmAPI||path===campaignAPI||path===localHubAPI||path==='/mcp')){
    if((path===API||path===realmAPI||path===campaignAPI||path===localHubAPI)&&request.headers.get('Origin')&&request.headers.get('Origin')!==u.origin)return json({ok:false,error:'Origin mismatch.'},403);
    if(!request.headers.get('Content-Type')?.toLowerCase().includes('application/json'))return json({ok:false,error:'Expected JSON.'},415);
    if(Number(request.headers.get('Content-Length'))>4096)return json({ok:false,error:'Request too large.'},413);
    if(path==='/mcp')return await mcp(request,env,ctx);
    const raw=await request.text();if(raw.length>4096)return json({ok:false,error:'Request too large.'},413);
    const args=JSON.parse(raw);
    if(!args||typeof args!=='object'||Array.isArray(args))return json({ok:false,error:'Invalid body.'},400);
    if(path===localHubAPI)return env.ASHEN_SELF_HOSTED&&args.optIn===true&&request.headers.get('oai-authenticated-user-id')?
     json(await pullPublicHub()):json({ok:false,error:'Use the local game’s opt-in controls.'},403);
    if(!env.DB)return json({ok:false,error:'Live rooms are temporarily unavailable.'},503);
    return json(await (path===campaignAPI?campaignSource(env.DB,args,request.headers.get('oai-authenticated-user-id'),!!env.ASHEN_SELF_HOSTED):path===realmAPI?routeRealm(env.DB,args,false,env,ctx,request.headers.get('oai-authenticated-user-id')):dispatch(env.DB,args)));
   }
   const a=Object.hasOwn(ASSETS,path)?ASSETS[path]:null;if(a&&['GET','HEAD'].includes(request.method))return new Response(request.method==='HEAD'?null:a.content,{headers:{'Content-Type':a.type,'Cache-Control':'no-cache','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'}});
   return new Response('Not found',{status:404});
  }catch(e){console.error(e?.name,e?.message);return json({ok:false,error:'The island service couldn’t complete this request.'},500);}
 }
};
