import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=resolve(process.argv[2]??'public/realms');
const {cleanRealmSpeech,SPEECH_LIMIT}=await import(pathToFileURL(resolve(root,'speech.mjs')));
const source=readFileSync(resolve(root,'ui.mjs'),'utf8');
const handler=source.match(/\$\('body'\)\.addEventListener\('submit',(async e=>\{\s*if\(e\.target\.id!==\x27talkForm\x27\)return;[\s\S]*?)\n\}\);/)?.[1];
assert(handler,'Talk submit handler is installed');
function setup(mode,settings={}){
 const input={value:settings.value??'  Hello from camp  ',focusCalls:0,focus(){this.focusCalls++;}};
 const button={disabled:false},status={textContent:''},form={id:'talkForm',isConnected:true,elements:{message:input},querySelector:()=>button};
 const sent=[];
 let scope={which:'talk'};
 let resolvePending,rejectPending;
 const immediate={ok:true};
 const net={send(data){sent.push(data.text);return settings.pending?new Promise((res,rej)=>{resolvePending=res;rejectPending=rej;}):
   Promise.resolve({result:settings.reject??immediate});}};
 const compile=new Function('$','mode','cleanRealmSpeech','SPEECH_LIMIT','getScope','getPlayer','net','soloSpeech','overheadSpeech','soloSpeechRoom',
   'return ('+handler.replaceAll('dialogContext','getScope()').replace('me().id','getPlayer().id')+'\n});');
 const run=compile(()=>status,mode,cleanRealmSpeech,SPEECH_LIMIT,()=>scope,()=>({id:'p2'}),net,
   {say(_room,_id,text){sent.push(text);return settings.reject??immediate;},view(){return [];}},{receive(){}},0);
 return {form,input,button,status,sent,changeScope:()=>{scope={which:'inventory'};},
   accept:()=>resolvePending({result:immediate}),fail:()=>rejectPending(Error('offline')),
   submit:()=>run({target:form,preventDefault(){}})};
}
for(const mode of ['solo','live']){
 const q=setup(mode);await q.submit();assert.deepEqual(q.sent,['Hello from camp']);assert.equal(q.input.value,'');assert.equal(q.input.focusCalls,1);
 assert.equal(q.status.textContent,'Sent.');assert(!q.button.disabled);
 q.input.value='Another line';await q.submit();assert.deepEqual(q.sent,['Hello from camp','Another line']);assert.equal(q.input.value,'');
 const bad=setup(mode,{reject:{ok:false,message:'Please wait.'}});await bad.submit();
 assert.equal(bad.input.value,'  Hello from camp  ');assert.equal(bad.status.textContent,'Please wait.');
}
const pending=setup('live',{pending:true});const flow=pending.submit();assert(pending.button.disabled);
await pending.submit();assert.equal(pending.sent.length,1);
pending.input.value='Draft written while sending';pending.accept();await flow;assert.equal(pending.input.value,'Draft written while sending');
const failure=setup('live',{pending:true});const fail=failure.submit();failure.fail();await fail;
assert.equal(failure.input.value,'  Hello from camp  ');assert.match(failure.status.textContent,/Could not send/);
const changed=setup('live',{pending:true});const cancel=changed.submit();changed.changeScope();
changed.accept();await cancel;assert.equal(changed.input.value,'  Hello from camp  ');assert(!changed.input.focusCalls);
const bad=setup('solo',{value:'  '});await bad.submit();assert.equal(bad.sent.length,0);assert.match(bad.status.textContent,/Enter a message/);
console.log('PASS: Talk resets after successful solo and hosted sends, preserves failures and newer drafts, and supports repeated messages.');
