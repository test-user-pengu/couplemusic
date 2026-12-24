import JSZip from 'jszip';

export interface UnpackedSticker {
  name: string;
  mime: string;
  blob: Blob;
}

export interface UnpackedStickerPack {
  packName: string;
  items: UnpackedSticker[];
}

const IMAGE_EXT_MIME: Record<string, string> = {
  webp: 'image/webp',
  png: 'image/png',
  gif: 'image/gif',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg'
};

function cleanPackName(fileName: string): string {
  return fileName
    .replace(/\.(wastickers|zip)$/i, '')
    .replace(/[_-]+/g, ' ')
    .trim() || 'Imported Pack';
}

/**
 * Unpacks a WhatsApp `.wastickers` (renamed ZIP) or `.zip` sticker pack entirely
 * in browser memory. Nothing is uploaded anywhere.
 */
export async function unpackStickerArchive(file: File | Blob, fileName: string): Promise<UnpackedStickerPack> {
  const zip = await JSZip.loadAsync(await file.arrayBuffer());

  let packName = '';
  const titleEntry = Object.values(zip.files).find(
    (entry) => !entry.dir && /(^|\/)title\.txt$/i.test(entry.name)
  );
  if (titleEntry) {
    packName = (await titleEntry.async('string')).trim().slice(0, 48);
  }
  if (!packName) packName = cleanPackName(fileName);

  const items: UnpackedSticker[] = [];
  const entries = Object.values(zip.files)
    .filter((entry) => !entry.dir)
    .sort((a, b) => a.name.localeCompare(b.name));

  for (const entry of entries) {
    const baseName = entry.name.split('/').pop() ?? entry.name;
    // Skip macOS junk and WhatsApp pack tray icon.
    if (baseName.startsWith('.') || entry.name.includes('__MACOSX/')) continue;
    if (/^tray\.(png|webp|jpg|jpeg)$/i.test(baseName)) continue;

    const ext = baseName.split('.').pop()?.toLowerCase() ?? '';
    const mime = IMAGE_EXT_MIME[ext];
    if (!mime) continue;

    const bytes = await entry.async('uint8array');
    if (bytes.byteLength === 0 || bytes.byteLength > 2 * 1024 * 1024) continue;
    const ab = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    items.push({
      name: baseName.replace(/\.[^.]+$/, ''),
      mime,
      blob: new Blob([ab], { type: mime })
    });
  }

  return { packName, items };
}
