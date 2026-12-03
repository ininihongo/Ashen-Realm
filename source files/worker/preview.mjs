import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {execFileSync} from 'node:child_process';
execFileSync(process.execPath,['worker/build.mjs']);
const {default:handler}=await import('../dist/server/index.js');
const db=new DatabaseSync(':memory:');
db.exec(readFileSync('drizzle/0000_live.sql','utf8'));
const DB={prepare(sql){return{bind(...values){return{first:async()=>db.prepare(sql).get(...values)??null,run:async()=>({meta:db.prepare(sql).run(...values)})}}}}};
const port=Number(process.env.PORT||4173);
if(process.env.EMBER_SELFTEST!=='1')createServer(async(req,res)=>{
 let chunks=[]; for await(const c of req)chunks.push(c);
 const body=chunks.length?Buffer.concat(chunks):undefined;
 const r=await handler.fetch(new Request('http://'+req.headers.host+req.url,{method:req.method,headers:req.headers,body}),{DB});res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()));
}).listen(port,process.env.HOST||'0.0.0.0',()=>console.log('Ember dev on '+port));
export {handler,DB};
