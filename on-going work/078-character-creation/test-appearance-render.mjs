import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const load=f=>import(pathToFileURL(resolve(process.argv[2],f)));
const {addActorModel,actorVisualHeight}=await load('assets3d.mjs');
const {RealmMesh,drawHeroPreview,actorMeshDetail}=await load('render3d.mjs');
const {drawClassicActor}=await load('render.mjs');
const {gearBuild,generateGearPart,gearEquipAction}=await load('gear.mjs');
const actor={x:0,y:0,aimX:1,aimY:0,hp:100,role:2,gender:'female',id:'render-test',appearance:{gender:'female',head:'oval',hair:'bald',body:'balanced',height:175,skin:'fair'}};
const hair=['bald','cropped','sidepart','swept','braid','bun','ponytail','shoulder','curly','locks','undercut','crest'];
const heads=['oval','round','square','long','heart','angular'],bodies=['slight','slim','balanced','athletic','broad','stout'];
const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
function mesh(o,detail=true){const m=new RealmMesh();addActorModel(m,o,0,0,0,9,detail);assert(m.values.length&&m.values.every(Number.isFinite));return m;}
function height(m){let h=0;for(let i=2;i<m.values.length;i+=6)h=Math.max(h,m.values[i]);return h;}
function fingerprint(o){return digest(mesh(o).values);}
function probeContext(){
 const cmds=[];
 const gt=new Proxy({},{
  get(_,k){if(k==='createLinearGradient')return()=>({addColorStop:(...args)=>cmds.push(['stop',...args])});return (...args)=>cmds.push([k,...args]);},
  set(_,k,value){cmds.push([k,value]);return true;}
 });
 return {gt,cmds};
}
function classic(o){const {gt,cmds}=probeContext();drawClassicActor(gt,o,120,150,44,'#bc9c86',0,9);return digest(cmds);}
for(const [key,choices] of [['hair',hair],['head',heads],['body',bodies]]){
 const variants=choices.map(choice=>({...actor,appearance:{...actor.appearance,[key]:choice}}));
 assert.equal(new Set(variants.map(fingerprint)).size,choices.length,key+' visibly affects live 3D geometry');
 assert.equal(new Set(variants.map(classic)).size,choices.length,key+' visibly affects the Classic renderer');
}
const short={...actor,appearance:{...actor.appearance,height:145}},tall={...actor,appearance:{...actor.appearance,height:205}};
assert(height(mesh(tall))>height(mesh(short))*1.35);
assert(height(mesh({...tall,child:true}))<height(mesh(tall))*.69);
assert(actorVisualHeight({...tall,child:true})<actorVisualHeight(tall)*.69);
const dressed={...actor,appearance:{...actor.appearance,hair:'braid'}};
const naked=fingerprint(dressed),mapNaked=classic(dressed);
const armored=gearBuild('armor',['mail','lining','buckles'].map((part,i)=>generateGearPart(part,1,.5,'render-'+i)),'mail-test');
assert(armored);
dressed.gearItems={ [armored.id]:armored };
assert(gearEquipAction(dressed,{action:'gearEquip',gear:armored.id}).ok);
assert.equal(dressed.armor,'armor');
assert.notEqual(fingerprint(dressed),naked);assert.notEqual(classic(dressed),mapNaked);
assert.equal(fingerprint(dressed),fingerprint({...dressed,appearance:{...dressed.appearance,hair:'bald'}}),'the worn plate helmet covers actual hair');
assert(gearEquipAction(dressed,{action:'gearUnequip',slot:'armor'}).ok);
assert.equal(dressed.armor,null);assert.equal(fingerprint(dressed),naked);assert.equal(classic(dressed),mapNaked);
assert.equal(new Set([null,'armor','leathers','robes'].map(armor=>fingerprint({...dressed,armor}))).size,4);
assert.equal(new Set([null,'armor','leathers','robes'].map(armor=>classic({...dressed,armor}))).size,4);
// A nonhuman does not accidentally acquire a hairstyle from malformed appearance data.
const goblin={x:0,y:0,id:'goblin-test',hp:40,creature:'Goblin',warKind:'Goblin',aimX:1,aimY:0};
assert.equal(fingerprint(goblin),fingerprint({...goblin,appearance:{hair:'crest',height:205,body:'broad'}}));
// Distant crowds still look like themselves, but do not draw sub-pixel geometry.
const overview={x:0,y:0,scale:14},peer={...actor,x:12,appearance:{...actor.appearance,hair:'locks'}};
assert.equal(actorMeshDetail(overview,peer,peer.id),true);
assert.equal(actorMeshDetail(overview,goblin,actor.id),true);
assert.equal(actorMeshDetail(overview,{...peer,x:2},'local'),true);
assert.equal(actorMeshDetail({...overview,scale:30},peer,'local'),true);
assert.equal(actorMeshDetail(overview,peer,'local'),false);
const firstPerson={...overview,h:720,h3:.8,fp:{yaw:0,pitch:0,fov:Math.PI/2}};
assert.equal(actorMeshDetail(firstPerson,peer,'local'),true);
assert.equal(actorMeshDetail(firstPerson,{...peer,x:25},'local'),false);
const closeModel=mesh(peer),distantModel=mesh(peer,false);
assert(distantModel.layers.length<=closeModel.layers.length*.78);
assert(Math.abs(height(distantModel)-height(closeModel))<.06);
assert.notEqual(digest(distantModel.values),digest(mesh({...peer,appearance:{...peer.appearance,hair:'bald'}},false).values));
assert.notEqual(digest(distantModel.values),digest(mesh({...peer,appearance:{...peer.appearance,skin:'deep'}},false).values));
assert.equal(new Set([null,'armor','leathers','robes'].map(armor=>digest(mesh({...peer,armor},false).values))).size,4);
assert.equal(digest(mesh(goblin,true).values),digest(mesh(goblin,false).values));
const {gt,cmds}=probeContext(),canvas={width:260,height:370,getContext:()=>gt};
assert(drawHeroPreview(canvas,tall.appearance,0));
const studioA=digest(cmds);assert(cmds.filter(([name])=>name==='fill').length>100);
cmds.length=0;assert(drawHeroPreview(canvas,tall.appearance,.9));assert.notEqual(digest(cmds),studioA);
console.log('PASS: all human hair/head/body silhouettes in real 3D and Classic models, height and child scale, exact equip/unequip and helmet cover, unchanged Goblin, turning studio mesh; locs crowd model '+closeModel.layers.length+' → '+distantModel.layers.length+' triangles');
