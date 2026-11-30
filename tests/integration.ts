import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {Noir} from '@noir-lang/noir_js';
import {createDemoClient,prove,cm,decrypt} from '../packages/sdk/src/index';
const d=JSON.parse(readFileSync('deployments/31337.json','utf8')),circuit=JSON.parse(readFileSync('circuits/transact/target/transact.json','utf8'));
const client=await createDemoClient(d,process.env.RPC_URL??'http://127.0.0.1:8545',process.env.RELAYER_URL??'http://127.0.0.1:3001');
const alice=client.person('Alice'),bob=client.person('Bob');
await client.reset();console.log("M4: reset complete");
const metrics=[];
async function act(p:any,kind:any,n:bigint,to:string){const start=performance.now();const r=await client.transact(p,kind,n,to,circuit,(stage)=>console.log(`${kind}: ${stage}`));metrics.push({kind,seconds:(performance.now()-start)/1000,gas:String(r.gasUsed)});}
await act(alice,'shield',1000_000000n,'Alice');
assert.equal((await client.scan(alice)).notes.filter(n=>!n.spent).reduce((a,n)=>a+n.amount,0n),1000_000000n);
await act(alice,'transfer',400_000000n,'Bob');
const rows=await client.explorer(),transfer=rows.find(r=>r.type==='Private transfer');assert.equal(transfer.extAmount,0n);assert.equal(transfer.sender.toLowerCase(),client.person('Relayer').address.toLowerCase());
assert.equal((await client.scan(bob)).notes.filter(n=>!n.spent).reduce((a,n)=>a+n.amount,0n),400_000000n);
await assert.rejects(()=>client.prepare(alice,'transfer',1n,'Carol'),/not eligible/);
// Direct witness rejection even if a malicious client removes its preflight.
const prepared:any=await client.prepare(alice,'transfer',1n,'Bob');
const malicious=structuredClone(prepared.inputs);malicious.outputs[0].pk=String(client.person('Carol').pk);malicious.commitments_out[0]=String(cm({amount:BigInt(malicious.outputs[0].amount),pk:client.person('Carol').pk,blinding:BigInt(malicious.outputs[0].blinding)}));
await assert.rejects(()=>new Noir(circuit).execute(malicious));
const stale:any=await client.prepare(bob,'transfer',1n,'Alice'),staleProof=await prove(circuit,stale.inputs);
await client.setEligibility('Bob',false);
await assert.rejects(()=>client.prepare(bob,'transfer',1n,'Alice'),/frozen/);
await assert.rejects(()=>client.submit(bob,stale,staleProof));
const frozen=structuredClone(stale.inputs);frozen.eligibility_root=String(await client.read('eligibility','currentRoot'));
await assert.rejects(()=>new Noir(circuit).execute(frozen));
await client.setEligibility('Bob',true);
const audit=await client.scan(client.person('Auditor'));assert.equal(audit.auditor.length,4);assert(audit.auditor.some(n=>n.amount===400_000000n&&n.memo.startsWith('Alice>Bob')));
await act(bob,'unshield',150_000000n,bob.address);
assert.equal(await client.read('token','balanceOf',[bob.address]),2650_000000n);
const unspent=(await Promise.all([alice,bob].map(p=>client.scan(p)))).flatMap(s=>s.notes).filter(n=>!n.spent).reduce((a,n)=>a+n.amount,0n);
assert.equal(unspent,850_000000n);assert.equal(await client.read('token','balanceOf',[d.pool]),unspent);
assert.equal((await client.scan(client.person('Auditor'))).auditor.length,6);
const toAlice:any=await client.prepare(bob,'unshield',1n,alice.address);assert.equal(decrypt(toAlice.ext.encAuditor0,client.person('Auditor').viewSecret)?.memo,'Bob>Alice:unshield');
// Fragmentation: force an automatic merge before a two-input spend.
await act(alice,'shield',10_000000n,'Alice');await act(alice,'shield',10_000000n,'Alice');await act(alice,'shield',10_000000n,'Alice');
await act(alice,'transfer',625_000000n,'Bob');
assert.equal(await client.read('pool','nextIndex'),18n); // two merges + transfer add 6 leaves.
await client.reset();assert.equal((await client.scan(alice)).notes.length,0);assert.equal(await client.read('token','balanceOf',[alice.address]),10000_000000n);
await client.reset();assert.equal(await client.read('pool','nextIndex'),0n);
writeFileSync('tests/metrics.json',JSON.stringify(metrics,null,2)+'\n');
console.log('M4 PASS: complete guided scenario, real proofs, auditor copies, stale-root onchain rejection, circuit rejection, auto-merge and repeated reset.');
