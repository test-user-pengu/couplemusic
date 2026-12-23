export interface StoredTrack {
  name: string;
  type: string;
  blob: Blob;
  hash: string;
  size: number;
}

const DB_NAME = 'couple-music-db';
const DB_VERSION = 1;
const STORE_NAME = 'tracks';
const CURRENT_KEY = 'stage1-current';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB open failed'));
  });
}

export async function hashBlobSha256(blob: Blob): Promise<string> {
  const buf = await blob.arrayBuffer();
  const digest = await crypto.subtle.digest('SHA-256', buf);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function saveStage1Track(track: StoredTrack): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(track, CURRENT_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to save track'));
  });
  db.close();
}

export async function loadStage1Track(): Promise<StoredTrack | null> {
  const db = await openDb();
  const result = await new Promise<StoredTrack | null>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(CURRENT_KEY);
    req.onsuccess = () => resolve((req.result as StoredTrack | undefined) ?? null);
    req.onerror = () => reject(req.error ?? new Error('Failed to load track'));
  });
  db.close();
  return result;
}
