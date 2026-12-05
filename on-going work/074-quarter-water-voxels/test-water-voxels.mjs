import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const {waterFacets,WATER_VOXELS_PER_TILE,waterColor,waterOpacity}=await import(pathToFileURL(resolve(process.argv[2],'terrain3d.mjs')));
assert.equal(WATER_VOXELS_PER_TILE,4);
const ground=[[0,0,0],[1,0,0],[1,1,0],[0,1,0],[.5,.5,0]];
const horizontal=z=>ground.map(([x,y])=>[x,y,z]);
function faces(water,depth,detail){
 const rows=[];
 const count=waterFacets({tri(...args){rows.push(args);}},0,0,water,ground,depth,[],2,false,detail);
 assert.equal(rows.length,count);
 return rows;
}
function area(rows){
 return rows.reduce((sum,[[ax,ay],[bx,by],[cx,cy]])=>sum+Math.abs((bx-ax)*(cy-ay)-(by-ay)*(cx-ax))/2,0);
}
const near=faces(horizontal(1),.5,1),far=faces(horizontal(1),.5,0);
assert.equal(near.length,64);assert.equal(far.length,4);assert.equal(area(near),1);assert.equal(area(far),1);
assert.equal(new Set(near.map(([, , ,c])=>c)).size,4);
for(const [a,b,c,,opacity] of near){
 assert.equal(opacity,.5);
 for(const k of [0,1])assert(Math.max(a[k],b[k],c[k])-Math.min(a[k],b[k],c[k])<=.25);
}
const mid=near.flatMap(f=>f.slice(0,3)).filter(([x,y])=>x*4%1===.5&&y*4%1===.5);
assert.equal(new Set(mid.map(p=>p.slice(0,2).join(','))).size,16);
const slope=ground.map(([x,y])=>[x,y,x+y-.67]);
const sliced=faces(slope,.3,1);
assert(Math.abs(area(sliced)-area(faces(slope,.3,0)))<1e-10);
assert(sliced.flatMap(f=>f.slice(0,3)).every(p=>p[2]>=.012-1e-10),'Fine shore does not extend into a dry bed');
assert.equal(faces(horizontal(-1),0,1).length,0);
assert.equal(waterColor(.2),waterColor(1));assert.notEqual(waterColor(3),waterColor(1));
assert.equal(waterOpacity(.1),.1);assert.equal(waterOpacity(3),1);
console.log('PASS: sixteen quarter-width 3D water diamonds cover exactly one terrain tile, preserving bank contours, color depth, and opacity');
