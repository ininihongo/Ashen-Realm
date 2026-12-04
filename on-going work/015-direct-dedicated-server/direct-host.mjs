import {spawn} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {createServer} from 'node:http';
import {existsSync} from 'node:fs';
import {writeFileSync,unlinkSync} from 'node:fs';
import {join} from 'node:path';
import {request} from 'node:https';
import {checkServerIdentity} from 'node:tls';

export const probeKey=randomBytes(24).toString('hex');
export const tunnel={candidate:null,origin:null,state:'local',reason:null};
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
export const gatewayKey=randomBytes(32).toString('hex');
export const securePort=8443;
export function publicAddress(v){
 const s=typeof v==='string'?v.trim().toLowerCase():'';
 if(!/^\d{1,3}(?:\.\d{1,3}){3}$/.test(s))return null;
 const [a,b,c,d]=s.split('.').map(Number);
 if([a,b,c,d].some(n=>n>255)||s!==[a,b,c,d].join('.')||a===0||a===10||a===127||a>=224
  ||a===100&&b>=64&&b<=127||a===169&&b===254||a===172&&b>=16&&b<=31
  ||a===192&&[0,168].includes(b)||a===192&&b===88&&c===99||a===198&&[18,19].includes(b)
  ||a===198&&b===51&&c===100||a===203&&b===0&&c===113)return null;
 return s;
}
export function caddyConfig(address,target,port=securePort){
 if(!publicAddress(address)||!Number.isInteger(target)||target<1||target>65535
   ||!Number.isInteger(port)||port<1||port>65535)throw Error('Invalid HTTPS address or port.');
 return '{\n admin off\n persist_config off\n auto_https disable_redirects\n skip_install_trust\n storage file_system ./certificates\n default_sni '+address+
  '\n servers {\n  protocols h1 h2\n }\n}\nhttps://'+address+':'+port+' {\n tls {\n  issuer acme {\n   dir https://acme-v02.api.letsencrypt.org/directory\n   profile shortlived\n   disable_http_challenge\n   alt_tlsalpn_port '+port+
  '\n  }\n }\n reverse_proxy 127.0.0.1:'+target+' {\n  header_up Host '+address+'\n  header_up X-Nan-Public-Gateway '+gatewayKey+
  '\n  header_up X-Nan-Remote-Ip {remote_host}\n }\n}\n';
}
let active=null,quit=null;
export async function stopInternet(){
 if(!active||!quit)return false;
 quit();await active;
 tunnel.state='local';tunnel.reason=null;tunnel.origin=null;tunnel.candidate=null;
 return true;
}
export function startInternet(route,bin,root,address){
 if(active)return false;
 tunnel.candidate=address;tunnel.origin=null;tunnel.reason=null;tunnel.state='starting';
 active=run(route,bin,root,address).catch(err=>{
  tunnel.state='failed';tunnel.reason='Could not start HTTPS: '+err.message;
  console.error(tunnel.reason);
 }).finally(()=>{active=null;quit=null;});
 return true;
}
async function run(route,bin,root,address){
 if(!existsSync(bin))throw Error('HTTPS helper missing. Extract the entire ZIP.');
 const entrance=makeListener((req,res)=>route(req,res,true));
 await new Promise((ok,fail)=>{entrance.once('error',fail);entrance.listen(0,'127.0.0.1',ok);});
 const path=join(root,'gateway.Caddyfile');
 try{
  writeFileSync(path,caddyConfig(address,entrance.address().port),{mode:0o600});
  const child=spawn(bin,['run','--config',path,'--adapter','caddyfile'],{cwd:root,stdio:['ignore','pipe','pipe'],windowsHide:true});
  await new Promise(resolve=>{
   let stopped=false,timer=null,ready=false,ticks=0,lastError='';
   const dispose=()=>{if(child.exitCode===null&&!child.killed)child.kill();};
   let requested=false;quit=()=>{requested=true;dispose();};
   process.once('exit',dispose);
   const onInterrupt=()=>{dispose();process.exit(130);};
   const onTerminate=()=>{dispose();process.exit(143);};
   process.once('SIGINT',onInterrupt);process.once('SIGTERM',onTerminate);
   function closed(code,err){
    if(stopped)return;
    stopped=true;clearTimeout(timer);process.off('exit',dispose);
    process.off('SIGINT',onInterrupt);process.off('SIGTERM',onTerminate);
    if(requested){console.log('Internet HTTPS stopped. The LAN server is still running.');resolve();return;}
    tunnel.state='failed';tunnel.origin=null;
    tunnel.reason=err?.code==='ENOENT'?'Windows could not start the HTTPS helper. Extract the entire ZIP.':
     /bind|address already in use|Only one usage/i.test(lastError)?'HTTPS port 8443 is already in use. Close the other server.':
     'HTTPS stopped'+(code!==null?' (exit '+code+')':'')+'. See the host console. LAN still works.';
    console.error(tunnel.reason);
    resolve();
   }
   child.once('error',e=>closed(null,e));child.once('close',code=>closed(code));
   for(const stream of [child.stdout,child.stderr]){
    let pending='';
    stream.on('data',data=>{
     pending+=data.toString();const lines=pending.split('\n');pending=lines.pop().slice(-8192);
     for(const line of lines){
      if(!line.trim())continue;
      try{
       const j=JSON.parse(line);
       const msg=String(j.msg??''); if(j.level==='debug')continue;
       if(j.level==='error')lastError=msg+' '+String(j.error??'');
       console.log('[HTTPS] '+(j.level==='error'?lastError:msg));
      }catch{console.log('[HTTPS] '+line.slice(0,560));}
     }
    });
   }
   async function check(){
    try{
     const good=await probeLocalHttps(address,securePort);
     if(stopped)return;
     if(good&&!ready){
      ready=true;tunnel.origin='https://'+address;tunnel.state='ready';tunnel.reason=null;
      console.log('Trusted HTTPS is ready: '+tunnel.origin+' (test from cellular; LAN uses the private address).');
     }
    }catch(e){
     if(stopped)return;
     if(ready){ready=false;tunnel.origin=null;tunnel.state='starting';}
     if(++ticks%16===8){
      tunnel.reason='Waiting for a trusted certificate. Verify TCP 443 on your router goes to this PC on TCP 8443.';
      console.log(tunnel.reason);
     }
    }
    if(!stopped)timer=setTimeout(check,ready?20000:4500);
   }
   void check();
  });
 }finally{
  entrance.closeAllConnections();entrance.close();
  try{unlinkSync(path);}catch{}
 }
}
export function probeLocalHttps(address,port=securePort,ca){
 return new Promise((resolve,reject)=>{
  const req=request({host:'127.0.0.1',port,path:'/api/internet-ready',agent:false,servername:'',
   checkServerIdentity:(_name,cert)=>checkServerIdentity(address,cert),...(ca?{ca}:{}),
   headers:{host:address,'x-nan-self-check':probeKey},timeout:3000},res=>{
    let body='';res.setEncoding('utf8');res.on('data',d=>{body+=d;if(body.length>256)req.destroy(new Error('Unexpected readiness response.'));});
    res.on('error',reject);res.on('end',()=>{if(res.statusCode===200&&body===probeKey)resolve(true);else reject(Error('HTTPS is not serving this realm.'));});
   });
  req.on('error',reject);req.on('timeout',()=>req.destroy(Error('HTTPS not ready.')));req.end();
 });
}
