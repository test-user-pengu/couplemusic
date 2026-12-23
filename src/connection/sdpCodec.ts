export interface SdpPayload {
  isOffer: boolean;
  sdp: string;
}

const PREFIX_OFFER = 'O:';
const PREFIX_ANSWER = 'A:';

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(input: string): Uint8Array {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function encodeSdpToken(isOffer: boolean, sdp: string): string {
  const prefix = isOffer ? PREFIX_OFFER : PREFIX_ANSWER;
  const bytes = new TextEncoder().encode(prefix + sdp);
  return bytesToBase64Url(bytes);
}

export function decodeSdpToken(token: string): SdpPayload {
  const cleaned = token.trim().replace(/\s+/g, '');
  if (!cleaned) {
    throw new Error('Empty code');
  }
  const bytes = base64UrlToBytes(cleaned);
  const raw = new TextDecoder().decode(bytes);
  if (raw.startsWith(PREFIX_OFFER)) {
    return { isOffer: true, sdp: raw.slice(PREFIX_OFFER.length) };
  }
  if (raw.startsWith(PREFIX_ANSWER)) {
    return { isOffer: false, sdp: raw.slice(PREFIX_ANSWER.length) };
  }
  throw new Error('Invalid code prefix');
}
