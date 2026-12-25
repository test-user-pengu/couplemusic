export interface ParsedTags {
  title: string;
  artist: string;
  album: string;
  coverDataUrl?: string;
}

function cleanFileName(fileName: string): string {
  return fileName.replace(/\.(mp3|m4a|flac|aac|ogg|wav)$/i, '').replace(/[_]+/g, ' ').trim();
}

function readSynchsafeInt(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] & 0x7f) << 21) |
    ((bytes[offset + 1] & 0x7f) << 14) |
    ((bytes[offset + 2] & 0x7f) << 7) |
    (bytes[offset + 3] & 0x7f)
  );
}

function readUint32BE(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] << 24) >>> 0) +
    (bytes[offset + 1] << 16) +
    (bytes[offset + 2] << 8) +
    bytes[offset + 3]
  );
}

function decodeId3Text(frame: Uint8Array): string {
  if (frame.length < 2) return '';
  const encoding = frame[0];
  const payload = frame.subarray(1);
  let decoder: TextDecoder;
  if (encoding === 1) decoder = new TextDecoder('utf-16');
  else if (encoding === 2) decoder = new TextDecoder('utf-16be');
  else if (encoding === 3) decoder = new TextDecoder('utf-8');
  else decoder = new TextDecoder('iso-8859-1');
  return decoder.decode(payload).replace(/\0+$/g, '').trim();
}

function bytesToDataUrl(bytes: Uint8Array, mime: string): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return `data:${mime};base64,${btoa(binary)}`;
}

/**
 * Lightweight pure-TS ID3v2.3/2.4 parser for MP3 tags + album art (falls back to filename).
 */
export function parseId3v2(buffer: ArrayBuffer, fileName: string): ParsedTags {
  const fallback: ParsedTags = {
    title: cleanFileName(fileName) || 'Untitled',
    artist: 'Unknown artist',
    album: ''
  };
  const bytes = new Uint8Array(buffer);
  if (bytes.length < 10 || bytes[0] !== 0x49 || bytes[1] !== 0x44 || bytes[2] !== 0x33) {
    return fallback;
  }
  const version = bytes[3];
  const tagSize = Math.min(bytes.length, 10 + readSynchsafeInt(bytes, 6));
  let offset = 10;

  let title = '';
  let artist = '';
  let album = '';
  let coverDataUrl: string | undefined;

  while (offset + 10 <= tagSize) {
    const id = String.fromCharCode(
      bytes[offset],
      bytes[offset + 1],
      bytes[offset + 2],
      bytes[offset + 3]
    );
    if (!/^[A-Z0-9]{4}$/.test(id)) break;
    const size = version === 4 ? readSynchsafeInt(bytes, offset + 4) : readUint32BE(bytes, offset + 4);
    if (size <= 0 || offset + 10 + size > tagSize) break;
    const frame = bytes.subarray(offset + 10, offset + 10 + size);
    offset += 10 + size;

    if (id === 'TIT2') title = decodeId3Text(frame);
    else if (id === 'TPE1') artist = decodeId3Text(frame);
    else if (id === 'TALB') album = decodeId3Text(frame);
    else if (id === 'APIC' && !coverDataUrl && frame.length > 4) {
      const enc = frame[0];
      let p = 1;
      while (p < frame.length && frame[p] !== 0) p += 1;
      const mime = new TextDecoder('iso-8859-1').decode(frame.subarray(1, p)) || 'image/jpeg';
      p += 2; // null + picture type
      if (enc === 1 || enc === 2) {
        while (p + 1 < frame.length && !(frame[p] === 0 && frame[p + 1] === 0)) p += 2;
        p += 2;
      } else {
        while (p < frame.length && frame[p] !== 0) p += 1;
        p += 1;
      }
      if (p < frame.length && frame.length - p <= 512 * 1024) {
        coverDataUrl = bytesToDataUrl(frame.subarray(p), mime);
      }
    }
  }

  return {
    title: title || fallback.title,
    artist: artist || fallback.artist,
    album,
    coverDataUrl
  };
}

export async function probeAudioDuration(blob: Blob): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const audio = new Audio();
    audio.preload = 'metadata';
    let settled = false;
    const done = (dur: number) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      audio.onloadedmetadata = null;
      audio.onerror = null;
      URL.revokeObjectURL(url);
      resolve(Number.isFinite(dur) ? dur : 0);
    };
    const timer = window.setTimeout(() => done(0), 2500);
    audio.onloadedmetadata = () => done(audio.duration);
    audio.onerror = () => done(0);
    audio.src = url;
  });
}
