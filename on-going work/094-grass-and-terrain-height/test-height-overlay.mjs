import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {runInNewContext} from 'node:vm';
for(const dir of process.argv.slice(2)){
 const ui=readFileSync(resolve(dir,'realms/ui.mjs'),'utf8');
 const html=readFileSync(resolve(dir,dir.endsWith('/public')?'realms/index.html':'index.html'),'utf8');
 assert.match(html,/<button id="nearbyHeights" type="button" aria-pressed="false">Nearby terrain height: Off<\/button>/);
 const field=ui.slice(ui.indexOf('function placementCandidates(plan)'),ui.indexOf('function nearbyResidentReport()'));
 const calls=[],hero={x:10.5,y:20.5,fogRevision:1},check=(...x)=>calls.push(x);
 const ctx={fillText:(...x)=>check('label',...x),stroke:()=>check('outline'),fill:()=>check('fill'),
  beginPath(){},moveTo(){},lineTo(){},closePath(){},save(){},restore(){}};
 const plan={heightOnly:true};
 const world={time:1,mapRevision:1};
 const cam={x:10.5,y:20.5,w:800,h:800,scale:25,mist:{on:true}};
 const point=(x,y)=>({x:400+(x-cam.x)*cam.scale,y:400+(y-cam.y)*cam.scale,behind:false});
 const scenario={cam,ctx,s:world,me:()=>hero,mapPoint:point,placementPreview:null,drawingRelief:false,
  explored:(_,x,y)=>y===20&&[10,11,12].includes(x),fogShown:(_,x)=>x<12,
  groundHeight:(_,x,y)=>x-y+.375,reliefDiamond:(_,x,y)=>[[x,y,0],[x+1,y,0],[x+1,y+1,0],[x,y+1,0]],
  reliefProject:(_,x,y)=>point(x,y),plan,inspectStructurePlacement(){throw Error('read-only height mode must never run placement checks');}};
 runInNewContext(field+'\ndrawPlacement(plan,null);',scenario);
 assert.equal(calls.filter(e=>e[0]==='outline').length,2);
 assert.equal(calls.some(e=>e[0]==='fill'),false);
 assert.deepEqual(calls.filter(e=>e[0]==='label').map(e=>e[1]),['-9.63','-8.63']);
 calls.length=0;scenario.drawingRelief=true;runInNewContext(field+'\ndrawPlacement(plan,null);',scenario);
 assert.equal(calls.filter(e=>e[0]==='label').length,2);
 calls.length=0;cam.scale=10;runInNewContext(field+'\ndrawPlacement(plan,null);',scenario);
 assert.equal(calls.length,0,'world map does not get unreadable height labels');
 assert.match(ui,/else if\(mode&&p.hp>0&&terrainHeightsOn&&!cleanFrame\)drawPlacement\(terrainHeightPlan,null\)/);
 assert.match(ui,/terrainHeightsOn=!terrainHeightsOn/);
 console.log('PASS terrain height renderer: exact values, shared 2D/3D labels, fog, zoom and no building checks: '+dir);
}
