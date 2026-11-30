// Build the pinned upstream ESM sources instead of using the upstream webpack
// prebundle, which embeds pako/Zlib. No cryptographic source is modified.
import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {dirname,resolve} from 'node:path';
import {readFileSync,mkdirSync,writeFileSync,copyFileSync} from 'node:fs';
const require=createRequire(import.meta.url),root=dirname(require.resolve('@aztec/bb.js')).replace('/node-cjs','/node');
const output='packages/sdk/browser-bb';mkdirSync(output,{recursive:true});mkdirSync('app/public',{recursive:true});
writeFileSync(`${output}/buffer-shim.js`,"export {Buffer} from 'buffer';\n");
const plugin={name:'upstream-browser-variants',setup(b){
 b.onResolve({filter:/^os$/},()=>({path:'browser-os',namespace:'browser-os'}));
 b.onLoad({filter:/.*/,namespace:'browser-os'},()=>({contents:'export const cpus = () => []; export const availableParallelism = () => navigator.hardwareConcurrency;',loader:'js'}));
 b.onResolve({filter:/\.js$/},args=>{
  if(!args.importer.startsWith(root))return;
  const candidate=resolve(dirname(args.importer),args.path);
  const mapped=candidate.replace(/\/(factory|helpers|fetch_code|crs|random|log)\/node\//,'/$1/browser/');
  if(mapped!==candidate)return {path:mapped};
 });
 b.onResolve({filter:/\.wasm\.gz$/},()=>({path:'bb-wasm',namespace:'bb-wasm'}));
 b.onLoad({filter:/.*/,namespace:'bb-wasm'},()=>({contents:"export default '/bb.wasm.gz';",loader:'js'}));
}};
const entries={index:resolve(root,'index.js'),'main.worker':resolve(root,'barretenberg_wasm/barretenberg_wasm_main/factory/browser/main.worker.js'),'thread.worker':resolve(root,'barretenberg_wasm/barretenberg_wasm_thread/factory/browser/thread.worker.js')};
const result=await build({entryPoints:entries,outdir:output,bundle:true,format:'esm',platform:'browser',target:'es2022',inject:[`${output}/buffer-shim.js`],plugins:[plugin],metafile:true,minify:false,legalComments:'eof'});
for(const path of Object.keys(result.metafile.inputs)){if(/\/pako\/|\/tslib\//.test(path))throw Error(`Disallowed embedded dependency: ${path}`);}
writeFileSync(`${output}/build-inputs.json`,JSON.stringify(Object.keys(result.metafile.inputs),null,2));
copyFileSync(resolve(root,'barretenberg_wasm/barretenberg-threads.wasm.gz'),'app/public/bb.wasm.gz');
console.log('Built bb.js browser ESM with MIT compression and no embedded pako/tslib.');
