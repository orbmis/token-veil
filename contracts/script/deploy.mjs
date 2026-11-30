import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createPublicClient,createWalletClient,http,keccak256,stringToHex} from 'viem';
import {mnemonicToAccount} from 'viem/accounts';
import {foundry} from 'viem/chains';
import {initHash,pk,Tree,FIELD} from '../../scripts/m3-crypto.mjs';
await initHash();
const mnemonic='test test test test test test test test test test test junk';
const names=['Issuer','Alice','Bob','Carol','Auditor','Relayer'];
const personas=names.map((name,i)=>({name,address:mnemonicToAccount(mnemonic,{addressIndex:i}).address,pk:String(pk(BigInt(keccak256(stringToHex(`shielded-dusd-demo-v1:${name}:spend`)))%FIELD))}));
const tree=new Tree(10,5,0n);personas.slice(0,4).forEach((p,i)=>tree.insert(i===3?0n:BigInt(p.pk)));
const transport=http(process.env.RPC_URL??'http://127.0.0.1:8545');
const client=createPublicClient({chain:foundry,transport});
const wallet=createWalletClient({account:mnemonicToAccount(mnemonic),chain:foundry,transport});
const artifact=(file,name)=>JSON.parse(readFileSync(`contracts/out/${file}.sol/${name}.json`));
const libraries=new Map();
async function deploy(file,name,args){
 const a=artifact(file,name);let bytecode=a.bytecode.object.replace(/^0x/,'');
 for(const [source,refs] of Object.entries(a.bytecode.linkReferences??{}))for(const [library,offsets] of Object.entries(refs)){
  const key=`${source}:${library}`;
  if(!libraries.has(key))libraries.set(key,await deploy(source.split('/').pop().replace(/\.sol$/,''),library,[]));
  const address=libraries.get(key).slice(2);
  for(const {start,length} of offsets){if(length!==20)throw Error('Unexpected library link length');bytecode=bytecode.slice(0,start*2)+address+bytecode.slice((start+length)*2);}
 }
 const tx=await wallet.deployContract({abi:a.abi,bytecode:`0x${bytecode}`,args,gas:16000000n});
 const receipt=await client.waitForTransactionReceipt({hash:tx});if(receipt.status!=='success')throw Error(`${name} deployment failed`);return receipt.contractAddress;
}
async function write(address,file,fn,args){const hash=await wallet.writeContract({address,abi:artifact(file,file).abi,functionName:fn,args});const receipt=await client.waitForTransactionReceipt({hash});if(receipt.status!=='success')throw Error(`${fn} failed`);}
const token=await deploy('DemoUSD','DemoUSD',[wallet.account.address]);
const eligibility=await deploy('EligibilityRegistry','EligibilityRegistry',[wallet.account.address,tree.root]);
const verifier=await deploy('TransactVerifier','HonkVerifier',[]);
const pool=await deploy('ShieldedPool','ShieldedPool',[token,eligibility,verifier]);
for(let i=0;i<4;i++){await write(token,'DemoUSD','mint',[personas[i].address,[1000000n,10000n,2500n,5000n][i]*1000000n]);await write(eligibility,'EligibilityRegistry','update',[tree.root,personas[i].address,i!==3]);}
const snapshot=await client.request({method:'evm_snapshot'});
const deployment={chainId:31337,token,eligibility,verifier,pool,libraries:Object.fromEntries(libraries),personas,snapshot,deployedAt:new Date().toISOString(),abis:{token:artifact('DemoUSD','DemoUSD').abi,eligibility:artifact('EligibilityRegistry','EligibilityRegistry').abi,pool:artifact('ShieldedPool','ShieldedPool').abi}};
const directory=process.env.DEPLOYMENT_DIR??'deployments';mkdirSync(directory,{recursive:true});writeFileSync(`${directory}/31337.json`,JSON.stringify(deployment,null,2)+'\n');console.log(`Deployed Shielded dUSD: ${pool}`);
