import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const {sceneryDetail,sceneryRanges,sceneryAnchor,SCENERY_LOD_MARGIN=3}=await import(pathToFileURL(resolve(process.argv[2],'render3d.mjs')));
for(const [low,soft] of [[false,false],[true,false],[false,true],[true,true]]){
 const {rich,detail,outer,extra,drop}=sceneryRanges(low,soft,true);
 assert(rich>=8&&detail>=13&&outer>=19&&extra>0&&drop>=14);
 assert.equal(sceneryRanges(low,soft,false).rich,0);
 let ax,ay,count=0;
 for(let i=0;i<450;i++){
  const px=i*.12-30,py=i*.085-15;
  ax=sceneryAnchor(px,ax);ay=sceneryAnchor(py,ay);
  assert(Math.abs(px-ax)<=6&&Math.abs(py-ay)<=6);
  // A densely populated square around the player: check every node, not a
  // fixed number of nearest winners. The origin itself crosses chunk seams.
  for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++){
   assert.equal(sceneryDetail((px+dx-ax)**2+(py+dy-ay)**2,0,rich,detail)>=1,true);count++;
  }
  assert.equal(sceneryDetail((px+4-ax)**2+(py-4-ay)**2,0,rich,detail)>=1,true);
 }
 assert(count>4000);
 for(const seam of [-16,-8,0,8,16]){
  ax=sceneryAnchor(seam-.2);ay=sceneryAnchor(seam+.2);
  for(let i=0;i<20;i++)assert.equal(sceneryAnchor(seam+(i%2?.2:-.2),ax),ax);
 }
 assert.equal(sceneryDetail((rich+.1)**2,2,rich,detail,5),2);
 assert.equal(sceneryDetail((detail+.1)**2,1,rich,detail,5),1);
 assert.equal(sceneryDetail((detail+.1)**2,0,rich,detail,5),0);
 assert.equal(sceneryDetail((detail+6)**2,2,rich,detail,5),0);
 assert.equal(sceneryDetail(drop**2,0,0,drop),1);
 assert.equal(sceneryDetail((drop+2)**2,1,0,drop),1);
 assert.equal(sceneryDetail((drop+SCENERY_LOD_MARGIN+1)**2,1,0,drop),0);
}
console.log('PASS: nearby scenery stays detailed across positive and negative chunk seams, with hysteresis, reduced low-power ranges, and distant LOD.');
