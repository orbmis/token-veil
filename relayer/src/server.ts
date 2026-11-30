import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {createPublicClient,createWalletClient,http,isAddress,isHex} from 'viem';
import {mnemonicToAccount} from 'viem/accounts';
import {foundry} from 'viem/chains';
const deployment=JSON.parse(readFileSync(process.env.DEPLOYMENT_FILE??'deployments/31337.json','utf8'));
const transport=http(process.env.RPC_URL??'http://127.0.0.1:8545');
const client=createPublicClient({chain:foundry,transport}),account=mnemonicToAccount('test test test test test test test test test test test junk',{addressIndex:5});
const wallet=createWalletClient({chain:foundry,transport,account});
let snapshot=deployment.snapshot,busy=false;
const FIELD=21888242871839275222246405745257275088548364400416034343698204186575808495617n;
function validate(body:any){
 if(!isHex(body.proof)||body.proof.length!==2+16224*2)throw Error('Invalid proof size.');
 if(!Array.isArray(body.publicInputs)||body.publicInputs.length!==8)throw Error('Eight public inputs are required.');
 const publicInputs=body.publicInputs.map((x:any)=>{if(typeof x!=='string'||!(/^(0x[0-9a-fA-F]+|[0-9]+)$/).test(x))throw Error('Invalid public input.');const n=BigInt(x);if(n<0n||n>=FIELD)throw Error('Invalid field.');return n;});
 const ext=body.ext;if(!ext||!isAddress(ext.recipient)||!isAddress(ext.relayer)||ext.relayer.toLowerCase()!==account.address.toLowerCase())throw Error('Invalid relayer or recipient.');
 if(typeof ext.extAmount!=='string'||!(/^-?\d+$/).test(ext.extAmount))throw Error('Invalid external amount.');
 ext.extAmount=BigInt(ext.extAmount);ext.fee=BigInt(ext.fee);if(ext.extAmount>0n||ext.extAmount<-(2n**64n-1n)||ext.fee!==0n)throw Error('Relayer supports zero-fee transfers and withdrawals only.');
 for(const field of ['encOut0','encOut1','encAuditor0','encAuditor1'])if(!isHex(ext[field])||ext[field].length>4098)throw Error('Invalid ciphertext.');
 return [{data:body.proof,publicInputs},ext];
}
createServer(async(req,res)=>{
 res.setHeader('Content-Type','application/json');res.setHeader('Cache-Control','no-store');
 const send=(status:number,data:any)=>{res.writeHead(status);res.end(JSON.stringify(data,(_,v)=>typeof v==='bigint'?String(v):v));};
 if(req.method==='GET'&&req.url==='/health'){try{await client.getBlockNumber();send(200,{ok:true});}catch{send(503,{ok:false});}return;}
 if(req.method!=='POST'||!['/relay','/admin/reset'].includes(req.url??'')){send(404,{error:'Not found.'});return;}
 if(req.url==='/admin/reset'&&process.env.DEMO_MODE!=='true'){send(404,{error:'Not found.'});return;}
 if(busy){send(409,{error:'Another transaction is settling. Try again shortly.'});return;}
 busy=true;
 try{
  if(req.url==='/admin/reset'){
   const reverted=await client.request({method:'evm_revert' as any,params:[snapshot] as any});if(!reverted)throw Error('Snapshot unavailable. Restart the demo.');snapshot=await client.request({method:'evm_snapshot' as any,params:[] as any});send(200,{ok:true});return;
  }
  let size=0;const chunks=[];for await(const chunk of req){size+=chunk.length;if(size>131072)throw Error('Request is too large.');chunks.push(chunk);}
  const args=validate(JSON.parse(Buffer.concat(chunks).toString()));
  const {request}=await client.simulateContract({account,address:deployment.pool,abi:deployment.abis.pool,functionName:'transact',args});
  const hash=await wallet.writeContract(request as any),receipt=await client.waitForTransactionReceipt({hash});
  if(receipt.status!=='success')throw Error('Transaction reverted.');send(200,{hash,gasUsed:receipt.gasUsed});
 }catch(error){
  const message=(error as any)?.shortMessage??(error as Error).message;
  send(400,{error:message.startsWith('The contract function')?'The proof or eligibility state changed. Refresh your wallet and try again.':message});
 }finally{busy=false;}
}).listen(Number(process.env.PORT??3001),'0.0.0.0',()=>console.log('Relayer ready (request bodies are never logged).'));
