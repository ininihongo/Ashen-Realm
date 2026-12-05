import {HUMAN_APPEARANCE_OPTIONS,DEFAULT_HUMAN_APPEARANCE,validateHumanAppearance} from './appearance.mjs';

const fields=[['hair','Hairstyle'],['head','Head shape'],['body','Build'],['height','Height'],['gender','Gender'],['skin','Skin tone']];
const defaults=()=>({...DEFAULT_HUMAN_APPEARANCE});
const contexts={
 solo:'Choose the wayfarer who will begin your solo realm.',
 host:'Choose the wayfarer who will host this campaign.',
 guest:'Choose the wayfarer who will enter this campaign.',
};
const node=(doc,tag,props={},text)=>{
 const element=doc.createElement(tag);
 Object.assign(element,props);
 if(text!==undefined)element.textContent=text;
 return element;
};

export function createCharacterCreator({drawPreview,document:doc=document}={}){
 let modal,form,title,context,canvas,swatch,summary,note;
 let fieldsByName;
 let pending=null,returnTo=null,angle=.32,lastFrame='';
 function draft(){
  const data=Object.fromEntries(fields.map(([field])=>[field,field==='height'?Number(fieldsByName[field].value):fieldsByName[field].value]));
  return validateHumanAppearance(data);
 }
 function refresh(){
  const appearance=draft();
  if(!appearance)return;
  const key=JSON.stringify([appearance,angle]);
  if(key!==lastFrame){
   lastFrame=key;
   try{canvas.hidden=!(typeof drawPreview==='function'&&drawPreview(canvas,appearance,angle)!==false);}
   catch{canvas.hidden=true;}
   note.hidden=!canvas.hidden;
  }
  const selected=field=>HUMAN_APPEARANCE_OPTIONS[field].find(o=>o.id===appearance[field]);
  swatch.style.backgroundColor=selected('skin')?.color??'transparent';
  summary.textContent=[selected('height')?.label,selected('body')?.label,selected('hair')?.label].filter(Boolean).join(' · ');
 }
 function write(value){
  for(const [field] of fields)fieldsByName[field].value=String(value[field]);
  refresh();
 }
 function finish(value){
  if(!pending)return;
  const resolve=pending,trigger=returnTo;
  pending=returnTo=null;
  if(modal.open)modal.close();
  if(!value&&trigger?.isConnected)trigger.focus({preventScroll:true});
  resolve(value);
 }
 function create(){
  const el=(tag,props,text)=>node(doc,tag,props,text);
  modal=el('dialog',{id:'characterCreator',className:'character-create'});
  modal.setAttribute('aria-labelledby','characterCreatorTitle');
  modal.setAttribute('aria-describedby','characterCreatorContext characterCreatorPermanent');
  form=el('form',{className:'character-create-form'});
  const heading=el('div',{className:'character-create-header'});
  title=el('h2',{id:'characterCreatorTitle'},'Create your hero');
  context=el('p',{id:'characterCreatorContext'});
  heading.append(el('span',{className:'rpg-kicker'},'New Age Nights · Character creation'),title,context);
  const studio=el('figure',{className:'character-create-studio','ariaLabel':'Appearance preview'});
  const backdrop=el('div',{className:'character-create-preview'});
  canvas=el('canvas',{width:360,height:400,className:'character-create-model'});
  canvas.setAttribute('aria-hidden','true');
  note=el('span',{className:'character-create-unavailable',hidden:true},'Model preview unavailable');
  backdrop.append(canvas,note);
  summary=el('figcaption',{className:'character-create-summary'});
  const turn=el('div',{className:'character-create-turn'});
  for(const [sign,label,glyph] of [[-1,'Rotate preview left','↶'],[1,'Rotate preview right','↷']]){
   const button=el('button',{type:'button',className:'character-create-turn-button'},glyph);
   button.setAttribute('aria-label',label);
   button.onclick=()=>{angle=(angle+sign*Math.PI/4+Math.PI*2)%(Math.PI*2);refresh();};
   turn.append(button);
  }
  studio.append(backdrop,summary,turn);
  const options=el('fieldset',{className:'character-create-fields'});
  options.append(el('legend',{},'Appearance'));
  fieldsByName={};
  for(const [id,label] of fields){
   const row=el('label',{className:'character-create-choice'}),select=el('select',{name:id,id:'heroLook-'+id});
   const line=el('span',{className:'character-create-label'},label);
   if(id==='skin'){
    swatch=el('span',{className:'character-create-swatch'});swatch.setAttribute('aria-hidden','true');line.append(swatch);
   }
   for(const option of HUMAN_APPEARANCE_OPTIONS[id])select.append(el('option',{value:String(option.id)},option.label));
   fieldsByName[id]=select;row.append(line,select);options.append(row);
   select.addEventListener('input',refresh);select.addEventListener('change',refresh);
  }
  const main=el('div',{className:'character-create-main'}),extras=el('div',{className:'character-create-extras'});
  const shuffle=el('button',{type:'button',id:'characterCreatorShuffle'},'Randomize');
  const reset=el('button',{type:'button',id:'characterCreatorReset'},'Reset');
  shuffle.onclick=()=>{
   const current=draft(),pick=options=>options[Math.floor(Math.random()*options.length)].id;
   const randomized=Object.fromEntries(fields.map(([id])=>[id,pick(HUMAN_APPEARANCE_OPTIONS[id])]));
   // Never make a randomize press look unresponsive.
   if(fields.every(([id])=>current?.[id]===randomized[id])){
    const hair=HUMAN_APPEARANCE_OPTIONS.hair.filter(o=>o.id!==current.hair);
    randomized.hair=pick(hair);
   }
   write(randomized);
  };
  reset.onclick=()=>{angle=.32;write(defaults());};extras.append(shuffle,reset);options.append(extras);
  main.append(studio,options);
  const footer=el('div',{className:'character-create-footer'});
  const permanent=el('p',{id:'characterCreatorPermanent'},'Your choices are permanent for this hero once you enter the realm.');
  const actions=el('div',{className:'character-create-actions'});
  const back=el('button',{type:'button',id:'characterCreatorBack'},'Back');
  const enter=el('button',{type:'submit',className:'prim',id:'characterCreatorEnter'},'Enter realm');
  back.onclick=()=>finish(null);actions.append(back,enter);footer.append(permanent,actions);
  form.append(heading,main,footer);modal.append(form);doc.body.append(modal);
  form.addEventListener('submit',event=>{
   event.preventDefault();
   const appearance=draft();if(appearance)finish(appearance);
  });
  modal.addEventListener('cancel',event=>{event.preventDefault();finish(null);});
  modal.addEventListener('close',()=>{if(!modal.open)finish(null);});
 }
 return {
  get open(){return !!pending;},
  choose({kind='solo',trigger=doc.activeElement}={}){
   if(pending)return Promise.resolve(null);
   if(!modal)create();
   context.textContent=contexts[kind]??contexts.solo;
   angle=.32;lastFrame='';write(defaults());
   returnTo=trigger;
   return new Promise(resolve=>{
    pending=resolve;modal.showModal();
    fieldsByName.hair.focus({preventScroll:true});
   });
  }
 };
}
