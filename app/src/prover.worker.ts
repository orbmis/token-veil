import {acvm,abi} from '@noir-lang/noir_js';
import {createDemoClient} from '@shielded/sdk';
self.onmessage=async(event)=>{
 const {deployment,origin,persona,kind,value,recipient}=event.data;
 try{
  if(!self.crossOriginIsolated)throw Error('Browser isolation is missing. Serve this app with COOP and COEP headers.');
  await Promise.all([(acvm as any).default('/acvm_js_bg.wasm'),(abi as any).default('/noirc_abi_wasm_bg.wasm')]);
  const client=await createDemoClient(deployment,`${origin}/rpc`,`${origin}/api`);
  const circuit=await fetch('/transact.json').then(r=>{if(!r.ok)throw Error('The proving circuit could not be loaded.');return r.json();});
  const receipt=await client.transact(client.person(persona),kind,BigInt(value),recipient,circuit,stage=>self.postMessage({stage,time:performance.now()}));
  self.postMessage({done:true,receipt,isolated:self.crossOriginIsolated});
 }catch(error){self.postMessage({error:(error as Error).message});}
};
