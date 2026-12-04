import {existsSync,mkdirSync,readdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {installSocialUI} from './social-ui-build.mjs';
import {independentFingers} from './multitouch-build.mjs';
import {installFavor} from './favor-build.mjs';
import {installProperty} from './property-build.mjs';
import {addLockpicks} from './lockpicks-build.mjs';
const tapHere=new URL('tap-build.mjs',import.meta.url);
const {contextualTapUI,contextualTouchMenu}=await import((existsSync(tapHere)?tapHere:new URL('../011-contextual-taps/tap-build.mjs',import.meta.url)).href);
const [source,out]=process.argv.slice(2);
if(!source||!out)throw Error('Usage: node build.mjs <public/realms folder> <empty output folder>');
const locate=name=>{const here=new URL(name,import.meta.url);return existsSync(here)?here:new URL('../007-browser-launch/'+name,import.meta.url);};
const read=name=>readFileSync(locate(name),'utf8');
const {installTouchHooks}=await import(locate('touch-build.mjs').href);
const roadFile=name=>{const here=new URL(name,import.meta.url);return existsSync(here)?here:new URL('../010-straight-roads/'+name,import.meta.url);};
const {roadWorld,roadTerrain,roadClassic,roadRelief,roadPlacement}=await import(roadFile('road-build.mjs').href);
const {addFogToUI,addFogToClassic,addFogToRelief,addBackgroundIndexes}=await import((existsSync(new URL('fog-build.mjs',import.meta.url))?new URL('fog-build.mjs',import.meta.url):new URL('../009-frontier-mist/fog-build.mjs',import.meta.url)).href);
const realms=join(out,'realms');
mkdirSync(realms,{recursive:true});
const files={};
for(const name of readdirSync(source).sort()){
 if(!/^[\w-]+\.(mjs|css)$/.test(name))continue;
 let data=readFileSync(join(source,name),'utf8');
 if(name==='ui.mjs'){
  const match=" OFFLINE&&document.documentElement.dataset.release==='living-frontier'?";
  if(!data.includes(match))throw Error('Unexpected browser save configuration');
  data=data.replace(match," OFFLINE&&document.documentElement.dataset.release==='browser-preview'?'nan-browser-preview:':\n"+match);
  const panelStart=data.indexOf(" if(OFFLINE)return '<h3>Offline play</h3>");
  const panelEnd=data.indexOf(" if(!ON_HOST)return",panelStart);
  if(panelStart<0||panelEnd<0||!data.slice(panelStart,panelEnd).includes('Open a running host on this PC'))
   throw Error('Unexpected offline connections menu');
  data=data.slice(0,panelStart)+" if(OFFLINE)return '<h3>Browser solo play</h3><p>This browser keeps your solo save. Export or import it from the title screen.</p><p>This preview does not host multiplayer or connect to GitHub backups.</p>'+back;\n"+data.slice(panelEnd);

  data=installSocialUI(contextualTapUI(roadPlacement(addFogToUI(installTouchHooks(data)))));
 }
 if(name==='render.mjs')data=roadClassic(addFogToClassic(data));
 if(name==='render3d.mjs')data=roadRelief(addFogToRelief(data));
 if(name==='world.mjs')data=roadWorld(data);
 if(name==='terrain3d.mjs')data=roadTerrain(data);
 if(name==='sim.mjs')data=installProperty(installFavor(addBackgroundIndexes(data)));
 data=addLockpicks(name,data);
 files['realms/'+name]=data;
}
let html=readFileSync(join(source,'index.html'),'utf8');
html=html.replace('<html lang="en">','<html lang="en" data-edition="local" data-release="browser-preview">')
 .replaceAll('"/realms/','"./realms/')
 .replace('href="/"','href="./"')
 .replace('</head>','<link rel="stylesheet" href="./touch.css"></head>')
 .replace('id="live" class="prim"','id="live" hidden')
 .replace('id="solo">Start solo realm','id="solo" class="prim">Start a Solo Realm')
 .replace('Continue saved realm','Continue a Previous Realm')
 .replace('Daedalus runs the campaign as Dungeon Master, without an avatar. The radio keeps messages without blocking play.','Your solo realm stays in this browser. To join multiplayer, open a host’s invite link.')
 .replace('<output id="lobbyStatus"', '<div class="join"><button id="exportRealm">Export Save</button><button id="importRealm">Import Save</button><input id="importRealmFile" type="file" accept=".json,application/json" hidden></div><p id="browserStatus" role="status"></p><output id="lobbyStatus"')
 .replace('<a href="/expedition">Original island campaign</a>','<span id="offlineStatus" role="status">Preparing offline play…</span>')
 .replace('</body>','<script type="module" src="./browser.mjs"></script></body>');
if(!html.includes('id="offlineStatus"')||!html.includes('data-edition="local"'))throw Error('Unexpected game page');
files['index.html']=html;
files['browser.mjs']=read('browser.mjs');
files['realms/touch.mjs']=independentFingers(contextualTouchMenu(read('touch.mjs')));
files['realms/distance-fog.mjs']=readFileSync(existsSync(new URL('distance-fog.mjs',import.meta.url))?new URL('distance-fog.mjs',import.meta.url):new URL('../009-frontier-mist/distance-fog.mjs',import.meta.url),'utf8');
files['realms/road-alignment.mjs']=readFileSync(roadFile('road-alignment.mjs'),'utf8');
files['touch.css']=read('touch.css');
const sha=data=>createHash('sha256').update(data).digest('hex');
const manifest=Object.entries(files).map(([path,data])=>[path,sha(data)]);
for(const [path,data] of Object.entries(files))writeFileSync(join(out,path),data);
writeFileSync(join(out,'.nojekyll'),'');
const template=read('sw-template.js');
writeFileSync(join(out,'sw.js'),template.replace('__CACHE__',JSON.stringify(sha(JSON.stringify([template,manifest])).slice(0,24))).replace('__FILES__',JSON.stringify(manifest)));
