import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=resolve(process.argv[2]),load=k=>import(pathToFileURL(resolve(root,k+'.mjs')));
const {createRealm,enableDirector,enableRetribution,applyRealm,advanceRealm,realmGender,familyOptions,familyEligibleBed,heroBed,realmHeirs,houseSpec}=await load('sim');
const {cellKey,wetPlacementTile,setRealmOptions,realmCalendarTime,DAY,hash}=await load('world');
const {architectureBed}=await load('architecture');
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
 const person=(id,gender,x=6.4,y=6.4)=>({id,name:id,gender,x,y,face:1,hp:100,pack:{},quality:{},food:100,water:100,stamina:100,
  task:null,flag:'f',home:h.id,settled:true,mode:'resident',mealUntil:1e6});
 return {s,d,f,h,p,person};
}
const bed=(s,h)=>{const c=architectureBed(h,0,houseSpec(s,h));return {x:h.x+c.x,y:h.y+c.y};};
const place=(s,h,n)=>Object.assign(n,bed(s,h),{inside:h.id,houseHeight:0});
{
 const {s,p,h,person}=setup(),n=s.people.Mira=person('Mira','female');
 const choice=choice=>applyRealm(s,2,{action:'dialogue',id:n.id,choice});
 assert.equal(realmGender(s,{id:'slime:x',wild:'slime'}),null);
 assert.equal(realmGender(s,{id:'wolf:x'}),realmGender(structuredClone(s),{id:'wolf:x'}));
 assert(!choice('court').ok);
 p.residentFavor={Mira:{favor:64}};assert(!familyOptions(s,p,n).attracted);
 assert(applyRealm(s,2,{action:'dialogue',id:n.id,choice:'gift',item:'food'}).ok);
 assert(choice('court').ok);assert(!choice('propose').ok);
 s.time+=DAY;s.time+=3;n.dialogue=null;
 assert(choice('propose').ok);assert.equal(p.spouse,n.id);
 assert(!applyRealm(s,2,{action:'familyGender',value:'female'}).ok);
 place(s,h,p);place(s,h,n);
 assert(familyEligibleBed(s,p));assert(heroBed(s,p));
 assert(!applyRealm(s,2,{action:'sleep',mode:'family'}).ok,'not during the day');
 // Find a seeded dawn on which conception succeeds.
 let day=2;
 const num=id=>{let h=2166136261;for(const c of id)h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0;};
 while(hash(s.seed,num('Mira'),num('p2@0'),day+6800)>=.31)day++;
 assert(day<100);
 s.time=(day-1)*DAY+140.05;
 const start=applyRealm(s,2,{action:'sleep',mode:'family'});assert(start.ok,start.message);
 tick(s,110,[2]);assert.equal(realmHeirs(s,p).length,0,'not born in the middle of the night');
 const loaded=structuredClone(s);tick(loaded,165,[2]);
 const heir=realmHeirs(loaded,loaded.players[2])[0];
 assert(heir?.child&&heir.home===h.id&&heir.mother===n.id,JSON.stringify({t:realmCalendarTime(loaded),people:loaded.people,p:loaded.players[2].rest}));
 assert.equal(realmHeirs(loaded,loaded.players[2]).length,1,'exactly one birth after a saved night');
 assert(!applyRealm(loaded,1,{action:'succession',choice:'heir',id:heir.id}).ok);
 loaded.players[2].hp=0;
 assert(applyRealm(loaded,2,{action:'succession',choice:'heir',id:heir.id}).ok);
 assert.equal(loaded.players[2].familyIdentity,heir.id);assert.equal(loaded.players[2].child,true);
 assert.equal(loaded.people[heir.id],undefined);
 loaded.time=(heir.bornDay+7)*DAY+28;tick(loaded);
 assert(!loaded.players[2].child,'heir reaches adulthood under player control');
}
{
 const {s,p,h,person}=setup(142),n=s.people.Mira=person('Mira','female');
 p.spouse=n.id;n.spouse='p2@0';place(s,h,p);place(s,h,n);
 assert(applyRealm(s,2,{action:'sleep',mode:'family'}).ok);
 tick(s,100,[2]);assert(applyRealm(s,2,{action:'wake'}).ok);
 tick(s,170,[2]);assert.equal(realmHeirs(s,p).length,0);
}
{
 const {s,f,h,d,person}=setup(70);
 d.towns.t={id:'t',name:'Ashcross',kind:'village',faction:'hero:2',flag:'f',roster:['Mira','Aren','Child','Guard'],x:f.x,y:f.y};
 const mother=s.people.Mira=person('Mira','female',7,6),father=s.people.Aren=person('Aren','male',6,6);
 Object.assign(mother,{children:['Child'],spouse:father.id});Object.assign(father,{children:['Child'],spouse:mother.id});
 const child=s.people.Child={...person('Child','female',7.1,6),child:true,bornDay:0,parents:[mother.id,father.id],mother:mother.id};
 const guard=s.people.Guard={...person('Guard','male',6.1,6.5),watch:{issued:'sword',post:0}};
 const enemy=(i)=>({...person('enemy:'+i,'male',6.1+i*.13,5.9),creature:'Goblins',tier:1,meanderAt:1e5,nextHit:1e5});
 s.foes['enemy:0']=enemy(0);
 tick(s);assert(!f.familyBellUntil,'a single foe does not ring the bell');assert(!father.familyDefense);
 for(let i=1;i<7;i++)s.foes['enemy:'+i]=enemy(i);
 tick(s,11);
 assert(f.familyBellUntil>s.time&&father.familyDefense&&mother.sheltering,JSON.stringify({f,def:father.familyDefense,mom:mother.sheltering,sec:d.towns.t.security}));
 assert(d.journal.some(e=>e.type==='family.town_bell'));
 for(let i=0;i<80&&!h.door.locked;i++)tick(s);
 assert(mother.inside===h.id&&child.inside===h.id&&!h.door.open&&h.door.locked,JSON.stringify({mother,child,h,t:s.time,bell:f.familyBellUntil}));
 for(const foe of Object.values(s.foes))foe.hp=0;
 tick(s,20);assert(!father.familyDefense&&!mother.sheltering,JSON.stringify({father,mother,targets:f.familyBellTargets,actors:Object.keys(s.foes)}));
}
{
 const {s,f,h,person}=setup(50);
 const a=s.people.Alda=person('Alda','female',f.x+1.65,f.y);
 const b=s.people.Bram=person('Bram','male',f.x+1.65,f.y);
 a.householdGoods={wood:10};b.householdGoods={wood:10};
 a.home=null;
 for(let day=0;day<24&&!a.spouse;day++){
  s.time=day*DAY+52;
  a.x=b.x=f.x+1.50;a.y=b.y=f.y;
  tick(s,9);
 }
 assert.equal(a.spouse,b.id,'autonomous residents meet, exchange gifts, court, and choose marriage');
 assert.equal(a.home,h.id,'spouses choose a private shared home');
 assert.equal(b.spouse,a.id);
}
console.log('Households: gender, gifts, courtship, marriage, shared bed, saved births, inheritance, growing up and town bell verified.');
