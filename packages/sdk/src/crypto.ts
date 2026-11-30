// Shared field arithmetic and incremental tree; parity gated in M1.
import { BarretenbergSync, Fr } from '@aztec/bb.js';
export const FIELD=21888242871839275222246405745257275088548364400416034343698204186575808495617n;
export async function initHash(){await BarretenbergSync.initSingleton();}
export function hash(values){return BigInt(BarretenbergSync.getSingleton().poseidon2Hash(values.map(v=>new Fr(BigInt(v)))).toString());}
export function tagged(domain,values){return hash([BigInt(domain),hash(values)]);}
export const pk=sk=>tagged(1,[sk]);
export const cm=n=>tagged(2,[n.amount,n.pk,n.blinding]);
export const nf=(n,index)=>tagged(3,[cm(n),index,n.sk]);
export class Tree {
 depth:number;domain:number;leaves:bigint[];zeros:bigint[];
 constructor(depth,domain,zero){this.depth=depth;this.domain=domain;this.leaves=[];this.zeros=[zero];for(let i=0;i<depth;i++)this.zeros.push(tagged(domain,[this.zeros[i],this.zeros[i]]));}
 levels(){const levels=[this.leaves];for(let i=0;i<this.depth;i++){const prev=levels[i],next=[];for(let j=0;j<prev.length;j+=2)next.push(tagged(this.domain,[prev[j]??this.zeros[i],prev[j+1]??this.zeros[i]]));levels.push(next);}return levels;}
 get root(){return this.levels()[this.depth][0]??this.zeros[this.depth];}
 path(index){const levels=this.levels();return Array.from({length:this.depth},(_,i)=>levels[i][(index>>i)^1]??this.zeros[i]);}
 insert(value){if(this.leaves.length>=2**this.depth)throw Error('Tree full');return this.leaves.push(value)-1;}
}
export const extComponents=[{name:'recipient',type:'address'},{name:'extAmount',type:'int256'},{name:'relayer',type:'address'},{name:'fee',type:'uint256'},...['encOut0','encOut1','encAuditor0','encAuditor1'].map(name=>({name,type:'bytes'}))];
