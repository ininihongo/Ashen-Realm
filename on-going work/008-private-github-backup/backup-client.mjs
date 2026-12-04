import {parseSave} from './realm-save.mjs';
const key='nan-browser-preview:ember-realms-v1';
const feature='nan-backup-v1';
export function installBackupClient(portalUrl){
 if(!portalUrl)return;
 const portal=new URL(portalUrl);
 if(portal.protocol!=='https:'||portal.pathname!=='/'||portal.search||portal.hash||portal.username||portal.password)
  throw Error('Invalid private backup portal URL.');
 const lobby=document.getElementById('lobby'),resume=document.getElementById('resume'),status=document.getElementById('browserStatus');
 let popup=null,channel=null,pending=null;
 const setStatus=text=>{status.textContent=text;};
 const controls=document.createElement('div');controls.className='join';
 const connect=document.createElement('button');connect.type='button';connect.textContent='Connect GitHub';controls.append(connect);
 const restore=document.createElement('button');restore.type='button';restore.textContent='Review GitHub Restore';restore.hidden=true;controls.append(restore);
 status.before(controls);
 function open(){
  // The portal remains on its own origin. Authorization opens a separate tab.
  if(popup&&!popup.closed){popup.focus();return;}
  const nonce=crypto.getRandomValues(new Uint8Array(32));
  channel=btoa(String.fromCharCode(...nonce)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
  const url=new URL('/',portal);url.searchParams.set('channel',channel);
  popup=window.open(url.href,'_blank');
  if(!popup)setStatus('Allow a new tab to connect GitHub.');
 }
 connect.onclick=open;
 restore.onclick=()=>{
  if(!pending)return;
  if(lobby.hidden){setStatus('Return to the title screen before restoring.');return;}
  if(!confirm('Replace the solo save in this browser with the backup from '+pending.repo+'? Export your current realm first if you want to keep it.'))return;
  try{
   localStorage.setItem(key,JSON.stringify(pending.save.realm));
   pending=null;restore.hidden=true;resume.hidden=false;setStatus('GitHub backup restored. Choose Continue a Previous Realm.');
  }catch{setStatus('Could not restore the backup. Your local save was not replaced.');}
 };
 window.addEventListener('message',e=>{
  const v=e.data;
  if(e.origin!==portal.origin||e.source!==popup||v?.feature!==feature||v.channel!==channel)return;
  if(v.type==='request-save'){
   let save=null;
   try{
    if(lobby.hidden){
     const detail={saved:false};
     window.dispatchEvent(new CustomEvent('nan-backup-checkpoint',{detail}));
     if(!detail.saved)throw Error('Unable to checkpoint current realm');
    }
    const raw=localStorage.getItem(key);
    if(raw)save=parseSave('{"format":"new-age-nights-solo","version":1,"realm":'+raw+'}');
   }catch{/* no upload */}
   popup.postMessage({feature,channel,type:'save',save},portal.origin);
   return;
  }
  if(v.type!=='restore'||typeof v.repo!=='string'||v.repo.length>145)return;
  let save=null;try{save=parseSave(JSON.stringify(v.save));}catch{/* leave local save alone */}
  if(!save)return;
  pending={save,repo:v.repo};restore.hidden=false;setStatus('Backup received from '+v.repo+'. Choose Review GitHub Restore to confirm.');
 });
 document.addEventListener('click',event=>{
  if(event.target.closest?.('[data-github-solo-backup]'))open();
 });
}
