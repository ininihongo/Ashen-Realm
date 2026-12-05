// Players approve all outgoing feedback themselves; this module only
// prepares a public GitHub issue. It does not access the realm or auth state.
export const FEEDBACK_REPO='https://github.com/ininihongo/New-Age-Nights--Death-of-Retribution';
const ISSUE_URL=FEEDBACK_REPO+'/issues/new';
export const FEEDBACK_FORMS=Object.freeze({
 bug:Object.freeze({title:'Bug report',fields:[
  {name:'type',label:'What type of bug was it?',max:64,required:true},
  {name:'where',label:'Where did you run into the bug?',max:130,required:true},
  {name:'detail',label:'What happened to cause the bug? (if you know)',max:380,required:false,multiline:true}
 ]}),
 recommendation:Object.freeze({title:'Recommendation',fields:[
  {name:'type',label:'What type of recommendation are you giving?',max:64,required:true},
  {name:'detail',label:'What is your recommendation?',max:430,required:true,multiline:true},
  {name:'name',label:'In-game name for recognition? (optional)',max:48,required:false}
 ]})
});
function safeField(value,max){
 return String(value??'').replace(/\r\n?/g,'\n').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g,'').trim().slice(0,max);
}
function literal(value){
 const run=Math.max(2,...Array.from(value.matchAll(/~+/g),m=>m[0].length));
 const fence='~'.repeat(run+1);
 return fence+'\n'+value+'\n'+fence;
}
export function feedbackDraft(kind,values){
 if(!Object.hasOwn(FEEDBACK_FORMS,kind))return null;
 const spec=FEEDBACK_FORMS[kind],clean=Object.fromEntries(spec.fields.map(f=>[f.name,safeField(values?.[f.name],f.max)]));
 if(spec.fields.some(f=>f.required&&!clean[f.name]))return null;
 const title=spec.title+': '+clean.type.replace(/\s+/g,' ');
 const body=spec.fields.filter(f=>clean[f.name]).map(f=>'### '+f.label+'\n'+literal(clean[f.name])).join('\n\n');
 const url=new URL(ISSUE_URL);
 url.search=new URLSearchParams({title,body}).toString();
 const manual=url.href.length>3400;
 return {title,body,href:manual?ISSUE_URL:url.href,manual};
}
export function makeFeedbackPanel(owner,kind){
 const spec=FEEDBACK_FORMS[kind];
 const make=(tag,text='',klass='')=>{
  const node=owner.createElement(tag);if(text)node.textContent=text;if(klass)node.className=klass;return node;
 };
 const panel=make('section','','realm-feedback'),form=make('form'),fields=Object.create(null);
 panel.append(make('p','Nothing is sent as you type. Continue opens a draft in this game’s public GitHub Issues. Sign in to GitHub if prompted, review the draft and choose Create to post it. Your GitHub username and the submitted text will be public.','dim'));
 panel.append(make('p','The game attaches no save, logs, device location, screenshot, or account data. Only the answers you enter are included. Please leave out private information.','dim'));
 for(const field of spec.fields){
  const wrap=make('label',field.label),input=make(field.multiline?'textarea':'input');
  input.name=field.name;input.maxLength=field.max;input.required=field.required;
  if(field.multiline)input.rows=4;else input.type='text';
  wrap.append(input);form.append(wrap);fields[field.name]=input;
 }
 const prepare=make('button','Prepare GitHub draft','prim');
 prepare.type='submit';
 const review=make('section');review.hidden=true;
 const explainer=make('p'),draftText=make('textarea');draftText.readOnly=true;draftText.rows=7;
 draftText.setAttribute('aria-label','Exact title and content for GitHub');
 const link=make('a','Continue to GitHub ↗');
 link.target='_blank';link.rel='noopener noreferrer';link.className='feedback-link';
 const copy=make('button','Copy draft');copy.type='button';
 const status=make('p');status.setAttribute('role','status');
 review.append(explainer,draftText,link,copy,status);
 form.append(prepare);
 form.addEventListener('submit',e=>{
  e.preventDefault();
  const draft=feedbackDraft(kind,Object.fromEntries(Object.entries(fields).map(([name,input])=>[name,input.value])));
  if(!draft){
   const missing=spec.fields.find(f=>f.required&&!fields[f.name].value.trim());
   if(missing){fields[missing.name].setCustomValidity('Please enter an answer.');fields[missing.name].reportValidity();}
   return;
  }
  explainer.textContent=draft.manual?
   'This draft is too long for a prefilled link. Copy the text below, open GitHub, and paste the first line into the title and the rest into the description. Nothing has been posted.':
   'This is exactly what the game will pass to GitHub. Nothing has been posted.';
  draftText.value=draft.title+'\n\n'+draft.body;
  link.href=draft.href;
  review.hidden=false;status.textContent='';link.focus({preventScroll:false});
 });
 form.addEventListener('input',e=>{
  e.target.setCustomValidity?.('');
  review.hidden=true;link.removeAttribute('href');
 });
 copy.onclick=async()=>{
  try{await owner.defaultView.navigator.clipboard.writeText(draftText.value);status.textContent='Draft copied. Nothing posted.';}
  catch{draftText.focus();draftText.select();status.textContent='Copy the selected draft text. Nothing posted.';}
 };
 panel.append(form,review);return panel;
}
