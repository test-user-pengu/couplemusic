import { describe, expect, it } from 'vitest';
import { parseId3v2 } from './metadata';

function buildTextFrame(id: string, text: string): Uint8Array {
  const payload = new TextEncoder().encode(text);
  const frame = new Uint8Array(10 + 1 + payload.length);
  for (let i = 0; i < 4; i += 1) frame[i] = id.charCodeAt(i);
  const size = 1 + payload.length;
  frame[4] = (size >>> 24) & 0xff;
  frame[5] = (size >>> 16) & 0xff;
  frame[6] = (size >>> 8) & 0xff;
  frame[7] = size & 0xff;
  frame[10] = 3; // UTF-8
  frame.set(payload, 11);
  return frame;
}

describe('parseId3v2', () => {
  it('parses ID3v2.3 title, artist, album frames', () => {
    const f1 = buildTextFrame('TIT2', 'Starlight');
    const f2 = buildTextFrame('TPE1', 'Us');
    const f3 = buildTextFrame('TALB', 'Midnight');
    const tagLen = f1.length + f2.length + f3.length;
    const buf = new Uint8Array(10 + tagLen);
    buf.set([0x49, 0x44, 0x33, 3, 0, 0, 0, 0, (tagLen >> 7) & 0x7f, tagLen & 0x7f], 0);
    buf.set(f1, 10);
    buf.set(f2, 10 + f1.length);
    buf.set(f3, 10 + f1.length + f2.length);

    const parsed = parseId3v2(buf.buffer, 'fallback_song.mp3');
    expect(parsed.title).toBe('Starlight');
    expect(parsed.artist).toBe('Us');
    expect(parsed.album).toBe('Midnight');
  });

  it('falls back to cleaned filename when no ID3 header exists', () => {
    const parsed = parseId3v2(new Uint8Array([1, 2, 3]).buffer, 'our_first_song.flac');
    expect(parsed.title).toBe('our first song');
    expect(parsed.artist).toBe('Unknown artist');
  });
});
