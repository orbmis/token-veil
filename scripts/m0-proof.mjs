import { readFileSync, writeFileSync } from 'node:fs';
import { Noir } from '@noir-lang/noir_js';
import { UltraHonkBackend } from '@aztec/bb.js';
const circuit = JSON.parse(readFileSync('circuits/hello/target/hello.json'));
const noir = new Noir(circuit);
const backend = new UltraHonkBackend(circuit.bytecode, { threads: 2 });
try {
  const { witness } = await noir.execute({ secret: '3', square: '9' });
  const start = performance.now();
  const result = await backend.generateProof(witness, { keccakZK: true });
  if (!await backend.verifyProof(result, { keccakZK: true })) throw Error('Local verification failed');
  writeFileSync('circuits/hello/target/proof.bin', result.proof);
  writeFileSync('circuits/hello/target/vk', await backend.getVerificationKey({ keccakZK: true }));
  writeFileSync('circuits/hello/target/public-inputs.json', JSON.stringify(result.publicInputs));
  console.log(`M0: local real ZK Keccak proof verified (${result.proof.length} bytes, ${((performance.now()-start)/1000).toFixed(2)}s)`);
} finally { await backend.destroy(); }
