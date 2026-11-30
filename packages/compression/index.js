// MIT. Independent, minimal adapter for the two compression operations used by
// pinned Noir/bb.js ESM. No pako implementation code is included.
import {decompressSync,inflateSync,gunzipSync,strFromU8} from 'fflate';
export function inflate(bytes,options={}){const result=options.raw?inflateSync(bytes):decompressSync(bytes);return options.to==='string'?strFromU8(result):result;}
export const ungzip=bytes=>gunzipSync(bytes);
export default {inflate,ungzip};
