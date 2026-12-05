import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=resolve(process.argv[2]),load=k=>import(pathToFileURL(resolve(root,k+'.mjs')));
const {createRealm,enableDirector,enableRetribution,applyRealm,advanceRealm,realmGender,familyOptions,familyEligibleBed,heroBed,realmHeirs,houseSpec,enableDynasty,realmAge,familyTree,heirCareerOptions,dynastyFallSnapshots}=await load('sim');
const {cellKey,wetPlacementTile,setRealmOptions,realmCalendarTime,DAY,hash}=await load('world');
const {architectureBed,schoolRoomPoint}=await load('architecture');
const tick=(s,n=1,active=[])=>{for(let i=0;i<n;i++)advanceRealm(s,.2,active);};
function setup(time=50,seed=404){
 const s=createRealm(seed,6),guest=s.players[1],d=enableDirector(s,{combat:true});s.localDialogue=true;enableRetribution(s);
 assert(setRealmOptions(s,{hunger:0,thirst:0,hazards:0,worldEvents:0,weatherIntensity:0,raidFrequency:0,
  townGrowth:0,diplomacy:0,expeditions:0,visitorRate:0,voxelDynamics:0}).ok);
 for(const k of ['lastSurvey','nextCampSeed','nextPioneers','nextEvent','nextWildSurvey','nextEvolution'])d[k]=1e6;
 s.calendar=null;s.time=time;s.voxelWater={};
 for(let y=-23;y<=23;y++)for(let x=-23;x<=23;x++)s.nodes[cellKey(x,y)]={kind:'clear'};
 const f={type:'flag',id:'f',flag:'f',x:5.5,y:5.5,radius:1,hp:100,owner:2,stock:{},queue:[],qualities:{}};
 const h={type:'house',familyCot:true,id:'h',flag:'f',x:8.5,y:5.5,radius:1.2,hp:100,owner:2,stock:{},queue:[],qualities:{},door:{hp:45,open:true}};
 s.buildings={f,h};
 const p=s.players[2];
 Object.assign(p,{x:6.5,y:6.5,gender:'male',name:'Rowan'});
 s.players[1]=guest;guest.offline=true;
 enableDynasty(s);
 const person=(id,gender,x=6.4,y=6.4)=>({id,name:id,gender,x,y,face:1,hp:100,pack:{},quality:{},food:100,water:100,stamina:100,
  task:null,flag:'f',home:h.id,settled:true,mode:'resident',mealUntil:1e6});
 return {s,d,f,h,p,person};
}
const bed=(s,h)=>{const c=architectureBed(h,0,houseSpec(s,h));return {x:h.x+c.x,y:h.y+c.y};};
const place=(s,h,n)=>Object.assign(n,bed(s,h),{inside:h.id,houseHeight:0});const familyHash=id=>{let h=2166136261;for(const c of id)h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0;};
const dialogue=(s,id,choice,more={})=>applyRealm(s,2,{action:'dialogue',id,choice,...more});
const setDay=(s,day,time)=>{s.time=day*DAY+time;};
const ancestor=(s,n)=>n.role?n.familyIdentity??n.id+'@'+(n.life??0):n.id;
{
 const {s,p,h,person}=setup(90),n=s.people.Mira=person('Mira','female');
 n.spouse=ancestor(s,p);p.spouse=n.id;
 assert.equal(dialogue(s,n.id,'tryChild').ok,false);
 let day=1;while(hash(s.seed,familyHash(n.id),familyHash(ancestor(s,p)),day+6800)>=.31)day++;
 setDay(s,day-1,140.05);place(s,h,p);place(s,h,n);
 assert(!familyEligibleBed(s,p),'without an invitation the hero cannot start a shared night');
 assert(!applyRealm(s,2,{action:'sleep',mode:'family'}).ok);
 assert(dialogue(s,n.id,'tryChild').ok);
 assert(familyEligibleBed(s,p));
 assert(applyRealm(s,2,{action:'sleep',mode:'family'}).ok);
 tick(s,145,[2]);assert.equal(realmHeirs(s,p).length,0);
 const loaded=structuredClone(s);tick(loaded,116,[2]);
 const heir=realmHeirs(loaded,loaded.players[2])[0];
 assert(heir?.child&&heir.birthFlag==='f');assert.equal(realmAge(loaded,heir),0);
 assert.equal(heir.parents[1],'p2@0');
 loaded.players[2].x=heir.x;loaded.players[2].y=heir.y;
 loaded.people.Mira.children=['one','two','three'];loaded.players[2].children=['one','two','three'];
 setDay(loaded,day+1,140.05);place(loaded,h,loaded.players[2]);place(loaded,h,loaded.people.Mira);
 loaded.players[2].rest=null;
 assert.match(dialogue(loaded,'Mira','tryChild').message,/family is complete/);
 assert(!familyEligibleBed(loaded,loaded.players[2]));
}
{
 const {s,p,h,person}=setup(151),m=s.people.Mira=person('Mira','female');
 m.spouse='p2@0';p.spouse=m.id;p.lineageRoot='p2@0';
 const dead=s.people.Child={...person('Child','female'),hp:0,parents:[m.id,'p2@0'],ageOrigin:-34};
 const living=s.people.Grandchild={...person('Grandchild','male'),parents:['Child','Alden'],ageOrigin:-28,stats:{strength:2}};
 p.stats.strength=20;p.specialPicks=['strength-1','strength-4','strength-7','strength-10'];p.specialSlots=['strength-10',null,null];
 const roster=familyTree(s,p);
 assert(roster.some(n=>n.id===dead.id&&!n.alive&&n.parents.includes('p2@0')));
 assert(roster.some(n=>n.id===living.id&&n.eligible&&n.relation==='Grandchild'));
 p.hp=0;tick(s);
 assert(!p.runEnded&&!dynastyFallSnapshots(s)[2]);
 assert(!applyRealm(s,2,{action:'succession',choice:'advisor',id:'Mira'}).ok);
 assert(!applyRealm(s,2,{action:'succession',choice:'new'}).ok);
 assert(applyRealm(s,2,{action:'succession',choice:'heir',id:living.id}).ok);
 const next=s.players[2];
 assert.equal(next.ageOrigin,-28);assert.equal(next.stats.strength,5);assert.equal(next.specialPicks,undefined);assert.equal(next.specialSlots,undefined);
 assert.equal(next.lineageRoot,'p2@0');assert.equal(next.familyIdentity,living.id);
 assert.equal(next.x,living.x);assert.equal(s.people[living.id],undefined);
}
{
 const {s,p,person}=setup(60);
 const old=s.people.Old={...person('Old','male'),ageOrigin:-130};
 const beast=s.foes.Wolf={...person('Wolf','male'),wild:'wolf',creature:'Grey wolf',ageOrigin:-130};
 p.ageOrigin=-130;
 tick(s);
 setDay(s,1,60);tick(s);
 for(const n of [old,beast,p])assert.equal(n.deathCause,'old age');
 assert(p.runEnded&&dynastyFallSnapshots(s)[2]);
 assert(!applyRealm(s,2,{action:'succession',choice:'new'}).ok);
 assert(applyRealm(s,2,{action:'endRun'}).ok);
 s.founding='cross-check';
 assert.notEqual(dynastyFallSnapshots(s)[2].founding,s.founding);
}
{
 const {s,p,h,person,f}=setup(50);
 const n=s.people.Heir={...person('Heir','male',6.5,6.5),parents:['p2@0','Mira'],mother:'Mira',birthFlag:'f',child:true,ageOrigin:-16,houseHeight:0};
 const sibling=s.people.Sib={...person('Sib','male'),parents:['p2@0','Mira'],ageOrigin:-42};
 s.people.Mira=person('Mira','female',6.5,6.5);
 s.buildings.school={type:'school',id:'school',flag:f.id,x:9.5,y:7.8,radius:1.9,hp:130,stock:{},queue:[],qualities:{},door:{hp:45,open:true}};
 s.buildings.forester={type:'lumber',id:'forester',flag:f.id,x:6,y:9,radius:1,hp:110,stock:{},queue:[],qualities:{}};
 assert(heirCareerOptions(s,p,n).find(q=>q.job==='lumber'));
 assert(!heirCareerOptions(s,sibling,n).length,'older siblings cannot set careers');
 assert(dialogue(s,n.id,'career',{job:'lumber'}).ok);
 assert.equal(n.career,'lumber');
 tick(s,64);
 assert(n.inside==='school'&&n.schooling,'child walks into a real classroom, not a UI');
 setDay(s,0,90);tick(s,60);
 assert(n.inside!=='school'&&!n.schooling,'child leaves class later in the day');
 const advisor=s.people.Advisor={...person('Advisor','male',6.8,6.8),advisor:{since:0},nextAdvisorAt:1e6};
 f.advisor=advisor.id;
 setDay(s,32,90);tick(s,45);
 assert(!n.child&&realmAge(s,n)>=18);
 assert.equal(n.job,'forester','reaches adulthood and begins the instructed work');
 assert(s.director.journal.some(e=>e.type==='family.apprenticeship_complete'&&e.advisor===advisor.id));
}
console.log('PASS: dynasty invitations/refusals, same-night co-parenting, grandchild inheritance, retained stats, old age, final snapshot, school travel and profession.');
