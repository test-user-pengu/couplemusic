import { describe, expect, it } from 'vitest';
import { base64UrlToBytes, bytesToBase64Url, isBiometricSupported, shouldAutoLock } from './biometric';

describe('biometric helpers', () => {
  it('round-trips base64url bytes cleanly', () => {
    const sample = new Uint8Array([0, 1, 62, 63, 127, 128, 254, 255]);
    const encoded = bytesToBase64Url(sample);
    expect(encoded).not.toMatch(/[+/=]/);
    expect(Array.from(base64UrlToBytes(encoded))).toEqual(Array.from(sample));
  });

  it('returns false for biometric support outside browser', async () => {
    expect(await isBiometricSupported()).toBe(false);
  });

  it('evaluates auto-lock toggle and timeout rules accurately', () => {
    expect(
      shouldAutoLock({ lockEnabled: false, hasPin: true, autoLockSec: 0, hiddenAtMs: 0, nowMs: 99999 })
    ).toBe(false);
    expect(
      shouldAutoLock({ lockEnabled: true, hasPin: false, autoLockSec: 0, hiddenAtMs: 0, nowMs: 99999 })
    ).toBe(false);
    expect(
      shouldAutoLock({ lockEnabled: true, hasPin: true, autoLockSec: -1, hiddenAtMs: 0, nowMs: 999999 })
    ).toBe(false);
    expect(
      shouldAutoLock({ lockEnabled: true, hasPin: true, autoLockSec: 0, hiddenAtMs: null, nowMs: 1000 })
    ).toBe(true);
    expect(
      shouldAutoLock({ lockEnabled: true, hasPin: true, autoLockSec: 30, hiddenAtMs: 1000, nowMs: 25000 })
    ).toBe(false);
    expect(
      shouldAutoLock({ lockEnabled: true, hasPin: true, autoLockSec: 30, hiddenAtMs: 1000, nowMs: 31000 })
    ).toBe(true);
  });
});
