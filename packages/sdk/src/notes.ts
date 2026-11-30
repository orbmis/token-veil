import {x25519} from '@noble/curves/ed25519';
import {xchacha20poly1305} from '@noble/ciphers/chacha';
import {sha256} from '@noble/hashes/sha256';
import {base58} from '@scure/base';
import {hexToBytes,bytesToHex,keccak256,stringToHex,toHex} from 'viem';
import {mnemonicToAccount} from 'viem/accounts';
import {FIELD,pk,cm,nf} from './crypto';
const encoder=new TextEncoder(),decoder=new TextDecoder();
export const SEED='shielded-dusd-demo-v1';
export const MNEMONIC='test test test test test test test test test test test junk';
export const names=['Issuer','Alice','Bob','Carol','Auditor','Relayer'];
export type Persona={name:string;sk:bigint;pk:bigint;viewSecret:Uint8Array;viewPublic:Uint8Array;address:`0x${string}`;account:any;shieldedAddress:string};
export type Note={amount:bigint;pk:bigint;blinding:bigint;memo:string;index?:number;cm?:bigint;spent?:boolean;tx?:string};
export function personas():Persona[]{return names.map((name,i)=>{
 const sk=BigInt(keccak256(stringToHex(`${SEED}:${name}:spend`)))%FIELD;
 const viewSecret=sha256(encoder.encode(`${SEED}:${name}:view`)),viewPublic=x25519.getPublicKey(viewSecret);
 const account=mnemonicToAccount(MNEMONIC,{addressIndex:i}),publicKey=pk(sk);
 return {name,sk,pk:publicKey,viewSecret,viewPublic,address:account.address,account,shieldedAddress:base58.encode(new Uint8Array([...hexToBytes(toHex(publicKey,{size:32})),...viewPublic]))};
});}
export function decodeAddress(address:string){const bytes=base58.decode(address);if(bytes.length!==64)throw Error('Enter a valid shielded address.');const publicKey=BigInt(bytesToHex(bytes.slice(0,32)));if(publicKey===0n||publicKey>=FIELD)throw Error('Invalid shielded public key.');return {pk:publicKey,viewPublic:bytes.slice(32)};}
export function randomField(){return BigInt(bytesToHex(crypto.getRandomValues(new Uint8Array(32))))%FIELD;}
export function newNote(amount:bigint,publicKey:bigint,memo=''):Note {if(encoder.encode(memo).length>64)throw Error('Memo must be at most 64 bytes.');return {amount,pk:publicKey,blinding:randomField(),memo};}
export function encrypt(note:Note,viewPublic:Uint8Array){
 const ephemeral=crypto.getRandomValues(new Uint8Array(32)),ep=x25519.getPublicKey(ephemeral),nonce=crypto.getRandomValues(new Uint8Array(24));
 const key=sha256(new Uint8Array([...x25519.getSharedSecret(ephemeral,viewPublic),...ep,...viewPublic]));
 const encoded=encoder.encode(JSON.stringify({amount:String(note.amount),pk:String(note.pk),blinding:String(note.blinding),memo:note.memo}));
 const plaintext=new Uint8Array(512).fill(32);if(encoded.length>512)throw Error('Note encoding is too long.');plaintext.set(encoded);
 const ciphertext=xchacha20poly1305(key,nonce,ep).encrypt(plaintext);
 return bytesToHex(new Uint8Array([1,...ep,...nonce,...ciphertext]));
}
export function decrypt(ciphertext:`0x${string}`,secret:Uint8Array):Note|null {try {
 const bytes=hexToBytes(ciphertext);if(bytes[0]!==1||bytes.length<74)return null;
 const ep=bytes.slice(1,33),nonce=bytes.slice(33,57),viewPublic=x25519.getPublicKey(secret);
 const key=sha256(new Uint8Array([...x25519.getSharedSecret(secret,ep),...ep,...viewPublic]));
 const n=JSON.parse(decoder.decode(xchacha20poly1305(key,nonce,ep).decrypt(bytes.slice(57))));
 const note={amount:BigInt(n.amount),pk:BigInt(n.pk),blinding:BigInt(n.blinding),memo:n.memo};
 if(note.amount<0n||note.amount>2n**64n-1n||note.pk>=FIELD||note.blinding>=FIELD||encoder.encode(note.memo).length>64)return null;
 return note;
 }catch{return null;}}
export function selectNotes(notes:Note[],amount:bigint){
 const available=notes.filter(n=>!n.spent&&n.amount>0n).sort((a,b)=>a.amount<b.amount?-1:1);
 for(const n of available)if(n.amount>=amount)return [n];
 let best:Note[]|null=null;
 for(let i=0;i<available.length;i++)for(let j=i+1;j<available.length;j++)if(available[i].amount+available[j].amount>=amount&&(!best||available[i].amount+available[j].amount<best[0].amount+best[1].amount))best=[available[i],available[j]];
 if(best)return best;
 if(available.reduce((a,n)=>a+n.amount,0n)<amount)throw Error('Your private balance is too low.');
 return null; // caller merges two notes and scans again.
}
export function ownedNote(note:Note,persona:Persona){return {...note,sk:persona.sk};}
