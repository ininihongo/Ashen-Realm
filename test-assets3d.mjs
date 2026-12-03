import assert from 'node:assert/strict';
import {addActorModel,addBuildingModel,addLandscapeModel,addWorldProp} from './public/realms/assets3d.mjs';

function probe(){
 const faces=[],points=[],boxes=[];
 const ink=(...args)=>{
  const c=args.pop();assert.match(c,/^#[0-9a-f]{6}$/i);
  for(const p of args){assert.equal(p.length,3);assert(p.every(Number.isFinite));points.push(p);}
  faces.push([c,...args]);
 };
 return {faces,points,boxes,tri:ink,quad:ink,
  box(x,y,z,w,d,h,c,a=0){
   for(const v of [x,y,z,w,d,h,a])assert(Number.isFinite(v));
   for(const v of [w,d,h])assert(v>0);
   boxes.push([x,y,z,w,d,h,c,a]);const cos=Math.cos(a),sin=Math.sin(a);
   for(const dx of [-w/2,w/2])for(const dy of [-d/2,d/2])ink([x+dx*cos-dy*sin,y+dx*sin+dy*cos,z],[x+dx*cos-dy*sin,y+dx*sin+dy*cos,z+h],c);
  },
  axis(axis){const v=points.map(p=>p[axis]);return [Math.min(...v),Math.max(...v)];}
 };
}
const unit=(id,extra={})=>({id,x:3.25,y:-11,hp:100,face:1,...extra});
const actor=(o)=>{const p=probe();addActorModel(p,o,8,3);return p;};
const m=actor(unit('player-hero',{role:2,weapon:'quarterstaff'}));
assert.deepEqual(m.axis(2),[8,9],'the hero scales to one manufactured cube');
assert(m.boxes.length>7&&m.faces.length>100,'hero is an articulated mesh, not a single box');
assert(m.axis(0)[1]-m.axis(0)[0]<1);
assert(m.axis(1)[1]-m.axis(1)[0]<1);
const ally=actor(unit('player-ally',{role:3,weapon:'bow'})),civilian=actor(unit('neighbor',{settled:true})),guard=actor(unit('guard',{watch:{issued:'sword'}}));
const goblin=actor(unit('g1',{creature:'Goblin',tier:1})),wight=actor(unit('w2',{creature:'Wight',tier:2})),ogre=actor(unit('o3',{creature:'Ogre',tier:3}));
assert.equal(new Set([m,ally,civilian,guard,goblin,wight,ogre].map(p=>JSON.stringify(p.faces))).size,7);
assert(goblin.axis(2)[1]<9&&ogre.axis(2)[1]>9.25);
assert(guard.boxes.some(x=>x[6]==='#526674'),'guard crest is unique');
assert.deepEqual(actor(unit('player-hero',{role:2,weapon:'quarterstaff'})).faces,m.faces);
{
 const o=unit('player-hero',{role:2,weapon:'quarterstaff',aimX:1,aimY:0});
 const cue={kind:'melee',start:30,impact:30.25,contactEnd:30.375,end:30.95,x:1,y:0};
 const model=(extras,combatTime)=>{const p=probe();addActorModel(p,{...o,...extras},8,3,combatTime);return p;};
 const wind=model({combatCue:cue},30.24),impact=model({combatCue:cue},30.315),settle=model({combatCue:cue},30.57);
 assert.equal(new Set([wind,impact,settle].map(p=>JSON.stringify(p.faces))).size,3,'wind-up, live contact and recovery are distinct 3D poses');
 assert.deepEqual(wind.faces,model({presentation:{cue,time:30.24}},3).faces,'local prediction animates on its own synchronized combat clock');
 assert.deepEqual(model({combatCue:cue},31).faces,model({},31).faces,'3D pose clears after recovery');
 assert.notDeepEqual(model({guardHeld:true},30).faces,model({},30).faces,'holding guard raises the item before the hero');
}
const models=['tree','bush','stone','sapling','stump','spring'].map(kind=>{const p=probe();addLandscapeModel(p,kind,.5,4.5,2,.5);assert(p.axis(2)[1]>2);return p;});
assert.equal(new Set(models.map(p=>JSON.stringify(p.faces))).size,6);
const trees=[.1,.51,.91].map(v=>{const p=probe();addLandscapeModel(p,'tree',0,0,0,v);return p;});
assert.equal(new Set(trees.map(p=>JSON.stringify(p.faces))).size,3);
const white=probe();addLandscapeModel(white,'tree',0,0,0,.1,{index:3,snowCover:1});
assert(white.faces.length>trees[0].faces.length,'winter canopy gains physical snow caps');
const house={id:'h',type:'home',x:4.5,y:2.5,radius:1.3,angle:.37,hp:100,door:{open:true,hp:45}};
const plan={stories:3,variant:2,ramps:[
 {from:-.7,to:.7,v:.54,half:.14,lower:0},{from:.7,to:-.7,v:-.54,half:.14,lower:1}
],screen:{u:.14,v0:-.15,v1:.2}};
const exterior=probe();addBuildingModel(exterior,house,1,null,plan,.8);
assert(exterior.axis(2)[1]>=1+6+.7);
assert(exterior.boxes.some(b=>b[2]===1+6),'roof starts at exactly two cubes per story');
for(const story of [0,1,2]){
 const p=probe();addBuildingModel(p,house,1,story,plan,0);
 assert(p.boxes.some(b=>Math.abs(b[2]-(1+story*2))<1e-8),'selected story includes its floor slab at the right elevation');
 assert(p.axis(2)[1]<exterior.axis(2)[1],'cutaway omits roof');
}
const tent=probe(),side={id:'tent-a',type:'tent',x:2,y:2,radius:.95,hp:100,angle:.3};
addBuildingModel(tent,side,0);
assert(tent.axis(2)[1]<1.5,'canvas tents have a low ridge instead of a rigid two-cube house');
assert(tent.boxes.every(b=>b[5]<=.05||b[3]<.10&&b[4]<.10),'the tent exterior is fabric, stakes and poles, not stacked walls');
const revealed=probe();addBuildingModel(revealed,side,0,0);
assert.notDeepEqual(tent.faces,revealed.faces,'the tent retains a distinct enterable interior');
const wall=probe();addWorldProp(wall,'wall',{kind:'stone',a:{x:1,y:3},b:{x:5,y:5}},2);
assert(wall.boxes.length>=6&&wall.boxes.some(x=>x[2]>2));
const extras=['drop','ballista','cart','stakes'].map(k=>{const p=probe();addWorldProp(p,k,{x:1,y:2,kind:'wood'},1);assert(p.points.length>2);return p.faces;});
assert.equal(new Set(extras.map(x=>JSON.stringify(x))).size,4);
console.log('PASS: one-unit articulated hero, all actor classes, seasonal plants and stones, two-unit house floors with stepped roofs, rotated stairs and crafted world props.');
