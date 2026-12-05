import {dynastyFallSnapshots} from './sim.mjs';
const DB='new-age-nights-dynasty-archives',STORE='fallen';
function dynastyArchiveKey(s,role){const p=s.players[role];return s.dynastyId+':'+role+':'+(p.life??0);}
function openDynastyArchive(){
 return new Promise((ok,fail)=>{
  const req=indexedDB.open(DB,1);
  req.onupgradeneeded=()=>req.result.createObjectStore(STORE);
  req.onsuccess=()=>ok(req.result);req.onerror=()=>fail(req.error);
 });
}
function reqResult(req){return new Promise((ok,fail)=>{req.onsuccess=()=>ok(req.result);req.onerror=()=>fail(req.error);});}
function finalFall(s,role){return dynastyFallSnapshots(s)[role]??s;}
export async function archiveSoloFall(s,role){
 if(!s.players[role]?.runEnded)return false;
 const db=await openDynastyArchive();
 try{
  const key=dynastyArchiveKey(s,role);
  return await new Promise((ok,fail)=>{
   const tx=db.transaction(STORE,'readwrite'),store=tx.objectStore(STORE),get=store.getKey(key);
   get.onsuccess=()=>{if(get.result===undefined)store.add(finalFall(s,role),key);};
   tx.oncomplete=()=>ok(true);tx.onerror=()=>fail(tx.error);tx.onabort=()=>fail(tx.error);
  });
 }finally{db.close();}
}
export async function exportSoloFall(s,role){
 if(!s.players[role]?.runEnded)return false;
 let realm;
 try{
  const db=await openDynastyArchive();
  try{realm=await reqResult(db.transaction(STORE).objectStore(STORE).get(dynastyArchiveKey(s,role)));}
  finally{db.close();}
 }catch{}
 const payload=JSON.stringify({format:'new-age-nights-dynasty-snapshot',version:1,readOnly:true,realm:realm??finalFall(s,role)});
 const u=URL.createObjectURL(new Blob([payload],{type:'application/json'})),a=document.createElement('a');
 a.href=u;a.download='New Age Nights - Fallen Lineage '+(s.players[role].life??0)+'.json';a.click();
 setTimeout(()=>URL.revokeObjectURL(u),1500);return true;
}
