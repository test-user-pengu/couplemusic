/**
 * Web Crypto helpers:
 * - Non-extractable ECDH P-256 identity keypair stored in IndexedDB
 * - AES-GCM-256 key derivation (for E2E P2P payloads & local encryption at rest)
 * - Deterministic 6-group safety code for MITM verification
 * - WebRTC SDP DTLS fingerprint extraction
 * - Salted PBKDF2 PIN hash (never stores plaintext PIN)
 * - Image EXIF/metadata stripping via canvas re-encode
 */

export interface SafetyIdentity {
  publicKeyJwk: JsonWebKey;
  privateKey: CryptoKey;
}

const ECDH_PARAMS: EcKeyGenParams = { name: 'ECDH', namedCurve: 'P-256' };

export async function generateIdentityKeyPair(): Promise<SafetyIdentity> {
  const pair = await crypto.subtle.generateKey(ECDH_PARAMS, false, ['deriveKey', 'deriveBits']);
  const publicKeyJwk = await crypto.subtle.exportKey('jwk', pair.publicKey);
  return { publicKeyJwk, privateKey: pair.privateKey };
}

export async function generateLocalStorageKey(): Promise<CryptoKey> {
  return crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export async function importPeerPublicKey(jwk: JsonWebKey): Promise<CryptoKey> {
  return crypto.subtle.importKey('jwk', jwk, ECDH_PARAMS, true, []);
}

export async function deriveSharedAesKey(
  localPrivateKey: CryptoKey,
  peerPublicKeyJwk: JsonWebKey
): Promise<CryptoKey> {
  const peerPub = await importPeerPublicKey(peerPublicKeyJwk);
  return crypto.subtle.deriveKey(
    { name: 'ECDH', public: peerPub },
    localPrivateKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function toArrayBuffer(view: Uint8Array): ArrayBuffer {
  return view.buffer.slice(view.byteOffset, view.byteOffset + view.byteLength) as ArrayBuffer;
}

export interface EncryptedBox {
  iv: string;
  ct: string;
}

export async function encryptBytes(key: CryptoKey, data: Uint8Array): Promise<EncryptedBox> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ctBuf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, toArrayBuffer(data));
  return { iv: bytesToBase64(iv), ct: bytesToBase64(new Uint8Array(ctBuf)) };
}

export async function decryptBytes(key: CryptoKey, box: EncryptedBox): Promise<Uint8Array> {
  const iv = base64ToBytes(box.iv);
  const ct = base64ToBytes(box.ct);
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: toArrayBuffer(iv) }, key, toArrayBuffer(ct));
  return new Uint8Array(pt);
}

export async function encryptText(key: CryptoKey, text: string): Promise<EncryptedBox> {
  return encryptBytes(key, new TextEncoder().encode(text));
}

export async function decryptText(key: CryptoKey, box: EncryptedBox): Promise<string> {
  const bytes = await decryptBytes(key, box);
  return new TextDecoder().decode(bytes);
}

export async function hashSha256Hex(buffer: ArrayBuffer | Uint8Array): Promise<string> {
  const ab = buffer instanceof Uint8Array ? toArrayBuffer(buffer) : buffer;
  const digest = await crypto.subtle.digest('SHA-256', ab);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function computeSafetyCode(
  jwkA: JsonWebKey,
  jwkB: JsonWebKey,
  extra = ''
): Promise<string> {
  const canon = (j: JsonWebKey) => `${j.kty ?? ''}:${j.crv ?? ''}:${j.x ?? ''}:${j.y ?? ''}`;
  const parts = [canon(jwkA), canon(jwkB)].sort();
  const material = `${parts[0]}|${parts[1]}|${extra}`;
  const hex = await hashSha256Hex(new TextEncoder().encode(material));
  // Produce 6 easy-to-compare 4-digit groups from SHA-256 digest.
  const groups: string[] = [];
  for (let i = 0; i < 6; i += 1) {
    const num = parseInt(hex.slice(i * 4, i * 4 + 4), 16) % 10000;
    groups.push(String(num).padStart(4, '0'));
  }
  return groups.join(' ');
}

export function extractSdpFingerprint(sdp: string): string | null {
  const match = sdp.match(/^a=fingerprint:(\S+\s+[0-9A-Fa-f:]+)\s*$/m);
  return match ? match[1].toUpperCase() : null;
}

export async function hashPinWithSalt(pin: string, saltB64?: string): Promise<{ hash: string; salt: string }> {
  const salt = saltB64 ? base64ToBytes(saltB64) : crypto.getRandomValues(new Uint8Array(16));
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(pin),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: toArrayBuffer(salt), iterations: 120_000, hash: 'SHA-256' },
    keyMaterial,
    256
  );
  return { hash: bytesToBase64(new Uint8Array(bits)), salt: bytesToBase64(salt) };
}

export async function verifyPin(pin: string, storedHash: string, saltB64: string): Promise<boolean> {
  const derived = await hashPinWithSalt(pin, saltB64);
  if (derived.hash.length !== storedHash.length) return false;
  let diff = 0;
  for (let i = 0; i < derived.hash.length; i += 1) {
    diff |= derived.hash.charCodeAt(i) ^ storedHash.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * Strips EXIF/GPS metadata from static images by drawing onto a canvas and re-encoding as WebP/PNG.
 * Keeps animated GIF blobs untouched so animation frames aren't lost (still stored strictly in IndexedDB).
 */
export async function stripImageMetadata(file: File): Promise<{ blob: Blob; mime: string }> {
  if (file.type === 'image/gif') {
    return { blob: file, mime: 'image/gif' };
  }
  const bitmap = await createImageBitmap(file);
  const maxDim = 640;
  const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Image encode failed'))),
      'image/webp',
      0.86
    );
  });
  return { blob, mime: 'image/webp' };
}
