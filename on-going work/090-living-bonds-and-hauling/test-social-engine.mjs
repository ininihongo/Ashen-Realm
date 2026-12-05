import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const dir=resolve(process.argv[2]),load=name=>import(pathToFileURL(resolve(dir,name+'.mjs')));
const {createRealm,enableDirector,enableRetribution,enableDynasty,realmGuest,applyRealm,advanceRealm,dynastyFallSnapshots,realmSocialView,canTakeDrop,canBuildProperty,canBuildSite,familyEligibleBed,realmHeirs,houseSpec,heroBed,sharedHeroHome,stopRealmRest,inspectStructurePlacement,inspectRoadPlacement,ownsProperty}=await load('sim');
const {setRealmOptions,cellKey,chunkAt,DAY,hash}=await load('world');
const {architectureBed}=await load('architecture');
function setup(){
 const s=createRealm(404,6),d=enableDirector(s,{combat:true});s.localDialogue=true;enableRetribution(s);
 assert(setRealmOptions(s,{hunger:0,thirst:0,hazards:0,worldEvents:0,weatherIntensity:0,raidFrequency:0,
  townGrowth:0,diplomacy:0,expeditions:0,visitorRate:0,voxelDynamics:0,foundationTilt:.6}).ok);
 for(const k of ['lastSurvey','nextCampSeed','nextPioneers','nextEvent','nextWildSurvey','nextEvolution'])d[k]=1e6;
 s.calendar=null;s.time=50;s.voxelWater={};
 for(let y=-23;y<=23;y++)for(let x=-23;x<=23;x++)s.nodes[cellKey(x,y)]={kind:'clear'};
 const f={type:'flag',id:'f',flag:'f',x:5.5,y:5.5,radius:1,hp:100,owner:2,stock:{},queue:[],qualities:{}};
 const h={type:'house',id:'h',flag:'f',x:8.5,y:5.5,radius:1.2,hp:100,owner:2,stock:{},queue:[],qualities:{},door:{hp:45,open:true}};
 s.buildings={f,h};s.claims[cellKey(...chunkAt(f.x,f.y))]=f.id;
 const p=s.players[2],q=s.players[3]=realmGuest(s,3,null),r=s.players[4]=realmGuest(s,4,null);
 delete p.appearance;delete q.appearance;delete r.appearance;
 for(const [a,x,gender,name] of [[p,5.45,'male','Aren'],[q,5.8,'female','Mira'],[r,5.92,'male','Finn']])
  Object.assign(a,{x,y:6.2,gender,name,inside:null,houseHeight:0,offline:false});
 enableDynasty(s);
 return {s,d,f,h,p,q,r};
}
const act=(s,role,action,o={})=>applyRealm(s,role,{action,...o});
const offer=(s,from,target,kind)=>act(s,from,'socialOffer',{target,kind});
const lastOffer=(s,role,kind)=>realmSocialView(s,role).incoming.find(v=>v.kind===kind);
const accept=(s,role,kind)=>act(s,role,'socialReply',{id:lastOffer(s,role,kind)?.id,accept:true});
const bed=(s,h)=>{const c=architectureBed(h,0,houseSpec(s,h));return {x:h.x+c.x,y:h.y+c.y};};
const place=(s,h,n)=>Object.assign(n,bed(s,h),{inside:h.id,houseHeight:0});
const tick=(s,n,active=[])=>{for(let i=0;i<n;i++)advanceRealm(s,.2,active);};
function fh(id){let h=2166136261;for(const c of id)h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0;}
const fertile=s=>{let day=2;while(hash(s.seed,fh('p3@0'),fh('p2@0'),day+6800)>=.31)day++;return day;};
function marry(s){
 assert(offer(s,2,3,'marriage').ok);const v=accept(s,3,'marriage');assert(v.ok,v.message);
}
{
 const {s,p,q,r,f}=setup();
 const actor=(id)=>s.players[id];
 assert.deepEqual(realmSocialView(s,2),{incoming:[],outgoing:[],party:null,faction:null,grants:{pickup:[],build:[],interact:[],jobs:[]},friends:[],spouse:null,sharedHome:null,canTrySharedChild:false});
 r.offline=true;assert(!offer(s,2,4,'friend').ok);r.offline=false;
 r.ghost=true;assert(!offer(s,2,4,'friend').ok);r.ghost=false;
 r.x=100;assert(!offer(s,2,4,'friend').ok);r.x=5.9;
 assert(!offer(s,2,'4','friend').ok,'host schema cannot spoof a seat with a string');
 assert(!offer(s,2,2,'friend').ok);
 const ownDrop={id:'owner-bag',x:p.x,y:p.y,ownerRole:2,pack:{food:2}};
 assert(!canTakeDrop(s,q,ownDrop));
 assert(offer(s,2,3,'party').ok);
 assert(!offer(s,2,3,'party').ok,'offer cannot be duplicated');
 const invite=lastOffer(s,3,'party');assert(invite&&!lastOffer(s,4,'party'));
 assert(!act(s,4,'socialReply',{id:invite.id,accept:true}).ok,'offer can only be accepted by the target');
 assert(!canTakeDrop(s,q,ownDrop),'invitation does not grant access before acceptance');
 assert(accept(s,3,'party').ok);
 assert(canTakeDrop(s,q,ownDrop));assert(!canTakeDrop(s,r,ownDrop));
 s.drops[ownDrop.id]=ownDrop;
 assert(act(s,3,'pickup',{id:ownDrop.id}).ok,'party member can pick up a physical personal pile');
 assert(!s.drops[ownDrop.id]);
 assert(!canBuildProperty(s,q,f),'party is not building access');
 assert.match(inspectStructurePlacement(s,q,'tent',8,10).reason,/Another faction/);
 assert.match(act(s,3,'earth',{mode:'dig',x:6,y:6}).message,/protects/);
 assert.match(act(s,3,'road',{flag:f.id,kind:'dirt',sx:5,sy:7,x:7,y:9}).message,/at your flag/);
 assert(!offer(s,3,4,'party').ok,'members cannot extend their leader’s sharing permissions');
 assert(!act(s,4,'socialKick',{kind:'party',target:3}).ok);
 assert(offer(s,2,3,'faction').ok);assert(accept(s,3,'faction').ok);
 assert(!canBuildProperty(s,q,f),'joining alone grants no build rights');
 assert(act(s,2,'socialFactionPermission',{target:3,permission:'build',enabled:true}).ok);
 assert(canBuildProperty(s,q,f));assert(!ownsProperty(s,q,f),'faction invite does not transfer ownership or sovereign controls');
 assert.deepEqual(realmSocialView(s,3).grants,{pickup:[2],build:[2],interact:[],jobs:[]});
 const at=[8,10];
 assert(inspectStructurePlacement(s,q,'tent',...at).ok,inspectStructurePlacement(s,q,'tent',...at).reason);
 q.pack={wood:10,stone:10,fiber:10};q.x=at[0]+.1;q.y=at[1]+.1;
 const build=act(s,3,'build',{type:'tent',x:at[0],y:at[1]});assert(build.ok,build.message);
 const job=Object.values(s.construction).find(b=>b.type==='tent');
 assert.equal(job.role,2,'contributed plans belong to the banner sponsor');
 assert(canBuildSite(s,q,job.id));
 const materials=act(s,3,'deliverConstruction',{id:job.id});assert(materials.ok,materials.message);
 assert(act(s,2,'socialKick',{kind:'faction',target:3}).ok);
 assert(!canBuildProperty(s,q,f));assert(!canBuildSite(s,q,job.id));
 assert(canTakeDrop(s,q,ownDrop),'independent party access stays in place');
 assert(act(s,2,'socialKick',{kind:'party',target:3}).ok);
 assert(!canTakeDrop(s,q,ownDrop));assert(canBuildSite(s,p,job.id));
 const cloned=structuredClone(s);
 assert.deepEqual(realmSocialView(cloned,3),realmSocialView(s,3));
 assert(!realmSocialView(s,4).outgoing.length);
}
{
 const {s,p,q}=setup();
 assert(offer(s,2,3,'friend').ok);
 assert(accept(s,3,'friend').ok);
 assert.deepEqual(realmSocialView(s,2).friends,[3]);assert.deepEqual(realmSocialView(s,3).friends,[2]);
 assert(act(s,2,'socialLeave',{kind:'friend',target:3}).ok);
 assert(!realmSocialView(s,2).friends.length&&!realmSocialView(s,3).friends.length);
 assert(offer(s,2,3,'friend').ok);
 const id=lastOffer(s,3,'friend').id;
 s.time+=110;assert(!act(s,3,'socialReply',{id,accept:true}).ok,'offers expire');
 assert(offer(s,2,3,'marriage').ok);
 q.life=1;assert(!accept(s,3,'marriage').ok,'proposal is not inherited by a new character');
}
{
 const {s,p,q,r,h}=setup();
 assert(!offer(s,2,4,'marriage').ok,'same-gender proposal is not allowed');
 assert(offer(s,2,3,'marriage').ok);
 assert(!p.spouse&&!q.spouse);const id=lastOffer(s,3,'marriage').id;
 assert(act(s,3,'socialReply',{id,accept:false}).ok);
 assert(!p.spouse&&!q.spouse);
 marry(s);
 p.home=h.id;h.reservedHome=2;h.familyCot=true;
 assert(sharedHeroHome(s,q,h),'reserving a private home after marriage gives the partner a key');
 assert.equal(realmSocialView(s,2).spouse,3);
 const filtered=structuredClone(s);filtered.socialView=realmSocialView(s,3);delete filtered.social;
 delete filtered.players[2].spouse;delete filtered.players[2].home;
 assert(sharedHeroHome(filtered,filtered.players[3],filtered.buildings[h.id]));
 assert(familyEligibleBed(filtered,filtered.players[3],{id:h.id,floor:0}));
 const day=fertile(s);s.time=(day-1)*DAY+140.05;
 for(const person of [p,q]){place(s,h,person);assert(heroBed(s,person)&&familyEligibleBed(s,person));}
 const start1=act(s,2,'sleep',{mode:'family'});assert(start1.ok,start1.message);
 const start2=act(s,3,'sleep',{mode:'family'});assert(start2.ok,start2.message);
 assert(!act(s,4,'sleep',{mode:'family'}).ok);
 tick(s,125,[2,3]);assert(!realmHeirs(s,p).length&&!realmHeirs(s,q).length);
 const saved=structuredClone(s);tick(saved,170,[2,3]);
 const a=saved.players[2],b=saved.players[3];
 const heirs=realmHeirs(saved,a);assert.equal(heirs.length,1,JSON.stringify({p:a.rest,q:b.rest,t:saved.time,people:saved.people}));
 assert.equal(realmHeirs(saved,b)[0]?.id,heirs[0].id);
 assert.deepEqual(heirs[0].parents,['p3@0','p2@0']);
 a.children.push('seconddummy','thirddummy');b.children.push('seconddummy','thirddummy');
 saved.time=(day+2)*DAY+140.05;place(saved,h,a);place(saved,h,b);
 assert(!act(saved,2,'sleep',{mode:'family'}).ok&&!act(saved,3,'sleep',{mode:'family'}).ok,'three children is the cap');
 a.hp=b.hp=0;
 assert(act(saved,2,'succession',{choice:'heir',id:heirs[0].id}).ok);
 assert(!act(saved,3,'succession',{choice:'heir',id:heirs[0].id}).ok,'two seats cannot possess the same heir');
 assert(!saved.people[heirs[0].id]);
}
for(const interrupt of ['declined','walk','offline','ghost']){
 const {s,p,q,h}=setup();p.home=h.id;h.familyCot=true;marry(s);
 s.time=(fertile(s)-1)*DAY+140.05;place(s,h,p);place(s,h,q);
 assert(act(s,2,'sleep',{mode:'family'}).ok);
 if(interrupt!=='declined'){
  assert(act(s,3,'sleep',{mode:'family'}).ok);
  tick(s,100,[2,3]);
  if(interrupt==='walk')stopRealmRest(s,q);
  else q[interrupt]=true;
 }
 tick(s,280,[2,3]);
 assert.equal(realmHeirs(s,p).length,0,interrupt+' must not produce a child');
}
console.log('PASS player social offers and recipient privacy, distinct pickup/build roles and revocation, persisted shared birth, maximum three children, interruptions, unique heir takeover');
