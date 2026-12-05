import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const load=f=>import(pathToFileURL(resolve(process.argv[2],f)));
const {royalActorFaction,royalLivingHeir,recordRoyalFall,checkRoyalSuccession,advanceRoyalGovernors}=await load('royal-succession.mjs');
const npc=(id,flag,x=0,extra={})=>({id,flag,x,y:0,hp:100,name:id,settled:true,...extra});
const settlement=(id,faction,flag,leader)=>({id,faction,flag,leader,generated:true,kind:'town'});
const banner=(id,x)=>({id,type:'flag',x,y:0,hp:100,generated:true});
function fixture(seed=123){
 const a=settlement('capital','A','a','king'),b=settlement('north','A','b','baron'),c=settlement('south','B','c','other');
 const {people,buildings}={people:{
  king:npc('king','a',0,{royalTitle:'King',royalCrown:'A',leader:true}),
  baron:npc('baron','b',15,{leader:true}),other:npc('other','c',30,{royalTitle:'King',royalCrown:'B'}),
  baker:npc('baker','a',2,{job:'oven'}),farmer:npc('farmer','b',16),captain:npc('captain','c',30,{militaryRank:'captain',unit:{}}),
  soldier:npc('soldier','b',22,{unit:{},weapon:'sword'})
 },buildings:{a:banner('a',0),b:banner('b',15),c:banner('c',30),oven:{id:'oven',flag:'a',x:3,y:0,hp:100,stock:{wood:9}}}};
 return {seed,time:30,director:{towns:{capital:a,north:b,south:c},royalRegiments:{}},buildings,people,crowns:{A:{faction:'A',king:'king',town:'capital',campaign:{id:'march'}},B:{faction:'B',king:'other',town:'south'}},journal:[],lineages:{}};
}
const h={record(s,k,p){s.journal.push([k,p]);},cancel(s,c,r){c.campaign={...c.campaign,phase:'return',outcome:r};},
 move(_s,n,g,dt,p){const d=Math.hypot(g.x-n.x,g.y-n.y),l=Math.min(d,dt*p);if(d){n.x+=(g.x-n.x)*l/d;n.y+=(g.y-n.y)*l/d;}},sameLand:()=>true};
{
 const s=fixture(),{king,other}=s.people;
 s.lineages.deceased={id:'deceased',alive:false,parents:['king']};
 s.people.heir=npc('heir','b',12,{parents:['deceased'],child:true});
 king.hp=0;assert.equal(royalLivingHeir(s,king),s.people.heir);
 assert(recordRoyalFall(s,king,other));checkRoyalSuccession(s,h);
 assert.equal(s.crowns.A.king,'heir');assert.equal(s.people.heir.flag,'a');assert.equal(s.people.heir.x,12,'inheritance does not teleport the heir');
 assert.equal(s.crowns.A.campaign.phase,'return');
 assert.equal(s.director.towns.north.faction,'A');assert.equal(s.director.towns.capital.leader,'heir');
 checkRoyalSuccession(s,h);assert.equal(s.journal.filter(q=>q[0]==='crown.inherited').length,1);
}
{
 const s=fixture(),p=s.people; p.king.hp=0;
 recordRoyalFall(s,p.king,p.other);checkRoyalSuccession(s,h);
 for(const id of ['capital','north'])assert.equal(s.director.towns[id].faction,'B');
 assert.equal(s.crowns.A.absorbedBy,'B');assert.equal(royalActorFaction(s,p.soldier),'B');assert.equal(p.soldier.x,22);
 assert.equal(s.buildings.oven.stock.wood,9);assert.equal(s.buildings.a.advisor,'baker');assert.equal(s.buildings.b.advisor,'farmer');
 assert.equal(p.baker.royalAdvisor,'a');
 const t=Object.values(s.director.towns).find(x=>x.occupation);
 s.crowns.B.campaign={phase:'resolved'};
 for(let i=0;i<300&&!Object.values(s.director.towns).some(t=>t.regent);i++){s.time+=.2;advanceRoyalGovernors(s,.2,h);}
 const occupied=Object.values(s.director.towns).find(t=>t.regent);
 assert(occupied,'an eligible Captain makes the physical trip to govern one of the captured towns');
 assert.equal(occupied.regent,'captain');assert(Math.abs(p.captain.x-s.buildings[occupied.flag].x)<=2.1);
 assert(s.people[s.buildings[occupied.flag].advisor].advisor.governor==='captain');
 assert(t.occupation);
}
{
 const s=fixture();s.people.king.hp=0;
 recordRoyalFall(s,s.people.king,{id:'wolf',wild:'wolf'});checkRoyalSuccession(s,h);
 assert(s.crowns.A.vacant);assert(!s.crowns.A.ended);assert.equal(s.director.towns.capital.faction,'A');
}
console.log('PASS Crown succession: living descendant inherits, no-heir war transfers territory and units, wild death does not, advisor and Captain arrive under new rule.');
