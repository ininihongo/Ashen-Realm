import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
const editions=process.argv.length>2?process.argv.slice(2).map(x=>pathToFileURL(resolve(x)).href):['../../docs','../../host/public'];
function canvas(){
 const trace=[],gradient=()=>({addColorStop(t,c){trace.push(['stop',t,c]);}});
 return {trace,createLinearGradient(...a){trace.push(['gradient',...a]);return gradient();},
  createRadialGradient(...a){trace.push(['radial',...a]);return gradient();},
  beginPath(){},moveTo(...a){trace.push(['move',...a]);},lineTo(...a){trace.push(['line',...a]);},
  stroke(){trace.push(['stroke',this.lineWidth]);},arc(){},fill(){}};
}
for(const root of editions){
 const {roadFinish,roadVerge,classicRoadStroke,classicRoadJoint,createTerrainRoadPainter}=await import(root+'/realms/road-surfaces.mjs');
 const dirt=roadFinish('dirt','major'),stone=roadFinish('stone','town');
 assert.notDeepEqual(dirt.color,stone.color);
 assert.notDeepEqual(roadFinish('wood','town').color,stone.color);
 assert(roadFinish('wood','town',1).color[2]>roadFinish('wood','town',0).color[2]);
 assert(roadFinish('dirt','foot').weight<dirt.weight);
 assert.equal(roadFinish('constructor','major').type,'dirt');
 const flat=canvas();
 classicRoadStroke(flat,5,12,45,42,.82,dirt,25,false);
 assert.deepEqual(flat.trace.filter(op=>op[0]==='move'||op[0]==='line'),[['move',5,12],['line',45,42]]);
 const stops=flat.trace.filter(op=>op[0]==='stop');
 assert.equal(stops.length,6);
 assert.equal(stops[0][1],0);assert.equal(stops.at(-1)[1],1);
 assert.match(stops[0][2],/,0\)$/);assert.match(stops.at(-1)[2],/,0\)$/);
 assert(stops[2][2].endsWith(',0.82)'));
 const atlas=canvas();
 classicRoadStroke(atlas,5,12,45,42,.82,dirt,3,false);
 classicRoadStroke(atlas,5,12,45,42,.82,dirt,3,true);
 assert.deepEqual(atlas.trace.map(op=>op[0]),['move','line','stroke']);
 const joint=canvas();classicRoadJoint(joint,2,3,.53,stone,25);
 assert(joint.trace.some(op=>op[0]==='radial'));
 assert(joint.trace.at(-1)[2].endsWith(',0)'));
 const relief=(x,y)=>2*x-.9*y+(Math.floor(x)===x?0:.41);
 const ground=(x,y)=>[.2+.01*x,.35+.01*y,.18];
 let samples=0;
 const paint=createTerrainRoadPainter({
  see:(x,y)=>x<1,
  diamond:(x,y)=>{samples++;return [[x,y],[x+1,y],[x+1,y+1],[x,y+1],[x+.5,y+.5]].map(([u,v])=>[u,v,relief(u,v)]);},
  shade:ground
 });
 const faces=[],mesh={groundTri(...a){faces.push(a);}};
 const from=[.28,.18],to=[1.66,.83],width=.82,outer=roadVerge(width,'dirt').outside;
 assert.equal(paint(mesh,...from,...to,width,dirt),faces.length);
 assert(faces.length>5&&faces.length<80,'split only the traversed facets');
 const d=Math.hypot(to[0]-from[0],to[1]-from[1]),nx=-(to[1]-from[1])/d,ny=(to[0]-from[0])/d;
 let edge=0,core=0;
 for(const f of faces)for(let i=0;i<3;i++){
  const [x,y,z]=f[i],c=f[i+3],u=x-Math.floor(x),v=y-Math.floor(y),local=Math.min(u,1-u,v,1-v)*.82;
  assert(x<=1+1e-8,'does not leak across uncharted edge');
  assert(Math.abs(z-(2*x-.9*y+local+.025))<1e-8,'road follows the same non-flat triangle as terrain');
  const offset=Math.abs((x-from[0])*nx+(y-from[1])*ny);
  if(Math.abs(offset-outer)<1e-8){edge++;c.forEach((v,k)=>assert(Math.abs(v-ground(x,y)[k])<1e-8));}
  if(offset<=roadVerge(width,'dirt').core+1e-8){core++;assert(c[0]>.48);}
 }
 assert(edge>0&&core>0,'blends into original soil at the outer edge and retains a visible inner track');
 const firstSamples=samples;
 paint(mesh,...from,...to,width,dirt);
 assert.equal(samples,firstSamples,'nearby links reuse already-sampled ground');
 assert.equal(paint(mesh,0,0,0,0,width,dirt),0);
 console.log('PASS '+root+' terrain-conforming road depth, feathering, materials, chart masking, and straight economical atlas strokes');
}
