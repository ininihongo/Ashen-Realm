// Capture exactly one future game frame. The caller omits the in-world HUD
// when it paints that frame; browser chrome and DOM overlays aren't on the canvas.
export function createScreenshotControl({button,download,canvas,canCapture,hostKey=()=>null,notice}){
 let pending=null,inProgress=false,objectUrl=null;
 const revoke=()=>{if(objectUrl){URL.revokeObjectURL(objectUrl);objectUrl=null;}};
 button.addEventListener('click',()=>{
  if(inProgress||!canCapture())return;
  pending={key:hostKey()};inProgress=true;button.disabled=true;
 });
 async function finish(blob,shot){
  try{
   if(!blob||blob.size<1)throw Error('Could not capture the game view.');
   revoke();
   const date=new Date().toISOString().replace(/[:.]/g,'-');
   objectUrl=URL.createObjectURL(blob);
   download.href=objectUrl;download.download='New-Age-Nights-'+date+'.png';download.hidden=false;
   if(shot.key){
    try{
     const r=await fetch('/api/local-screenshot',{method:'POST',credentials:'same-origin',redirect:'error',
      headers:{'Content-Type':'image/png','X-Nan-Realm-Key':shot.key},body:blob,signal:AbortSignal.timeout(8000)});
     if(!r.ok)throw Error('Local save unavailable.');
     const v=await r.json();
     if(v.ok&&typeof v.name==='string'){notice('Saved to Screenshots: '+v.name);return;}
    }catch{}
    notice('Couldn’t save beside the host. Use Download PNG instead.');
   }else notice('Screenshot ready. Select Download PNG to save it.');
  }catch{notice('Couldn’t capture this frame. Try again.');}
  finally{inProgress=false;button.disabled=false;}
 }
 return {
  pending:()=>!!pending&&canCapture(),
  capture(){
   if(!pending)return;
   const shot=pending;pending=null;
   try{canvas.toBlob(blob=>void finish(blob,shot),'image/png');}
   catch{void finish(null,shot);}
  },
  cancel(){
   if(pending){pending=null;inProgress=false;button.disabled=false;}
  }
 };
}
