import {writeFileSync} from 'node:fs';
import {initHash,personas} from '../packages/sdk/src/index';
await initHash();
writeFileSync('packages/sdk/demo-public.json',JSON.stringify(personas().map(({name,address,pk})=>({name,address,pk:String(pk)})),null,2)+'\n');
console.log('Exported public demo persona constants; no spending/viewing secrets.');
