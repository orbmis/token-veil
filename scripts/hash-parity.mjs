import { readFileSync, writeFileSync } from 'node:fs';
import { Noir } from '@noir-lang/noir_js';
import { Barretenberg, Fr } from '@aztec/bb.js';
import assert from 'node:assert/strict';
const p = 21888242871839275222246405745257275088548364400416034343698204186575808495617n;
const api = await Barretenberg.new({threads:1});
const noir = new Noir(JSON.parse(readFileSync('circuits/hash_parity/target/hash_parity.json')));
const vectors=[];
try {
  for(let i=0;i<24;i++) {
    const arity=i%3+1;
    const values=Array.from({length:3},(_,j)=> i<3 ? 0n : i<6 ? p-1n : BigInt(i+1)**BigInt(j+3));
    const {returnValue} = await noir.execute({values:values.map(String),arity});
    const expected = BigInt(returnValue);
    const actual = BigInt((await api.poseidon2Hash(values.slice(0,arity).map(x=>new Fr(x)))).toString());
    assert.equal(actual,expected,`Noir/TS mismatch ${i}`);
    vectors.push({arity,values:values.map(String),expected:String(expected)});
  }
  writeFileSync('circuits/hash_parity/vectors.json',JSON.stringify(vectors,null,2)+'\n');
  const checks=vectors.map(({arity,values,expected},i)=>`require(Poseidon2.hash${arity}(${values.slice(0,arity).join(',')}) == ${expected}, "vector ${i}");`).join('\n');
  writeFileSync('contracts/test/HashParity.t.sol',`// SPDX-License-Identifier: MIT\npragma solidity ^0.8.27;\nimport {Poseidon2} from "../src/Poseidon2.sol";\ncontract HashParityTest { function test24NoirVectors() public pure {\n${checks}\n} }\n`);
  console.log('G1: 24 Noir / TypeScript vectors match; generated Solidity parity test');
} finally {await api.destroy();}
