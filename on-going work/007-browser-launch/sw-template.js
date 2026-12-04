/* Generated manifest includes SHA-256 of every file. Never mix builds. */
const CACHE=__CACHE__;
const FILES=__FILES__;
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
