import {readFileSync,writeFileSync,readdirSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parse} from 'yaml';
const allowed=new Set(['MIT','Apache-2.0','BSD-2-Clause','BSD-3-Clause','ISC','CC0-1.0','Unlicense']);
function permitted(expression){
 if(typeof expression!=='string')return false;
 const tokens=expression.match(/\(|\)|[A-Za-z0-9.+-]+/g)??[];
 if(tokens.join('')!==expression.replace(/\s/g,''))return false;
 let i=0;
 function atom(){if(tokens[i]==='('){i++;const value=or();if(tokens[i++]!==')')throw Error('Unbalanced SPDX');return value;}const term=tokens[i++];if(!term||['AND','OR',')'].includes(term))throw Error('Invalid SPDX');return allowed.has(term);}
 function and(){let value=atom();while(tokens[i]==='AND'){i++;const right=atom();value=value&&right;}return value;}
 function or(){let value=and();while(tokens[i]==='OR'){i++;const right=and();value=value||right;}return value;}
 try{const value=or();return i===tokens.length&&value;}catch{return false;}
}
if(process.argv.includes('--self-test')){
 for(const [expression,expected] of [['MIT',true],['(MIT OR Apache-2.0)',true],['MIT AND Zlib',false],['0BSD',false],['GPL-3.0 AND (GPL-3.0 OR MIT)',false],['BSD-3-Clause-Clear',false],['MIT WITH unknown-exception',false],['ISC AND BSD-2-Clause',true],['UNKNOWN',false]])if(permitted(expression)!==expected)throw Error(`Licence policy self-test failed: ${expression}`);
 console.log('Licence policy negative checks passed.');
}

const lockText=readFileSync('pnpm-lock.yaml','utf8'),lock=parse(lockText),keys=Object.keys(lock.packages??{}).sort(),refresh=process.argv.includes('--refresh');
const inventoryPath='licences/npm.json';let inventory=existsSync(inventoryPath)?JSON.parse(readFileSync(inventoryPath,'utf8')):{};
const installed=new Map();
for(const directory of readdirSync('node_modules/.pnpm')){const base=`node_modules/.pnpm/${directory}/node_modules`;if(!existsSync(base))continue;for(const name of readdirSync(base)){const paths=name.startsWith('@')?readdirSync(`${base}/${name}`).map(n=>`${base}/${name}/${n}/package.json`):[`${base}/${name}/package.json`];for(const path of paths)if(existsSync(path)){const p=JSON.parse(readFileSync(path,'utf8'));installed.set(`${p.name}@${p.version}`,p.license);}}}
const packages={};const violations=[];
for(let offset=0;offset<keys.length;offset+=12){await Promise.all(keys.slice(offset,offset+12).map(async key=>{
 const split=key.lastIndexOf('@'),name=key.slice(0,split),version=key.slice(split+1);let license=installed.get(key);
 if(refresh||!license&&!inventory.packages?.[key]){const response=await fetch(`https://registry.npmjs.org/${encodeURIComponent(name)}/${version}`);if(!response.ok)throw Error(`Cannot audit ${key}: HTTP ${response.status}`);license=(await response.json()).license;}
 license=license??inventory.packages?.[key]?.license;if(typeof license==='object')license=license.type;
 if(!permitted(license))violations.push(`${key} (${license})`);
 packages[key]={license,integrity:lock.packages[key].resolution?.integrity??null};
}));}
if(violations.length)throw Error(`Disallowed or unknown licences: ${violations.join(", ")}`);
const report={lockfileSha256:createHash('sha256').update(lockText).digest('hex'),packages:Object.fromEntries(keys.map(key=>[key,packages[key]]))};
if(refresh){writeFileSync(inventoryPath,JSON.stringify(report,null,2)+'\n');}else if(JSON.stringify(inventory)!==JSON.stringify(report))throw Error('Licence inventory does not match the lockfile/manifests. Run pnpm licences:refresh and review.');
const manifestPaths=['package.json','packages/sdk/package.json','relayer/package.json','app/package.json','packages/compression/package.json'];const rows=new Map();
for(const path of manifestPaths){const p=JSON.parse(readFileSync(path,'utf8'));for(const [name,version] of Object.entries({...p.dependencies,...p.devDependencies})){if(String(version).startsWith('workspace:'))continue;const key=`${name}@${version}`;if(!packages[key])throw Error(`Direct dependency missing from audited lockfile: ${key}`);const row=rows.get(key)??{name,version,license:packages[key].license,used:[]};row.used.push(p.name);rows.set(key,row);}}
const markdown=`# Dependency licences\n\nEvery npm package in the pnpm lockfile, including optional platform packages and development dependencies, is checked against the explicit §2 allowlist. Unknown licences fail closed. The complete version/integrity inventory is [licences/npm.json](licences/npm.json). CI refreshes it from registry metadata and compares it with the checked-in inventory.\n\n## Direct npm dependencies\n\n| Dependency | Version | Licence | Workspace(s) |\n|---|---|---|---|\n${[...rows.values()].sort((a,b)=>a.name.localeCompare(b.name)).map(r=>`| ${r.name} | ${r.version} | ${r.license} | ${r.used.join(', ')} |`).join('\n')}\n\n## Other direct source dependencies\n\n| Dependency | Revision | Licence | Location |\n|---|---|---|---|\n| Poseidon2 Yul / Soham Zemse | 30c69861b6bf2cb1a93583e05a4713c275f1bc28 | MIT | contracts/src/LibPoseidon2Yul.sol; notice in contracts/vendor/POSEIDON2-LICENSE |\n| Generated Barretenberg Solidity verifier | bb ${JSON.parse(readFileSync('package.json','utf8')).devDependencies['@aztec/bb.js']} | Apache-2.0 | contracts/src/*Verifier.sol (SPDX retained) |\n| Adapted shadcn/ui Button pattern | local adaptation | MIT | app/src/components/ui/button.tsx |\n\nNo Rust project dependencies, Circom, snarkjs, or excluded contract stacks are used. Inter/OFL was removed; system fonts are selected without redistributing font files. Toolchain binaries, system browsers, Docker base operating systems, and the external Lighthouse audit installation are execution tools, not shipped application libraries.\n`;
if(refresh)writeFileSync('LICENSES.md',markdown);else if(readFileSync('LICENSES.md','utf8')!==markdown)throw Error('LICENSES.md is stale.');
console.log(`Licence gate PASS: ${keys.length} locked npm packages; ${rows.size} direct dependencies; only explicitly permitted licences.`);
