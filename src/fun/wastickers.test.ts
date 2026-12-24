import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { unpackStickerArchive } from './wastickers';

describe('unpackStickerArchive', () => {
  it('unpacks title.txt and sticker images while skipping tray and metadata', async () => {
    const zip = new JSZip();
    zip.file('title.txt', 'Cute Pack');
    zip.file('01_kiss.webp', new Uint8Array([1, 2, 3, 4]));
    zip.file('02_hug.png', new Uint8Array([5, 6, 7]));
    zip.file('tray.png', new Uint8Array([9, 9]));
    zip.file('__MACOSX/._01_kiss.webp', new Uint8Array([1]));
    zip.file('notes.txt', 'ignore');

    const buf = await zip.generateAsync({ type: 'uint8array' });
    const blob = new Blob([buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer]);

    const result = await unpackStickerArchive(blob, 'fallback.wastickers');
    expect(result.packName).toBe('Cute Pack');
    expect(result.items.map((i) => i.name)).toEqual(['01_kiss', '02_hug']);
    expect(result.items[0]?.mime).toBe('image/webp');
  });

  it('falls back to filename when title.txt is missing', async () => {
    const zip = new JSZip();
    zip.file('wink.gif', new Uint8Array([1, 2, 3]));
    const buf = await zip.generateAsync({ type: 'uint8array' });
    const blob = new Blob([buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer]);

    const result = await unpackStickerArchive(blob, 'my_love_pack.wastickers');
    expect(result.packName).toBe('my love pack');
    expect(result.items).toHaveLength(1);
  });
});
