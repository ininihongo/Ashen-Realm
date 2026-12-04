'use strict';
(() => {
 const match=/^\/New-Age-Nights--Death-of-Retribution\/(\d{1,3}(?:\.\d{1,3}){3}):(\d{1,5}):\/?$/.exec(location.pathname);
 if(!match)return;
 const [,ip,port]=match;
 const [a,b,c,d]=ip.split('.').map(Number);
 if([a,b,c,d].some(v=>v>255)||ip!==[a,b,c,d].join('.'))return;
 const lan=a===10||a===172&&b>=16&&b<=31||a===192&&b===168||a===169&&b===254||a===100&&b>=64&&b<=127;
 const publicIp=!lan&&a!==0&&a!==127&&a<224&&!(a===192&&b===0)&&!(a===198&&[18,19].includes(b))&&!(a===198&&b===51&&c===100)&&!(a===203&&b===0&&c===113);
 if(!((port==='443'&&publicIp)||(lan&&port==='4182')))return;
 const code=location.hash.slice(1);
 if(code&&!/^[pw][A-Za-z0-9_-]{16}$/.test(code))return;
 const dest=(lan?'http://':'https://')+ip+(lan?':'+port:'')+'/'+(code?'#join='+code:'');
 document.getElementById('title').textContent='Join a New Age Nights realm';
 document.getElementById('note').textContent='You are leaving GitHub Pages to open '+ip+':'+port+
  (code?'. Only continue if you trust the person who sent you this invite.':'. Ask the host for an invite code if you do not have one.');
 const link=document.getElementById('join');
 link.href=dest;link.textContent='Open host at '+ip;link.hidden=false;
})();
