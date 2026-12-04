import {createHash,createPublicKey,generateKeyPairSync,sign,verify} from 'node:crypto';
import {gzipSync,gunzipSync} from 'node:zlib';
import {existsSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
const sha=v=>createHash('sha256').update(v).digest('hex');
export const unwrapLocalState=s=>JSON.parse(s.startsWith('gz:')?gunzipSync(Buffer.from(s.slice(3),'base64'),{maxOutputLength:24_000_000}).toString():s);
export function transferKey(dir){
 const path=join(dir,'transfer.pem');
 if(!existsSync(path)){
  const key=generateKeyPairSync('ed25519').privateKey.export({format:'pem',type:'pkcs8'});
  try{writeFileSync(path,key,{flag:'wx',mode:0o600});}catch(e){if(e.code!=='EEXIST')throw e;}
 }
 return readFileSync(path,'utf8');
}
export const fingerprint=k=>sha(createPublicKey(k).export({type:'spki',format:'der'}));
export function makeTransfer(world,kind,key){
 if(!['player','world'].includes(kind)||!world?.players?.[2])throw Error('Choose a valid owned profile and transfer type.');
 const {director={},...main}=world, {reports,...campaign}=director, hero=world.players[2];
 const data=kind==='world'?{...main,players:{2:hero},director:campaign}:{players:{2:{...Object.fromEntries(Object.entries(hero).filter(([k])=>['id','role','x','y','hp','mana','stamina','food','water','pack','quality','weapon','armor','stats','points','xp','title','gearItems','gearParts','gearRunes','gearSkills','gearEquipped','learnedSpells','readySpell'].includes(k))),vision:{}}}};
 const encoded=gzipSync(JSON.stringify({schema:1,kind,data})).toString('base64');
 if(encoded.length>2_000_000)throw Error('The charted world exceeds the transfer limit.');
 const pub=createPublicKey(key).export({type:'spki',format:'der'});
 return {format:'ashen-transfer-v1',sender:sha(pub),publicKey:pub.toString('base64'),encoded,
  signature:sign(null,Buffer.from('ashen-transfer-v1:'+encoded),key).toString('base64')};
}
export function checkTransfer(raw,expected){
 if(!/^[0-9a-f]{64}$/.test(expected??'')||raw.length>2_100_000)throw Error('A file and the sender’s exact 64-character fingerprint are required.');
 const pack=JSON.parse(raw);
 if(pack?.format!=='ashen-transfer-v1'||typeof pack.publicKey!=='string'||pack.publicKey.length>200||
    typeof pack.signature!=='string'||pack.signature.length>100||typeof pack.encoded!=='string'||pack.encoded.length>2_000_000)throw Error('Invalid transfer envelope.');
 const sender=Buffer.from(pack.publicKey,'base64');
 if(sha(sender)!==expected||pack.sender!==expected)throw Error('Transfer fingerprint differs from the one you approved.');
 const key=createPublicKey({key:sender,type:'spki',format:'der'});
 if(key.asymmetricKeyType!=='ed25519'||!verify(null,Buffer.from('ashen-transfer-v1:'+pack.encoded),key,Buffer.from(pack.signature,'base64')))throw Error('Transfer signature is invalid.');
 const snapshot=JSON.parse(gunzipSync(Buffer.from(pack.encoded,'base64'),{maxOutputLength:24_000_000}).toString());
 const w=snapshot.data,p=w?.players?.[2];
 if(snapshot.schema!==1||!['player','world'].includes(snapshot.kind)||!p||p.role!==2||
    Object.keys(w.players).length!==1||!p.pack||!p.stats||!p.vision||!Number.isFinite(p.x)||!Number.isFinite(p.y)||
    snapshot.kind==='world'&&(!Number.isInteger(w.seed)||!Number.isFinite(w.time)||!w.director?.towns||
      !['buildings','people','claims','nodes','roads','known'].every(k=>w[k]&&typeof w[k]==='object'&&!Array.isArray(w[k]))))
  throw Error('Transfer snapshot is incomplete.');
 return {...snapshot,digest:sha(pack.publicKey+pack.encoded)};
}
