import {spawn} from 'node:child_process';
const url=`http://localhost:${process.env.APP_PORT??5173}`,start=Date.now();
let ready=false;
while(Date.now()-start<600000){try{const response=await fetch(`${url}/api/health`,{signal:AbortSignal.timeout(5000)});const config=await fetch(`${url}/deployment.json`);if(response.ok&&config.ok){ready=true;break;}}catch{}await new Promise(resolve=>setTimeout(resolve,1000));}
if(!ready)throw Error('Demo did not become ready within 10 minutes. Run docker compose logs.');
console.log(`Shielded dUSD is ready: ${url} (${((Date.now()-start)/1000).toFixed(1)}s readiness wait)`);
if(process.argv.includes('--open')){const command=process.platform==='darwin'?'open':process.platform==='win32'?'cmd':'xdg-open';const args=process.platform==='win32'?['/c','start',url]:[url];const child=spawn(command,args,{stdio:'ignore',detached:true});child.on('error',()=>{});child.unref();}
