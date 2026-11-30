export * from './crypto';
export * from './notes';
import {createPublicClient,createWalletClient,http,encodeAbiParameters,keccak256,decodeFunctionData,bytesToHex,parseUnits} from 'viem';
import {foundry} from 'viem/chains';
import {Noir} from '@noir-lang/noir_js';
import {UltraHonkBackend} from '@aztec/bb.js';
import {FIELD,initHash,tagged,pk,cm,nf,Tree,extComponents} from './crypto';
import {Persona,Note,personas,newNote,encrypt,decrypt,randomField,selectNotes,decodeAddress} from './notes';
export function amount(value:string){if(!/^\d+(\.\d{1,6})?$/.test(value))throw Error('Enter an amount with up to 6 decimal places.');const n=parseUnits(value,6);if(n<=0n||n>2n**64n-1n)throw Error('Enter a positive amount within the demo limit.');return n;}
export async function prove(circuit:any,inputs:any,onProgress=(s:string)=>{}){
 onProgress('Building witness');const {witness}=await new Noir(circuit).execute(inputs);
 onProgress('Generating proof');const backend=new UltraHonkBackend(circuit.bytecode,{threads:Math.min(globalThis.navigator?.hardwareConcurrency??2,4)});
 try {const result=await backend.generateProof(witness,{keccakZK:true});if(!await backend.verifyProof(result,{keccakZK:true}))throw Error('Local proof verification failed.');return {proof:bytesToHex(result.proof),publicInputs:result.publicInputs};} finally {await backend.destroy();}
}
export class DemoClient {
 deployment:any;public:any;people:Persona[];relayerUrl:string;rpcUrl:string;
 constructor(deployment:any,rpcUrl:string,relayerUrl:string){this.deployment=deployment;this.rpcUrl=rpcUrl;this.relayerUrl=relayerUrl;this.public=createPublicClient({chain:foundry,transport:http(rpcUrl)});this.people=personas();}
 person(name:string){const p=this.people.find(p=>p.name===name);if(!p)throw Error('Unknown persona.');return p;}
 wallet(p:Persona){return createWalletClient({account:p.account,chain:foundry,transport:http(this.rpcUrl)});}
 async read(which:string,fn:string,args:any[]=[]){return this.public.readContract({address:this.deployment[which],abi:this.deployment.abis[which],functionName:fn,args});}
 async write(p:Persona,which:string,fn:string,args:any[]){const hash=await this.wallet(p).writeContract({address:this.deployment[which],abi:this.deployment.abis[which],functionName:fn,args} as any);const receipt=await this.public.waitForTransactionReceipt({hash});if(receipt.status!=='success')throw Error('Transaction did not complete.');return receipt;}
 async eligibility(){
  const tree=new Tree(10,5,0n),eligible=await Promise.all(this.people.slice(0,4).map(p=>this.read('eligibility','isEligibleAddress',[p.address])));
  this.people.slice(0,4).forEach((p,i)=>tree.insert(eligible[i]?p.pk:0n));
  if(tree.root!==await this.read('eligibility','currentRoot'))throw Error('Eligibility changed. Refresh and try again.');return {tree,eligible};
 }
 async setEligibility(name:string,status:boolean){const {eligible}=await this.eligibility(),tree=new Tree(10,5,0n);const index=this.people.findIndex(p=>p.name===name);if(index<0||index>3)throw Error('Select an investor.');eligible[index]=status;this.people.slice(0,4).forEach((p,i)=>tree.insert(eligible[i]?p.pk:0n));return this.write(this.person('Issuer'),'eligibility','update',[tree.root,this.people[index].address,status]);}
 async scan(persona?:Persona){
  const events=await this.public.getContractEvents({address:this.deployment.pool,abi:this.deployment.abis.pool,eventName:'NewCommitment',fromBlock:0n,toBlock:'latest'});
  const nullifierEvents=await this.public.getContractEvents({address:this.deployment.pool,abi:this.deployment.abis.pool,eventName:'NewNullifier',fromBlock:0n,toBlock:'latest'});
  const spent=new Set(nullifierEvents.map((e:any)=>String(e.args.nf))),tree=new Tree(16,4,tagged(6,[0])),notes:Note[]=[],auditor:Note[]=[];
  for(const event of events){const {cm:commitment,index,encOut,encAuditor}=event.args; if(Number(index)!==tree.leaves.length)throw Error('Incomplete event history.');tree.insert(commitment);
   if(persona){const n=decrypt(encOut,persona.viewSecret);if(n&&n.pk===persona.pk&&cm(n)===commitment)notes.push({...n,index:Number(index),cm:commitment,tx:event.transactionHash,spent:spent.has(String(nf({...n,sk:persona.sk},Number(index))))});}
   if(persona?.name==='Auditor'){const n=decrypt(encAuditor,persona.viewSecret);if(n&&cm(n)===commitment)auditor.push({...n,index:Number(index),cm:commitment,tx:event.transactionHash});}
  }
  if(tree.root!==await this.read('pool','currentRoot'))throw Error('Chain updated while scanning. Refresh and try again.');
  return {tree,notes,auditor,events,nullifiers:nullifierEvents};
 }
 async explorer(){
  const {events}=await this.scan();const hashes=[...new Set(events.map((e:any)=>e.transactionHash))];
  return Promise.all(hashes.map(async(hash:any)=>{const tx=await this.public.getTransaction({hash}),receipt=await this.public.getTransactionReceipt({hash}),block=await this.public.getBlock({blockNumber:tx.blockNumber});const decoded:any=decodeFunctionData({abi:this.deployment.abis.pool,data:tx.input});const [proof,ext]=decoded.args;return {hash,sender:tx.from,time:Number(block.timestamp),type:ext.extAmount>0n?'Shield':ext.extAmount<0n?'Unshield':'Private transfer',extAmount:ext.extAmount,commitments:proof.publicInputs.slice(6),nullifiers:proof.publicInputs.slice(4,6),gas:receipt.gasUsed};}));
 }
 async prepare(sender:Persona,kind:'shield'|'transfer'|'unshield'|'merge',value:bigint,recipient:string,memo=''){
  const {tree:et,eligible}=await this.eligibility(),{tree,notes}=await this.scan(sender);
  const si=this.people.findIndex(p=>p.pk===sender.pk);if(!eligible[si])throw Error(`${sender.name} is ${sender.name==='Carol'?'not eligible':'frozen'}. The current eligibility root prevents a valid proof.`);
  let target:any=kind==='transfer'?(this.people.find(p=>p.name===recipient)??decodeAddress(recipient)):sender;
  let ti=this.people.findIndex(p=>p.pk===target.pk);
  if(kind==='transfer'&&(ti<0||!eligible[ti]))throw Error(`${recipient==='Carol'?'Carol':'Recipient'} is not eligible. Only currently approved shielded keys can receive notes.`);
  if(kind==='unshield'&&!await this.read('eligibility','isEligibleAddress',[recipient]))throw Error('The withdrawal address is not eligible.');
  let selected:Note[]=kind==='shield'?[]:kind==='merge'?notes.filter(n=>!n.spent&&n.amount>0n).sort((a,b)=>a.amount<b.amount?-1:1).slice(0,2):selectNotes(notes,value);
  if(selected===null)return {needsMerge:true};
  if(kind==='merge'&&selected.length!==2)throw Error('Two notes are needed to merge.');
  const total=selected.reduce((a,n)=>a+n.amount,0n),external=kind==='shield'?value:kind==='unshield'?-value:0n;
  const memoRecipient=kind==='transfer'?(this.people[ti]?.name??'External'):kind==='unshield'?(this.people.find(p=>p.address.toLowerCase()===recipient.toLowerCase())?.name??recipient):sender.name;
  const actionMemo=memo||`${sender.name}>${memoRecipient}:${kind}`;
  const output0=newNote(kind==='merge'?total:value,target.pk,actionMemo),output1=newNote(kind==='shield'||kind==='merge'?0n:total-value,sender.pk,actionMemo);
  if(kind==='unshield')output0.amount=total-value;
  if(kind==='unshield')output1.amount=0n;
  const outputs=[output0,output1];
  const inputNotes=selected.map(n=>({...n,sk:sender.sk,index:n.index??0}));
  while(inputNotes.length<2){const sk=randomField();inputNotes.push({...newNote(0n,pk(sk)),sk,index:0});}
  const auditor=this.person('Auditor');
  const ext={recipient:kind==='unshield'?recipient:'0x0000000000000000000000000000000000000000',extAmount:external,relayer:kind==='shield'?'0x0000000000000000000000000000000000000000':this.person('Relayer').address,fee:0n,encOut0:encrypt(output0,target.viewPublic),encOut1:encrypt(output1,sender.viewPublic),encAuditor0:encrypt(output0,auditor.viewPublic),encAuditor1:encrypt(output1,auditor.viewPublic)};
  const eh=BigInt(keccak256(encodeAbiParameters([{type:'tuple',components:extComponents as any}],[ext])))%FIELD;
  const inputs={commitment_root:String(tree.root),eligibility_root:String(et.root),public_amount:String((external+FIELD)%FIELD),ext_data_hash:String(eh),nullifiers:inputNotes.map(n=>String(nf(n,n.index))),commitments_out:outputs.map(n=>String(cm(n))),inputs:inputNotes.map(n=>({amount:String(n.amount),sk:String(n.sk),blinding:String(n.blinding),leaf_index:n.index,merkle_path:tree.path(n.index).map(String),eligibility_index:si,eligibility_path:et.path(si).map(String)})),outputs:outputs.map(n=>{const i=this.people.findIndex(p=>p.pk===n.pk);return {amount:String(n.amount),pk:String(n.pk),blinding:String(n.blinding),eligibility_index:i,eligibility_path:et.path(i).map(String)};})};
  return {needsMerge:false,inputs,ext};
 }
 async submit(sender:Persona,prepared:any,result:any){
  if(prepared.ext.extAmount>0n){await this.write(sender,'token','approve',[this.deployment.pool,prepared.ext.extAmount]);return this.write(sender,'pool','transact',[{data:result.proof,publicInputs:result.publicInputs.map(BigInt)},prepared.ext]);}
  const response=await fetch(`${this.relayerUrl}/relay`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({proof:result.proof,publicInputs:result.publicInputs,ext:prepared.ext},(_,v)=>typeof v==='bigint'?String(v):v)});
  const body=await response.json();if(!response.ok)throw Error(body.error??'The relayer could not submit this transaction.');return body;
 }
 async transact(sender:Persona,kind:any,value:bigint,recipient:string,circuit:any,progress=(s:string)=>{}){
  let prepared:any=await this.prepare(sender,kind,value,recipient);
  while(prepared.needsMerge){const merge=await this.prepare(sender,'merge',0n,sender.name);await this.submit(sender,merge,await prove(circuit,merge.inputs,progress));prepared=await this.prepare(sender,kind,value,recipient);}
  const result=await prove(circuit,prepared.inputs,progress);progress('Relaying');const receipt=await this.submit(sender,prepared,result);progress('Confirmed');return receipt;
 }
 async reset(){const response=await fetch(`${this.relayerUrl}/admin/reset`,{method:'POST'});if(!response.ok)throw Error('Demo reset failed.');return response.json();}
}
export async function createDemoClient(deployment:any,rpcUrl:string,relayerUrl:string){await initHash();return new DemoClient(deployment,rpcUrl,relayerUrl);}
