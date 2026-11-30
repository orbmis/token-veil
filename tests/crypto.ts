import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {initHash,personas,newNote,encrypt,decrypt,decodeAddress,selectNotes} from '../packages/sdk/src/index';
await initHash();const people=personas(),alice=people[1],bob=people[2],auditor=people[4];
assert.equal(decodeAddress(alice.shieldedAddress).pk,alice.pk);
const publicPeople=JSON.parse(readFileSync('packages/sdk/demo-public.json','utf8'));
for(const p of people){const published=publicPeople.find(q=>q.name===p.name);assert.equal(published.pk,String(p.pk));assert.equal(published.address,p.address);}
const small=newNote(1n,bob.pk,'Alice>Bob:transfer'),large=newNote(2n**64n-1n,bob.pk,'x'.repeat(64));
const encrypted=encrypt(small,bob.viewPublic),copy=encrypt(small,auditor.viewPublic);
assert.equal(encrypted.length,encrypt(large,bob.viewPublic).length);
assert.equal(decrypt(encrypted,bob.viewSecret)?.amount,1n);
assert.equal(decrypt(copy,auditor.viewSecret)?.pk,bob.pk);
assert.equal(decrypt(encrypted,alice.viewSecret),null);
assert.equal(decrypt((encrypted.slice(0,-2)+(encrypted.endsWith('ff')?'00':'ff')) as any,bob.viewSecret),null);
assert.throws(()=>newNote(1n,alice.pk,'é'.repeat(33)),/64 bytes/);
const notes=[2n,3n,4n].map(n=>newNote(n,alice.pk));assert.equal(selectNotes(notes,4n)?.length,1);assert.equal(selectNotes(notes,7n)?.length,2);assert.equal(selectNotes(notes,9n),null);assert.throws(()=>selectNotes(notes,10n),/too low/);
console.log('SDK crypto PASS: addresses, fixed-size encryption, auditor copy, wrong key, tampering, memo bounds, note selection.');
