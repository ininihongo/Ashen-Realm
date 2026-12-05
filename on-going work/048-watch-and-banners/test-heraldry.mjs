import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const load=f=>import(pathToFileURL(resolve(process.argv[2],f+'.mjs')));
const {createRealm,enableDirector,reveal,applyRealm,inspectStructurePlacement,advanceRealm}=await load('sim');
const {SIDE,cellKey,chunkAt,sitesFor,setRealmOptions}=await load('world');
const {factionVisuals,playerFactionStyle,validateFactionChoice,cleanFactionColor}=await load('factions');
const {addActorModel,addBuildingModel}=await load('assets3d');
const {drawReliefClaimEdges}=await load('render3d');
const c='#385ca2',n='The Lantern Pact',id='hero:2';
const realm=createRealm(1234,3),p=realm.players[2];
enableDirector(realm,{combat:true});p.x=p.y=3.5;
realm.buildings={};realm.claims={};realm.foes={};realm.people={};realm.roadLinks={};realm.roads={};
for(let y=-15;y<=15;y++)for(let x=-15;x<=15;x++)realm.nodes[cellKey(x,y)]={kind:'clear'};
assert(setRealmOptions(realm,{constructionCost:0,hazards:0,worldEvents:0}).ok);
const points=[];
for(let y=-8;y<=8;y+=.5)for(let x=-8;x<=8;x+=.5)
 if(inspectStructurePlacement(realm,p,'flag',x,y).ok)points.push({x,y});
assert(points.length,'a level neutral flag site');
const spot=points.find(({x,y})=>{
 const [a,b]=chunkAt(x,y);
 return !sitesFor(realm,a+1,b+1,realm.settlementGen)&&!sitesFor(realm,a-1,b-1,realm.settlementGen);
});
assert(spot);const [cx,cy]=chunkAt(spot.x,spot.y),rival=cellKey(cx-1,cy-1);
realm.claims[rival]='existing-rival';
const bad=applyRealm(realm,2,{action:'build',type:'flag',...spot,factionName:n,factionColor:'url(unsafe)'});
assert(!bad.ok&&!realm.factionStyles);
assert(!cleanFactionColor('#f00'));
const build=()=>applyRealm(realm,2,{action:'build',type:'flag',...spot,factionName:n,factionColor:c});
realm.localDialogue=true;
assert(build().ok);
assert(!realm.factionStyles,'staking, not completing, must not establish a faction');
const job=Object.values(realm.construction)[0];assert.equal(job.heraldry.color,c);
p.x=spot.x;p.y=spot.y;
assert(applyRealm(realm,2,{action:'cancelConstruction',id:job.id}).ok);
assert(!realm.factionStyles,'cancelled credentials never reserve a colour');
assert(build().ok);
const staged=Object.values(realm.construction)[0];assert.equal(staged.heraldry.name,n);
p.x=spot.x;p.y=spot.y;
for(let step=0;step<80&&!realm.factionStyles?.[id];step++)advanceRealm(realm,.2,[2]);
assert.deepEqual(playerFactionStyle(realm,2),{name:n,color:c});
const flag=Object.values(realm.buildings).find(b=>b.type==='flag'&&!b.generated);
assert(flag);
assert.equal(realm.claims[cellKey(cx+1,cy+1)],flag.id,'diagonal neutral chunk belongs to completed flag');
assert.equal(realm.claims[rival],'existing-rival','no territorial overwrite');
// Another finished structure can acquire its own neutral corners.
realm.localDialogue=false;
const exterior=points.find(x=>Math.hypot(x.x-spot.x,x.y-spot.y)>2.9&&inspectStructurePlacement(realm,p,'tent',x.x,x.y).ok);
if(exterior){
 const [bx,by]=chunkAt(exterior.x,exterior.y),expand=cellKey(bx+1,by+1);
 if(expand!==rival&&!sitesFor(realm,bx+1,by+1,realm.settlementGen)){
  delete realm.claims[expand];
  assert(applyRealm(realm,2,{action:'build',type:'tent',...exterior}).ok);
  assert.equal(realm.claims[expand],flag.id);
 }
}
assert.equal(validateFactionChoice(realm,3,'Blue Rose',c).ok,false);
const copy=structuredClone(realm);
copy.director.towns.a={id:'a',faction:'Heron Circle',flag:'town-a'};
copy.director.towns.b={id:'b',faction:'Heron Circle',flag:'town-b'};
copy.director.towns.d={id:'d',faction:'Oakward',flag:'town-d'};
const h=factionVisuals(copy),uniform=h.actor({id:'guard',watch:{},flag:flag.id});
assert.equal(uniform.color,c);assert.equal(h.banner(flag.id).name,n);
assert.equal(h.actor(copy.players[2]).color,c);
assert.deepEqual(h.banner('town-a'),h.banner('town-b'));
assert.notEqual(h.banner('town-a').color,h.banner('town-d').color);
assert.notEqual(h.banner('town-a').color,c);
copy.director.towns.a.faction='Oakward';
assert.deepEqual(factionVisuals(copy).banner('town-a'),h.banner('town-d'),'a captured banner adopts the controlling faction without changing its ID');

const inks=new Set(),mesh=new Proxy({}, {get(_o,_k){return(...args)=>args.filter(x=>typeof x==='string').forEach(x=>inks.add(x));}});
addActorModel(mesh,{x:0,y:0,id:'guard',hp:20,watch:{},factionColor:c},0);
addBuildingModel(mesh,{x:0,y:0,id:'test',type:'flag',hp:100,radius:1,factionColor:c},0);
assert(inks.has(c));
const edges=[],ctx=new Proxy({}, {get(t,k){return t[k]??(()=>{if(k==='stroke')edges.push(t.strokeStyle);});}});
for(let j=cy-2;j<=cy+2;j++)for(let i=cx-2;i<=cx+2;i++)p.vision[cellKey(i,j)]=Array(16).fill(65535);
const pos={x:flag.x,y:flag.y,scale:17,w:650,h:400};
drawReliefClaimEdges(ctx,realm,p,pos,{...pos,r:64},factionVisuals(realm));
assert(edges.includes(c+'b2'),'3D explored borders use the same pigment');
const unseen={vision:{}};
edges.length=0;drawReliefClaimEdges(ctx,realm,unseen,pos,{...pos,r:64},factionVisuals(realm));
assert.equal(edges.length,0);
console.log('PASS: valid identity created on completed banner only, other claims protected, diagonal expansion, save/load, conquest colors, military uniform and charted 3D borders.');
