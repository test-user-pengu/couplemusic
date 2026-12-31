/**
 * Local-only WebAuthn platform biometric helper (fingerprint / face unlock)
 * plus pure auto-lock policy logic. Acts as a soft UI gate on Android Chrome;
 * a salted PBKDF2 PIN always stays enabled as fallback so users cannot get
 * locked out if biometrics change or fail.
 */

export function bytesToBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function base64UrlToBytes(input: string): Uint8Array {
  const pad = '='.repeat((4 - (input.length % 4)) % 4);
  const b64 = (input + pad).replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

export async function isBiometricSupported(): Promise<boolean> {
  if (
    typeof window === 'undefined' ||
    typeof navigator === 'undefined' ||
    !('PublicKeyCredential' in window) ||
    typeof navigator.credentials?.create !== 'function' ||
    typeof navigator.credentials?.get !== 'function'
  ) {
    return false;
  }
  try {
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

export async function registerBiometric(): Promise<string> {
  const challenge = crypto.getRandomValues(new Uint8Array(32));
  const userId = crypto.getRandomValues(new Uint8Array(16));
  const cred = (await navigator.credentials.create({
    publicKey: {
      challenge,
      rp: { name: 'Music', id: window.location.hostname },
      user: {
        id: userId,
        name: 'device-owner',
        displayName: 'Device Owner'
      },
      pubKeyCredParams: [
        { type: 'public-key', alg: -7 }, // ES256
        { type: 'public-key', alg: -257 } // RS256
      ],
      authenticatorSelection: {
        authenticatorAttachment: 'platform',
        userVerification: 'required',
        residentKey: 'preferred'
      },
      timeout: 60000
    }
  })) as PublicKeyCredential | null;
  if (!cred?.rawId) throw new Error('Biometric setup cancelled.');
  return bytesToBase64Url(new Uint8Array(cred.rawId));
}

export async function verifyBiometric(credentialIdB64: string): Promise<boolean> {
  const rawId = base64UrlToBytes(credentialIdB64);
  const idBuf = rawId.buffer.slice(rawId.byteOffset, rawId.byteOffset + rawId.byteLength) as ArrayBuffer;
  const challenge = crypto.getRandomValues(new Uint8Array(32));
  const assertion = (await navigator.credentials.get({
    publicKey: {
      challenge,
      rpId: window.location.hostname,
      allowCredentials: [{ id: idBuf, type: 'public-key' }],
      userVerification: 'required',
      timeout: 60000
    }
  })) as PublicKeyCredential | null;
  if (!assertion?.rawId) return false;
  return bytesToBase64Url(new Uint8Array(assertion.rawId)) === credentialIdB64;
}

export function shouldAutoLock(params: {
  lockEnabled: boolean;
  hasPin: boolean;
  autoLockSec: number;
  hiddenAtMs: number | null;
  nowMs: number;
}): boolean {
  if (!params.lockEnabled || !params.hasPin) return false;
  if (params.autoLockSec < 0) return false; // Only on reopen / manual
  if (params.autoLockSec === 0) return true; // Immediately on hide/return
  if (params.hiddenAtMs === null) return false;
  return params.nowMs - params.hiddenAtMs >= params.autoLockSec * 1000;
}
