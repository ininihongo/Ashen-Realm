import {runHost} from './host-launch.mjs';
import {fileURLToPath} from 'node:url';
try{
 process.exitCode=await runHost(fileURLToPath(new URL('../',import.meta.url)),process.argv.slice(2));
}catch(e){console.error('Could not start Multiplayer Host: '+e.message);process.exitCode=1;}
