import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const load=k=>import(pathToFileURL(resolve(process.argv[2],k+'.mjs')));
const {createRealm,realmGuest,advanceRealm,enableDirector,enableRetribution,applyRealm,inspectStructurePlacement,buildingsOf,blocked,roomAt,doorPoint,roomBounds}=await load('sim');
const {cellKey,wetPlacementTile,setRealmOptions}=await load('world');
const {BUILD}=await load('rules');
const {realmActorAtPair}=await load('motion');
const steps=(s,n,active=[2])=>{for(let i=0;i<n;i++)advanceRealm(s,.2,active);};
const act=(s,a,role=2)=>{const r=applyRealm(s,role,a);assert(r.ok,r.message);return r;};
function fixture(type='tent'){
 const s=createRealm(404,5),d=enableDirector(s,{combat:true});
 s.localDialogue=true;enableRetribution(s);s.foes={};s.people={};s.drops={};
 for(const k of ['nextCampSeed','nextPioneers','nextEvent','nextWildSurvey','lastSurvey','nextEvolution'])d[k]=1e6;
 assert(setRealmOptions(s,{hunger:0,thirst:0,hazards:0,worldEvents:0,weatherIntensity:0,raidFrequency:0,visitorRate:0,
   townGrowth:0,diplomacy:0,expeditions:0,foundationTilt:.6,workSpeed:4,voxelDynamics:0}).ok);
 s.time=60;s.voxelWater={};
 for(let j=-35;j<=35;j++)for(let i=-35;i<=35;i++)s.nodes[cellKey(i,j)]={kind:'clear'};
 const p=s.players[2],flag={type:'flag',id:'town',x:7.5,y:7.5,radius:1,hp:100,owner:2,flag:'town',stock:{},queue:[],qualities:{},nextVisitor:1e6};
 s.buildings[flag.id]=flag;
 for(let j=-3;j<=3;j++)for(let i=-3;i<=3;i++)s.claims[cellKey(i,j)]=flag.id;
 let at;
 for(let y=3;y<=11&&!at;y++)for(let x=3;x<=11;x++)if(inspectStructurePlacement(s,{...p,x,y},type,x+.5,y+.5).ok){at={x:x+.5,y:y+.5};break;}
 assert(at,'real valid foundation');
 Object.assign(p,at,{pack:{...BUILD[type][1]}});
 act(s,{action:'build',type,...at});
 const job=Object.values(s.construction).find(j=>j.type===type);assert(job);
 act(s,{action:'deliverConstruction',id:job.id});
 return {s,p,job,at};
}
const safe=(s,q,b)=>{
 assert(Math.hypot(q.x-b.x,q.y-b.y)>b.radius*.72,'object moved to the outside');
 assert(!blocked(s,q.x,q.y)&&!roomAt(s,q.x,q.y)&&!wetPlacementTile(s,Math.floor(q.x),Math.floor(q.y)),'landing is dry and walkable');
};
{
 const {s,p,job,at}=fixture();
 const peer=s.players[3]=realmGuest(s,3);Object.assign(peer,at,{x:at.x+.45});
 const resident={id:'resident',name:'Builder',x:at.x,y:at.y+.3,hp:100,pack:{},stats:{},flag:'town',settled:true,mode:'resident',mealUntil:1e6,workAt:1e6,socialAt:1e6};
 s.people.resident=resident;
 s.drops.box={id:'box',...at,ownerRole:2,pack:{wood:4}};
 s.drops.wolf={id:'wolf',...at,ownerRole:2,pack:{hide:1},corpse:{wild:'wolf',name:'Ash wolf',meat:3,fadesAt:1e9}};
 s.bodyCarts={cart:{id:'cart',kind:'handcart',...at,angle:0,bodyIds:['load'],unclaimed:true}};
 s.drops.load={id:'load',...at,cartId:'cart',pack:{food:2},corpse:{name:'Old remains',meat:1,fadesAt:1e9}};
 s.ballistae.ball={id:'ball',...at,role:2,ready:0};
 job.work=job.labor;
 steps(s,1);
 const b=buildingsOf(s,'tent')[0];assert(b&&!s.construction[job.id],'material-and-labor completion still works');
 for(const q of [p,peer,resident,s.drops.box,s.drops.wolf,s.bodyCarts.cart,s.ballistae.ball])safe(s,q,b);
 assert.equal(p.clearanceMove,1);assert.equal(peer.clearanceMove,1);assert.equal(resident.clearanceMove,1);
 assert.deepEqual(s.drops.box.pack,{wood:4});assert.equal(s.drops.box.ownerRole,2);assert.equal(s.drops.wolf.corpse.meat,3);
 assert.equal(s.drops.load.cartId,'cart');assert.deepEqual(s.bodyCarts.cart.bodyIds,['load']);
 // Before this patch old saves can place the hero right on the door seam.
 const recovered=structuredClone(s),hero=recovered.players[2],hut=buildingsOf(recovered,'tent')[0];
 Object.assign(hero,doorPoint(hut),{inside:null,goal:null,stamina:71});
 assert(blocked(recovered,hero.x,hero.y),'closed door really blocks ordinary footsteps');
 const prior={x:hero.x,y:hero.y,clearanceMove:hero.clearanceMove};
 act(recovered,{action:'unstuck',x:444,y:444,role:3});
 assert.equal(hero.stamina,71);assert.equal(hero.clearanceMove,2);safe(recovered,hero,hut);
 assert(Math.hypot(hero.x-prior.x,hero.y-prior.y)<2,'recover locally, not to a client-supplied point');
 assert.deepEqual(realmActorAtPair(hero.id,{actors:new Map([[hero.id,prior]])},null,[],0,hero),hero);
 const where=[hero.x,hero.y];
 assert(!applyRealm(recovered,2,{action:'unstuck'}).ok,'do not teleport if you can already walk');
 assert.deepEqual([hero.x,hero.y],where);
 const protectedRoom=structuredClone(s),freeHero=protectedRoom.players[2],room=buildingsOf(protectedRoom,'tent')[0];
 Object.assign(freeHero,{x:room.x,y:room.y,inside:room.id});
 assert(!applyRealm(protectedRoom,2,{action:'unstuck'}).ok,'do not escape an ordinary room with a closed door');
 assert.equal(freeHero.inside,room.id);
 // Finishing a real upgrade clears the new envelope, too.
 Object.assign(p,{x:b.x,y:b.y,inside:b.id,pack:{...BUILD.hovel[1]}});
 act(s,{action:'upgrade',id:b.id});
 const up=Object.values(s.construction).find(j=>j.target===b.id);assert(up);
 act(s,{action:'deliverConstruction',id:up.id});
 Object.assign(p,{x:b.x,y:b.y,inside:b.id});
 up.work=up.labor;steps(s,1);
 assert.equal(b.type,'hovel');safe(s,p,b);assert.equal(p.clearanceMove,2);
}
{
 const {s,p,at,job}=fixture('well');
 // Park objects in the entire set of otherwise dry landing spots.
 s.bodyCarts={};
 for(let y=-5.5;y<=5.5;y+=.55)for(let x=-5.5;x<=5.5;x+=.55){
  if(Math.hypot(x,y)<1.43)continue;
  const id='cart'+Object.keys(s.bodyCarts).length;
  s.bodyCarts[id]={id,kind:'handcart',x:at.x+x,y:at.y+y,angle:0,bodyIds:[]};
 }
 job.work=job.labor;
 steps(s,1);
 assert(s.construction[job.id]&&!buildingsOf(s,'well').length,'unsafe completion is deferred');
 assert.match(job.state,/Clear a safe space/);
 assert.deepEqual(job.materials,{...BUILD.well[1]});
 s.bodyCarts={};s.time+=5;steps(s,1);
 const b=buildingsOf(s,'well')[0];assert(b&&!s.construction[job.id]);safe(s,p,b);
}
console.log('PASS real construction and housing upgrade clear heroes, worker, crates, corpse, loaded cart and ballista; local recovery checks movement, preserves stamina, and does not bypass a usable room.');
