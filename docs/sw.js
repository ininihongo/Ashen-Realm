/* Generated manifest includes SHA-256 of every file. Never mix builds. */
const CACHE="3d9f7e01dd01894d9b3f2fb9";
const FILES=[["realms/advisor.mjs","1c51e93e837ec68a634dda404eca9b4fa6b933ce4c6b32b0314425bb776a58f8"],["realms/architecture.mjs","befd98d81a1ebc4728cc2cfd8d3aaeb78e0fb65eea08d50d96626f1adf00081d"],["realms/assets3d.mjs","fe96ed59576392ced652250a1c6f5dd9de15c19ec382899ccd4de4aba355ee0a"],["realms/campaign.mjs","2033d649bde3390ee686d43235fabf0208c3bd845f1ba68ea476b9638be466fd"],["realms/civic-economy.mjs","b9cc4997f889cfa817baf11721729335babf96a7951c17153d6e2debe3117ccf"],["realms/detail-water.mjs","d46ed5d314b214c670f59a7f43ef30fee6d7a58144bc0b3f83ebd003f02c9b00"],["realms/display.mjs","c2ffb5772bfc46d724d4ef2857f743f97e6e80f892bc22530fb96bc11f7bb740"],["realms/gear-ui.mjs","206cbba72899e56136f003c730d6fb88f2b8fc4585aab357d45a2843cb8750c9"],["realms/gear.mjs","1bcfa83c34423e303df068977ac24ad870c5fa565d8d1a3552d3d09ae216c002"],["realms/hydrology.mjs","e793ae8317a4b45d1278633197cd251fc0aeae36647cfa77ffd2cd565823ae2c"],["realms/impact-audio.mjs","1e593b2246c5d85d6109a7043b6cc5b32f7fd4bc1db588c9695d51eb97f7ac89"],["realms/industry-ui.mjs","dc044b4954024fed39553b120d3096dac18a8efcd609ebfee5ec7f97d1fd75de"],["realms/industry.mjs","b7f4514c15572ff03502b1fe410e43bb08a80e21deb4af1f3a8535b43ae5695f"],["realms/march.mjs","32e781870e6af5321bd1c7d8a89649315fcb8f77c9600e308e1329355da33d8c"],["realms/motion.mjs","598dd2e59631c52fdcf3b15c12117c8ef679fe902dec8dd0c93ee00c7da2c06c"],["realms/ocean-swell.mjs","03f8b4352d3a1b1ad8a45c9a9e8f9bcc48d5aa2f539ec77276777be26d321364"],["realms/party-ui.mjs","11470eb9b7512f16da685c3dd8304a917c5c3ad714392fd14ee1f44afb523757"],["realms/radio.mjs","1d57fdeb47f66e2db3c373e9976f0d389a64165753cd93d76903fef673a04eea"],["realms/render.mjs","f3398f99ce2046838243bfbfd1705389f9add951baeae0e8e87ec4685a620895"],["realms/render3d.mjs","2cdaf0be3dfd0b8f16b9a72c66a4068897bb6d1df4dd0b3d093bb15789093eb8"],["realms/rules.mjs","5a47d4602c0cf0b66d0827c492dc6a04c9bd0e17d01f5db61eb0bdbb9729e9d6"],["realms/shop-ui.mjs","d636ec21640954d5f15858ed9db2dbaec57e0053c887190d29a7f7da2cf21b52"],["realms/shop.mjs","04c7c8991f67e20190f3e6ff96e2071450b61ff039ad2950c51e28c3382c884e"],["realms/sim.mjs","f2e86f1fb1daddc7c7a17abddc036b3ddaaa26b817dcda194e806890be681e4f"],["realms/terrain3d.mjs","6a9d0922a0d1b941ffd141b9b6a0756925597540844941bc1085b7f9349b69f6"],["realms/ui.mjs","87780840ff7f04067efe5acc9367ee8657a2f950d5b54bd6142e51f3538bf395"],["realms/view.css","40905c9466ba04be87bf192a8e74f3702993cd8d09fc4d9419e4830a42068a3c"],["realms/voxels.mjs","132253abc15f38276c3d7173a62da106a411144eb2bd96d1ce9b2a6f4eed5a40"],["realms/waves.mjs","5dd8865ec20e24746efbadf2ae6f6698b50c9f3a8d12f03dd92688df8c70be9d"],["realms/weather.mjs","f1c1a3ad326cdbc2a43b7d2183ed06db24fa90976aa22a7c19607fe380dcbb63"],["realms/wildlife.mjs","ebc91b28c111399ce37e472a327c3372481ec9cef0bbe50e905753d3f7d24e01"],["realms/world.mjs","62b9488ba4a0844759b4eb066f313b1c9bf8637cd49deb6cafa35653abca08dd"],["index.html","6fb934a303f4214a2518327b9945913d8bbf309ac053c56231f02a851cac0210"],["browser.mjs","3a9acef41fa691172430088cc3bfb5ca21c17009a2d55af787dc8cf4f55fdd52"],["realms/touch.mjs","2ffabee31d016c4e41615ecf5279796dd0fdf9e580ee6144566442e8d83d2834"],["realms/distance-fog.mjs","6782b1e15c51c2e47d52b6ec2aa6799f6b94d99b6e40730050d0b2962f7efb74"],["realms/road-alignment.mjs","eddbd049949033666f32a2007146c8b5b64603788ccc2daf58ee60f592b1d65f"],["touch.css","e0fb5cc5fc3a94b987fea6204acc904498daed9b3ca53fc950dc61630dd55c32"]];
const SCOPE=self.registration.scope;
const PREFIX='nan-browser-preview:'+SCOPE+':';
const url=path=>new URL(path,SCOPE).href;
const toHex=bytes=>Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const name=PREFIX+CACHE,cache=await caches.open(name);
 try{
  for(const [path,hash] of FILES){
   const response=await fetch(url(path),{cache:'reload',redirect:'error'});
   if(!response.ok||toHex(await crypto.subtle.digest('SHA-256',await response.clone().arrayBuffer()))!==hash)
    throw Error('Game files not ready: '+path);
   await cache.put(url(path),response);
  }
 }catch(error){await caches.delete(name);throw error;}
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const name of await caches.keys())if(name.startsWith(PREFIX)&&name!==PREFIX+CACHE)await caches.delete(name);
 await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
 if(event.request.method!=='GET')return;
 const at=new URL(event.request.url),base=new URL(SCOPE);
 if(at.origin!==base.origin||!at.pathname.startsWith(base.pathname))return;
 const path=at.pathname.slice(base.pathname.length),home=event.request.mode==='navigate'&&(!path||path==='index.html');
 if(!home&&!FILES.some(([p])=>p===path))return;
 event.respondWith((async()=>{
  const cache=await caches.open(PREFIX+CACHE);
  const response=await cache.match(url(home?'index.html':path));
  return response??new Response('Cached game files are missing. Clear this site’s cache (not its saves) before reconnecting.',{status:503,headers:{'Content-Type':'text/plain;charset=utf-8'}});
 })());
});
