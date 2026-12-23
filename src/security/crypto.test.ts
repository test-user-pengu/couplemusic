import { describe, expect, it } from 'vitest';
import {
  computeSafetyCode,
  decryptText,
  deriveSharedAesKey,
  encryptText,
  extractSdpFingerprint,
  generateIdentityKeyPair,
  hashPinWithSalt,
  verifyPin
} from '../security/crypto';

describe('crypto security helpers', () => {
  it('derives matching AES-GCM key and safety code between two peers', async () => {
    const a = await generateIdentityKeyPair();
    const b = await generateIdentityKeyPair();

    const codeAB = await computeSafetyCode(a.publicKeyJwk, b.publicKeyJwk);
    const codeBA = await computeSafetyCode(b.publicKeyJwk, a.publicKeyJwk);
    expect(codeAB).toBe(codeBA);
    expect(codeAB).toMatch(/^\d{4}( \d{4}){5}$/);

    const keyA = await deriveSharedAesKey(a.privateKey, b.publicKeyJwk);
    const keyB = await deriveSharedAesKey(b.privateKey, a.publicKeyJwk);
    const box = await encryptText(keyA, 'secret note');
    expect(await decryptText(keyB, box)).toBe('secret note');
  });

  it('extracts DTLS fingerprint from SDP', () => {
    const sdp = 'v=0\r\na=fingerprint:sha-256 AA:BB:CC:11:22\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\n';
    expect(extractSdpFingerprint(sdp)).toBe('SHA-256 AA:BB:CC:11:22');
    expect(extractSdpFingerprint('v=0\r\n')).toBeNull();
  });

  it('hashes and verifies PIN with PBKDF2 salt', async () => {
    const { hash, salt } = await hashPinWithSalt('1234');
    expect(await verifyPin('1234', hash, salt)).toBe(true);
    expect(await verifyPin('0000', hash, salt)).toBe(false);
  });
});
