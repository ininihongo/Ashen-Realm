const $=id=>document.getElementById(id);
const status=$('browserStatus');
const show=message=>status.textContent=message;
const saveKey='nan-browser-preview:ember-realms-v1';
const limit=12*1024*1024;
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
function realmValid(s){
 const p=s?.players?.[2];
 return object(s)&&s.v===1&&Number.isInteger(s.seed)&&s.seed>=0&&s.seed<=0xffffffff&&
  Number.isFinite(s.time)&&s.time>=0&&object(p)&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&
  object(p.pack)&&object(p.stats)&&object(p.vision)&&['buildings','claims','nodes','roads','drops','people','foes','markets','known','formations','earth','waters'].every(k=>object(s[k]))&&
  ['shots','fx','log'].every(k=>Array.isArray(s[k]));
}
$('exportRealm').onclick=()=>{
 try{
  const realm=JSON.parse(localStorage.getItem(saveKey));
  if(!realmValid(realm))return show('Start or continue a solo realm before exporting.');
  const url=URL.createObjectURL(new Blob([JSON.stringify({format:'new-age-nights-solo',version:1,realm})],{type:'application/json'}));
  const a=document.createElement('a');a.href=url;a.download='new-age-nights-solo.json';a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
  show('Solo backup exported.');
 }catch{show('Browser storage is unavailable. No backup was exported.');}
};
async function importRealm(){
 const input=$('importRealmFile'),file=input.files[0];input.value='';
 if(!file)return;
 try{
  if(file.size>limit)throw Error('File too large.');
  const parsed=JSON.parse(await file.text(),(k,v)=>['__proto__','prototype','constructor'].includes(k)?undefined:v);
  const realm=parsed?.format==='new-age-nights-solo'&&parsed.version===1?parsed.realm:parsed;
  if(!realmValid(realm))throw Error('Not a supported solo realm save.');
  if($('lobby').hidden)return show('Return to the title screen before importing a save.');
  if(localStorage.getItem(saveKey)&&!confirm('Replace the solo save for this browser preview? Export it first if you want to keep it.'))return;
  localStorage.setItem(saveKey,JSON.stringify(realm));
  $('resume').hidden=false;show('Solo save imported. Choose Continue a Previous Realm.');
 }catch(e){show(e.name==='QuotaExceededError'?'This browser has no room for that save. The previous save was not replaced.':'Could not import this file. The previous save was not replaced.');}
}
$('importRealmFile').onchange=()=>void importRealm();
$('importRealm').onclick=()=>$('importRealmFile').click();
const offline=$('offlineStatus');
if('serviceWorker' in navigator&&window.isSecureContext){
 navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(reg=>{
  function reflect(){
   if(reg.waiting&&navigator.serviceWorker.controller){
    offline.textContent='Update ready. Close all game tabs, then reopen your bookmark.';
    reg.waiting.postMessage({type:'realm-release-query'});
   }
   else if(navigator.serviceWorker.controller)offline.textContent='Ready for offline play in this browser.';
  }
  const watch=()=>{
   const worker=reg.installing;
   worker?.addEventListener('statechange',()=>{
    reflect();
    if(worker.state==='redundant'&&!navigator.serviceWorker.controller)
     offline.textContent='Offline setup did not finish. Reload while online to retry.';
   });
  };
  reg.addEventListener('updatefound',watch);
  watch();
  navigator.serviceWorker.addEventListener('controllerchange',reflect);
  reflect();
  void reg.update().catch(()=>{});
 }).catch(()=>{offline.textContent='Offline cache unavailable in this browser. You can still play online.';});
}else offline.textContent='Offline caching requires HTTPS and a compatible browser.';
