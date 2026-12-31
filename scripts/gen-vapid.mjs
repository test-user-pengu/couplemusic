import { webcrypto } from 'node:crypto';

function b64Url(bytes) {
  return Buffer.from(bytes).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

const pair = await webcrypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const pubRaw = new Uint8Array(await webcrypto.subtle.exportKey('raw', pair.publicKey));
const privJwk = await webcrypto.subtle.exportKey('jwk', pair.privateKey);

console.log('VAPID_PUBLIC_KEY (plain var):');
console.log(b64Url(pubRaw));
console.log('\nVAPID_PRIVATE_JWK (encrypted Secret — NEVER commit to GitHub!):');
console.log(JSON.stringify(privJwk));
