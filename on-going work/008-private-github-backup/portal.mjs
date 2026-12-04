export const page=`<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>New Age Nights · Private backups</title><link rel="stylesheet" href="/portal.css">
<main><h1>Private realm backup</h1>
<p>This is optional. Your realm stays in your browser until you choose to back it up.</p>
<ol><li><a id="install" target="_blank" rel="noopener noreferrer">Install the GitHub App</a> on <strong>only one private repository</strong> that already has a README.</li>
<li><a href="/oauth/start" target="_blank" rel="noopener noreferrer">Authorize on GitHub</a>, then come back to this window and press <strong>Continue</strong>.</li></ol>
<button id="continue">Continue</button>
<section id="repos" hidden><h2>Choose your repository</h2><select id="repository" aria-label="Private repository"></select> <button id="select">Use this repository</button></section>
<section id="controls" hidden><h2 id="selected"></h2><p id="status"></p><button id="backup">Back up current realm</button> <button id="restore">Send backup back to game</button> <button id="disconnect">Disconnect</button></section>
<p id="message" role="status"></p>
</main><script src="/portal.js" defer></script></html>`;
export const style=`html{color-scheme:dark;font:1rem system-ui;background:#17212a;color:#fbf3dc}main{margin:2rem auto;padding:0 1rem;max-width:44rem}a{color:#f4cd81}li{margin-bottom:.6rem}button,select{font:inherit;padding:.6rem .75rem;border:1px solid #9b8d6a;background:#253644;color:#fff4dc;border-radius:.35rem;margin:.2rem}button:disabled{opacity:.6}#message{min-height:2rem;color:#f1d991}`;
export const script=String.raw`
const $=id=>document.getElementById(id);
const channel=new URL(location.href).searchParams.get('channel');
let gameOrigin,revision=null,busy=false,pending=false,repo=null;
function message(text){$('message').textContent=text;}
const action=async(path,data)=>{
 const r=await fetch('/api/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data??{}),cache:'no-store',signal:AbortSignal.timeout(35000)});
 const v=await r.json();if(!r.ok)throw Error(v.error??'Could not complete this request.');return v;
};
async function only(fn){
 if(busy||pending)return;busy=true;
 try{await fn();}catch(e){message(e.message);}finally{busy=false;}
}
function send(type,extra={}){
 if(!opener||opener.closed||!gameOrigin||!/^[A-Za-z0-9_-]{43}$/.test(channel??''))
  throw Error('Open this window from New Age Nights first.');
 opener.postMessage({feature:'nan-backup-v1',channel,type,...extra},gameOrigin);
}
async function status(){
 const v=await action('status');revision=v.sha;
 $('selected').textContent=repo;
 $('status').textContent=revision?'A saved backup is available. Git keeps older commits.':'There is no backup in this repository yet.';
 $('restore').disabled=!revision;
 $('repos').hidden=true;$('controls').hidden=false;
}
$('continue').onclick=()=>only(async()=>{
 message('Checking GitHub…');
 const s=await action('session');repo=s.repository;
 if(repo){await status();message('Ready.');return;}
 $('controls').hidden=true;
 const data=await action('repositories');
 $('repository').replaceChildren(...data.repositories.map(r=>new Option(r.repo,String(r.id))));
 $('repos').hidden=!data.repositories.length;
 message(data.repositories.length?'Select one repository.':'No eligible repository. Install the app on only one private repository and try again.');
});
$('select').onclick=()=>only(async()=>{
 repo=(await action('select',{id:Number($('repository').value)})).repository;
 await status();message('Connected for this session.');
});
$('backup').onclick=()=>only(async()=>{
 if(revision&&!confirm('Replace the current backup in '+repo+'? The previous version remains in Git history.'))return;
 send('request-save');pending=true;
 message('Waiting for the current save from the game…');
 setTimeout(()=>{if(pending){pending=false;message('The game did not send a save. Check that the game tab is still open.');}},12000);
});
$('restore').onclick=()=>only(async()=>{
 const value=await action('restore');send('restore',{save:value.save,repo});
 message('Backup sent to the game. Switch back to review and confirm the restore.');
});
$('disconnect').onclick=()=>only(async()=>{
 await action('disconnect');repo=null;revision=null;$('repos').hidden=true;$('controls').hidden=true;message('Disconnected. This did not delete your backup.');
});
window.addEventListener('message',event=>{
 const v=event.data;
 if(event.origin!==gameOrigin||event.source!==opener||!pending||v?.feature!=='nan-backup-v1'||v.channel!==channel||v.type!=='save')return;
 pending=false;
 void only(async()=>{
  if(!v.save)throw Error('No solo save was available in the game tab.');
  const res=await action('backup',{save:v.save,expected:revision});await status();
  message('Backed up to '+repo+(res.commit?' (commit '+res.commit.slice(0,7)+').':'.'));
 });
});
fetch('/api/config').then(r=>r.json()).then(c=>{
 if(!c.gameOrigin||!c.appInstall)throw Error();
 gameOrigin=c.gameOrigin;$('install').href=c.appInstall;
 if(new URL(location.href).searchParams.get('authorization')==='done')
  message('GitHub authorized. Return to the backup window and click Continue.');
 else if(new URL(location.href).searchParams.get('authorization')==='failed')
  message('GitHub did not authorize this request. Return to the backup window and try again.');
}).catch(()=>message('This backup service is not configured.'));
`;
