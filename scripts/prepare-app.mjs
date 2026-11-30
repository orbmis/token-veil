import './build-browser-bb.mjs';
import {copyFileSync,mkdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import {dirname,resolve} from 'node:path';
const require=createRequire(import.meta.url);const noirRequire=createRequire(require.resolve('@noir-lang/noir_js'));
mkdirSync('app/public',{recursive:true});
copyFileSync('deployments/31337.json','app/public/deployment.json');
copyFileSync('circuits/transact/target/transact.json','app/public/transact.json');
for(const [pkg,name] of [['@noir-lang/acvm_js','acvm_js_bg.wasm'],['@noir-lang/noirc_abi','noirc_abi_wasm_bg.wasm']]){copyFileSync(resolve(dirname(noirRequire.resolve(pkg)),'../web',name),`app/public/${name}`);}
console.log('Prepared deployment, circuit, and pinned Noir WASM assets.');
