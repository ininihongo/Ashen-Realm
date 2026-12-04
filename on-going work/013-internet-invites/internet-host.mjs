import {spawn} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {createServer} from 'node:http';
import {existsSync} from 'node:fs';

export const probeKey=randomBytes(24).toString('hex');
export const tunnelName=/^[a-z0-9]+(?:-[a-z0-9]+)*\.trycloudflare\.com$/;
export const tunnel={candidate:null,origin:null,state:'starting'};
const buckets=new Map();
export function admit(ip,path,action){
 const now=Date.now(),t=Math.floor(now/1000),minute=Math.floor(now/60000);
 const who=typeof ip==='string'&&/^[\da-f:.]{3,45}$/i.test(ip)?ip:'unidentified';
 if(buckets.size>=512)for(const [k,v] of buckets)if(v.min<minute-1)buckets.delete(k);
 if(!buckets.has(who)&&buckets.size>=512)return false;
 const b=buckets.get(who)??{tick:t,requests:0,min:minute,joins:0};
 buckets.set(who,b);
 if(b.tick!==t){b.tick=t;b.requests=0;}
 if(b.min!==minute){b.min=minute;b.joins=0;}
 if(!action&&++b.requests>120)return false;
 if(path==='/api/realms'&&action==='partyJoin'&&++b.joins>16)return false;
 return true;
}
export function makeListener(route){
 const server=createServer({requestTimeout:10000,headersTimeout:8000,keepAliveTimeout:4000,maxHeaderSize:8192},route);
 server.maxConnections=128;
 return server;
}
export async function startInternet(route,bin){
 if(!existsSync(bin)){
  tunnel.state='failed';console.error('Internet hosting could not start: the tunnel helper is missing. Extract the complete ZIP.');
  return;
 }
 const entrance=makeListener((req,res)=>route(req,res,true));
 entrance.on('error',err=>{tunnel.state='failed';console.error('Internet entrance: '+err.message);});
 await new Promise((resolve,reject)=>{entrance.once('error',reject);entrance.listen(0,'127.0.0.1',resolve);});
 const target='http://127.0.0.1:'+entrance.address().port;
 const child=spawn(bin,['tunnel','--no-autoupdate','--protocol','http2','--url',target],{stdio:['ignore','pipe','pipe']});
 let pending='',online=false,closed=false,reported=false,gateRunning=false;
 const stop=state=>{
  closed=true;
  tunnel.state=state;tunnel.origin=null;tunnel.candidate=null;
  entrance.closeAllConnections();entrance.close();
 };
 const timer=setTimeout(()=>{
  if(online||closed)return;
  reported=true;stop('failed');child.kill();
  console.error('The public link could not be verified. Local play still works. Check Internet access or firewall restrictions and restart Internet Host.');
 },45000);
 timer.unref();
 child.on('error',e=>{reported=true;stop('failed');console.error('Internet helper could not start: '+e.message);});
 child.once('exit',()=>{
  clearTimeout(timer);stop('failed');
  if(!reported)console.error('The internet link has closed. Restart Internet Host to get a fresh link.');
 });
 process.on('exit',()=>{if(!closed)child.kill();});
 async function verify(){
  if(gateRunning)return;gateRunning=true;
  while(!closed&&!online&&tunnel.candidate){
   try{
    const r=await fetch('https://'+tunnel.candidate+'/api/internet-ready',{headers:{'x-nan-self-check':probeKey},signal:AbortSignal.timeout(4000),redirect:'error'});
    if(!closed&&r.ok&&(await r.text())===probeKey){
     online=true;clearTimeout(timer);tunnel.state='ready';tunnel.origin='https://'+tunnel.candidate;
     console.log('Internet address verified: '+tunnel.origin+'\nCopy a fresh invite from the game. Keep this window open.');
     break;
    }
   }catch{}
   await new Promise(resolve=>setTimeout(resolve,750));
  }
 }
 function scan(buf){
  pending=(pending+buf.toString()).slice(-4096);
  const m=/https:\/\/([a-z0-9-]+\.trycloudflare\.com)(?=[\s|])/i.exec(pending);
  if(!tunnel.candidate&&m&&tunnelName.test(m[1])){tunnel.candidate=m[1];void verify();}
 }
 for(const stream of [child.stdout,child.stderr])stream.on('data',scan);
}
