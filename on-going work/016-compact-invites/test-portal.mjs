import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const source=readFileSync(process.argv[2]??'join.js','utf8');
function test(to,expected){
 const nodes={title:{},note:{},join:{hidden:true}};
 const u=new URL(to,'https://ininihongo.github.io');
 runInNewContext(source,{location:u,document:{getElementById:k=>nodes[k]}});
 assert.equal(nodes.join.href,expected,to);
 if(expected)assert.equal(nodes.join.hidden,false);
}
const b='/New-Age-Nights--Death-of-Retribution/';
test(b+'8.8.4.4:443:#p1234567890abcDEF','https://8.8.4.4/#join=p1234567890abcDEF');
test(b+'8.8.4.4:443:','https://8.8.4.4/');
test(b+'192.168.2.12:4182:#w1234567890abcDEF','http://192.168.2.12:4182/#join=w1234567890abcDEF');
for(const to of ['8.8.4.4:8443:','127.0.0.1:443:','0.0.0.0:443:','010.8.4.4:443:','192.168.2.12:443:','8.8.4.4:443:weakpass','8.8.4.4:443:#weakpass','google.com:443:','8.8.4.4:443:/elsewhere','8.8.4.4:443:evil:'])
 test(b+to,undefined);
console.log('PASS: Portal keeps credentials in the hash, routes LAN and public links correctly, and rejects unsupported destinations or plaintext passwords.');
