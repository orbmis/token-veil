import {readFileSync} from 'node:fs';
import {Barretenberg} from '@aztec/bb.js';
import {ungzip} from '../packages/compression/index.js';
const circuit=JSON.parse(readFileSync(process.argv[2]??'circuits/transact/target/transact.json'));
const api=await Barretenberg.new({threads:1});
try{const [gates,subgroupSize]=await api.acirGetCircuitSizes(ungzip(Buffer.from(circuit.bytecode,'base64')),false,true);console.log(JSON.stringify({gates,subgroupSize}));}finally{await api.destroy();}
