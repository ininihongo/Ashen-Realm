// Standard browser layout: Xbox and PlayStation labels use the same indices.
export const PAD=Object.freeze({accept:0,back:1,inventory:2,spells:3,zoomOut:4,zoomIn:5,guard:6,attack:7,
 view:8,menu:9,sprint:10,cursor:11,up:12,down:13,left:14,right:15});
export function padVector(a,b,zone=.22){
 const x=Number.isFinite(a)?a:0,y=Number.isFinite(b)?b:0,n=Math.hypot(x,y);
 if(n<=zone)return [0,0];
 const scale=Math.min(1,(n-zone)/(1-zone))/n;
 return [x*scale,y*scale];
}
function standard(p){
 return p?.connected!==false&&p?.mapping==='standard'&&p.axes?.length>=4&&p.buttons?.length>=16;
}
export function createRealmGamepad(source=()=>navigator.getGamepads?.()??[]){
 let index=null,armed=false,buttons=[],lastNav='',repeatAt=0;
 function reset(){armed=false;buttons=[];lastNav='';repeatAt=0;}
 return {reset,poll(now,visible=true){
  if(!visible){reset();return null;}
  let pads;
  try{pads=Array.from(source()??[]);}catch{pads=[];}
  const readable=pads.filter(standard);
  const p=readable.find(p=>p.index===index)??readable.find(p=>p.buttons.some(b=>b.pressed||b.value>.5))??readable[0];
  if(!p){index=null;reset();return null;}
  if(index!==p.index){reset();index=p.index;}
  const next=Array.from(p.buttons,b=>b?.pressed||b?.value>.5);
  const move=padVector(p.axes[0],p.axes[1]),look=padVector(p.axes[2],p.axes[3]);
  if(!armed){
   // Requiring neutral also avoids attacking on the button that woke the API,
   // switching pads, or returning to a tab with a trigger still held.
   if(!next.some(Boolean)&&Math.hypot(...move)===0&&Math.hypot(...look)===0)armed=true;
   return {ready:false};
  }
  const pressed=i=>!!next[i]&&!buttons[i];
  const nav=next[PAD.up]?'up':next[PAD.down]?'down':next[PAD.left]?'left':next[PAD.right]?'right':
   Math.abs(move[1])>.51&&Math.abs(move[1])>=Math.abs(move[0])?(move[1]<0?'up':'down'):
   Math.abs(move[0])>.51?(move[0]<0?'left':'right'):'';
  let navigate='';
  if(nav&&(nav!==lastNav||now>=repeatAt)){
   navigate=nav;repeatAt=now+(nav===lastNav?100:330);
  }
  lastNav=nav;const edges=next.map((_,i)=>pressed(i));buttons=next;
  return {ready:true,id:p.id,move,look,navigate,pushed:i=>!!edges[i],down:i=>!!next[i]};
 }};
}
const choices='button,[href],input:not([type=hidden]),select,textarea,summary,[tabindex="0"]';
const textTypes=new Set(['text','search','password','email','url','tel','textarea']);
const palette=['#c75a57','#588abd','#56a177','#d0a451','#ad7aba','#b58059','#609f9c','#eee0b2','#899095'];
const shown=el=>!el.matches(':disabled')&&!el.closest('[hidden],[inert]')&&el.getClientRects().length>0&&getComputedStyle(el).visibility!=='hidden';
const change=el=>{el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));};
export function createRealmPadMenus(doc=document){
 let typing=null;
 const current=()=>doc.activeElement;
 doc.addEventListener('pointerdown',()=>delete doc.documentElement.dataset.padNav,true);
 function focus(el){doc.documentElement.dataset.padNav='true';el?.focus({preventScroll:true});el?.scrollIntoView({block:'nearest',inline:'nearest'});}
 function dismiss(write=false){
  if(!typing)return false;
  const {input,el,value}=typing;typing=null;el.remove();
  if(input.isConnected){
   if(write){input.value=value;change(input);}
   focus(input);
  }
  return true;
 }
 function typeInto(input){
  const el=doc.createElement('div');el.className='realm-pad-keyboard';el.setAttribute('role','group');el.setAttribute('aria-label','Controller keyboard');
  const preview=doc.createElement('output');preview.className='realm-pad-preview';
  const keys=doc.createElement('div');keys.className='realm-pad-keys';
  const pad=typing={input,el,preview,keys,value:input.value,index:0,shift:false};
  input.insertAdjacentElement('afterend',el);el.append(preview,keys);paint(pad);
 }
 function paint(pad){
  const layout='1234567890qwertyuiopasdfghjkl-zxcvbnm_./ @,!?+:#'.split('');
  if(pad.shift)for(let i=0;i<layout.length;i++)layout[i]=layout[i].toUpperCase();
  layout.push('Shift','Space','Delete','Done','Cancel');
  pad.preview.textContent=(pad.input.type==='password'?'•'.repeat(pad.value.length):pad.value)||'Type with your controller';
  const items=layout.map((key,i)=>{
   const b=doc.createElement('button');b.type='button';b.textContent=key===' '?'␣':key;
   b.addEventListener('click',()=>{pad.index=i;keyUse(pad,key);});return b;
  });
  pad.keys.replaceChildren(...items);focus(items[pad.index]);
 }
 function keyUse(pad,key){
  if(key==='Done')return dismiss(true);
  if(key==='Cancel')return dismiss();
  if(key==='Shift')pad.shift=!pad.shift;
  else if(key==='Delete')pad.value=Array.from(pad.value).slice(0,-1).join('');
  else {
   const limit=pad.input.maxLength>=0?pad.input.maxLength:500;
   if(pad.value.length<limit)pad.value+=key==='Space'?' ':key;
  }
  paint(pad);
 }
 function adjust(el,dir){
  if(el?.tagName==='SELECT'){
   const options=[...el.options].map((v,i)=>[v,i]).filter(([v])=>!v.disabled&&!v.hidden).map(([,i])=>i);
   const n=options.indexOf(el.selectedIndex);
   if(options.length){el.selectedIndex=options[(n+dir+options.length)%options.length];change(el);}
   return true;
  }
  if(el?.type==='number'||el?.type==='range'){
   try{if(dir>0)el.stepUp();else el.stepDown();change(el);}catch{}
   return true;
  }
  if(el?.type==='color'){
   let index=palette.indexOf(el.value.toLowerCase());
   el.value=palette[(index+dir+palette.length)%palette.length];change(el);return true;
  }
  return false;
 }
 return {closeTyping:dismiss,update(p,root){
  if(typing&&!typing.input.isConnected)dismiss();
  if(typing){
   const {navigate}=p,pad=typing,buttons=pad.keys.children,n=buttons.length;
   if(navigate){
    const d={left:-1,right:1,up:-10,down:10}[navigate];pad.index=(pad.index+d+n)%n;focus(buttons[pad.index]);
   }
   if(p.pushed(PAD.back))dismiss();
   else if(p.pushed(PAD.spells))dismiss(true);
   else if(p.pushed(PAD.inventory))keyUse(pad,'Delete');
   else if(p.pushed(PAD.accept))buttons[pad.index]?.click();
   return true;
  }
  if(!root)return false;
  if(!p.navigate&&!p.pushed(PAD.accept))return true;
  const usable=[...root.querySelectorAll(choices)].filter(el=>shown(el)&&!el.matches('.realm-pad-keyboard *'));
  const el=current(),index=usable.indexOf(el),nav=p.navigate;
  if(nav){
   if(index>=0&&(nav==='left'||nav==='right')&&adjust(el,nav==='left'?-1:1))return true;
   const dir=nav==='left'||nav==='up'?-1:1;
   if(usable.length)focus(usable[index<0?(dir>0?0:usable.length-1):(index+dir+usable.length)%usable.length]);
  }
  if(p.pushed(PAD.accept)){
   const target=usable.includes(current())?current():usable[0];if(!target)return true;
   focus(target);
   if(target.tagName==='TEXTAREA'||target.tagName==='INPUT'&&textTypes.has(target.type))typeInto(target);
   else if(!adjust(target,1))target.click();
  }
  return true;
 }};
}
