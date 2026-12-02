import {existsSync,readFileSync,writeFileSync,mkdirSync,rmSync} from 'node:fs';
const assets={};
const files=[['/','realms/index.html','text/html'],['/expedition','index.html','text/html'],['/style.css','style.css','text/css'],
 ...['model','art','game','live'].map(s=>['/'+s+'.mjs',s+'.mjs','application/javascript']),
 ...['world.mjs','weather.mjs','hydrology.mjs','waves.mjs','ocean-swell.mjs','detail-water.mjs','rules.mjs','sim.mjs','voxels.mjs','campaign.mjs','radio.mjs','ui.mjs','render.mjs','terrain3d.mjs','render3d.mjs','assets3d.mjs','motion.mjs','gear.mjs','gear-ui.mjs','shop.mjs','shop-ui.mjs','display.mjs','party-ui.mjs','view.css'].map(s=>['/realms/'+s,'realms/'+s,s.endsWith('.css')?'text/css':'application/javascript'])];
for(const [path,file,type] of files)assets[path]={content:readFileSync('public/'+file,'utf8'),type:type+'; charset=utf-8'};
const model=assets['/model.mjs'].content;
const realm=['weather','world','rules','gear','shop','campaign','radio','ocean-swell','detail-water','waves','voxels','hydrology','sim'].map(s=>assets['/realms/'+s+'.mjs'].content.replace(/^import.+\n/gm,'').replace(/^export /gm,'')).join('\n');
const server=readFileSync('worker/server.mjs','utf8').replace(/^import.+\n/gm,'')+'\n'+readFileSync('worker/realm-server.mjs','utf8')+'\n'+readFileSync('worker/realm-party.mjs','utf8')+'\n'+readFileSync('worker/realm-wake.mjs','utf8')+'\n'+readFileSync('worker/campaign-source.mjs','utf8')+'\n'+readFileSync('worker/radio-provider.mjs','utf8');
rmSync('dist',{force:true,recursive:true});mkdirSync('dist/.openai',{recursive:true});mkdirSync('dist/server',{recursive:true});
if(existsSync('.openai/hosting.json'))writeFileSync('dist/.openai/hosting.json',readFileSync('.openai/hosting.json'));
writeFileSync('dist/server/index.js','const ASSETS = '+JSON.stringify(assets)+';\n'+model+'\nconst Realms=(()=>{\n'+realm+'\nreturn {distance,createRealm,advanceRealm,advanceRealmCombatMotion,combatIsHot,setRealmFacing,applyRealm,terrain,nodeAt,waterTile,nearSites,REALM_MOTION_MS,replayRealmMotion,enableDirector,enableLivingFrontier,enableSlowerClock,enableOceanCycle,oceanWaterAvailable,applyDirector,stewardView,validateJob,validateHubQuests,setRealmOptions,applyRealmCreationOptions,radioContext,applyAutomaticRadio,realmGuest,noteWorld,realmEditStock,realmCustomEvent,annexWorld};})();\n'+server);
