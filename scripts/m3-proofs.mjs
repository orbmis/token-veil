import {readFileSync,writeFileSync} from 'node:fs';
import {Noir} from '@noir-lang/noir_js';
import {UltraHonkBackend} from '@aztec/bb.js';
import {encodeAbiParameters,keccak256,hexToBytes} from 'viem';
import {FIELD,initHash,pk,cm,nf,tagged,Tree,extComponents} from './m3-crypto.mjs';
await initHash();
const artifact=JSON.parse(readFileSync('circuits/transact/target/transact.json'));
const noir=new Noir(artifact),backend=new UltraHonkBackend(artifact.bytecode,{threads:2});
const tree=new Tree(16,4,tagged(6,[0])),elig=new Tree(10,5,0n);
const alice=pk(11),bob=pk(22);elig.insert(alice);elig.insert(bob);
writeFileSync('circuits/transact/target/eligibility.bin',hexToBytes(encodeAbiParameters([{type:'uint256'}],[elig.root])));
const note=(amount,sk,blinding)=>({amount:BigInt(amount),pk:pk(sk),sk:BigInt(sk),blinding:BigInt(blinding)});
let serial=100;
function input(n,index=0){const ei=n.pk===alice?0:1;return {amount:String(n.amount),sk:String(n.sk),blinding:String(n.blinding),leaf_index:index,merkle_path:tree.path(index).map(String),eligibility_index:ei,eligibility_path:elig.path(ei).map(String)};}
function output(n){const ei=n.pk===alice?0:1;return {amount:String(n.amount),pk:String(n.pk),blinding:String(n.blinding),eligibility_index:ei,eligibility_path:elig.path(ei).map(String)};}
const shield=note(1000_000000,11,66),empty=note(0,11,67),change=note(600_000000,11,68),toBob=note(400_000000,22,69),bobChange=note(250_000000,22,70),dummyOut=note(0,22,71);
const steps=[{name:'shield',ins:[],outs:[shield,empty],amount:1000_000000n},{name:'transfer',ins:[[shield,0]],outs:[change,toBob],amount:0n},{name:'unshield',ins:[[toBob,3]],outs:[bobChange,dummyOut],amount:-150_000000n}];
try{
for(const step of steps){
 const ext={recipient:step.amount<0?'0x0000000000000000000000000000000000000b0b':'0x0000000000000000000000000000000000000000',extAmount:step.amount,relayer:step.amount>0?'0x0000000000000000000000000000000000000000':'0x0000000000000000000000000000000000001234',fee:0n,encOut0:'0x01',encOut1:'0x02',encAuditor0:'0x03',encAuditor1:'0x04'};
 const ins=[...step.ins];while(ins.length<2)ins.push([note(0,++serial,++serial),0]);
 const publicInputs=[tree.root,elig.root,(step.amount+FIELD)%FIELD,BigInt(keccak256(encodeAbiParameters([{type:'tuple',components:extComponents}],[ext])))%FIELD,...ins.map(([n,i])=>nf(n,i)),...step.outs.map(cm)];
 const {witness}=await noir.execute({commitment_root:String(publicInputs[0]),eligibility_root:String(publicInputs[1]),public_amount:String(publicInputs[2]),ext_data_hash:String(publicInputs[3]),nullifiers:publicInputs.slice(4,6).map(String),commitments_out:publicInputs.slice(6).map(String),inputs:ins.map(([n,i])=>input(n,i)),outputs:step.outs.map(output)});
 const start=performance.now(),result=await backend.generateProof(witness,{keccakZK:true});
 if(!await backend.verifyProof(result,{keccakZK:true}))throw Error('Proof failed');
 const data=encodeAbiParameters([{type:'tuple',components:[{name:'data',type:'bytes'},{name:'publicInputs',type:'uint256[8]'}]},{type:'tuple',components:extComponents}],[{data:'0x'+Buffer.from(result.proof).toString('hex'),publicInputs},ext]);
 writeFileSync(`circuits/transact/target/${step.name}.bin`,hexToBytes(data));
 console.log(`${step.name}: real ZK proof locally verified, ${((performance.now()-start)/1000).toFixed(2)}s, ${result.proof.length} bytes`);
 step.outs.forEach(n=>tree.insert(cm(n)));
}
writeFileSync('circuits/transact/target/vk',await backend.getVerificationKey({keccakZK:true}));
}finally{await backend.destroy();}
