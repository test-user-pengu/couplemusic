import type { EncryptedBox } from '../security/crypto';

export type AddedBy = 'you' | 'partner' | 'both';

export interface TrackMeta {
  hash: string;
  title: string;
  artist: string;
  album: string;
  durationSec: number;
  size: number;
  mime: string;
  coverDataUrl?: string;
  addedBy: AddedBy;
  hasLocalBlob: boolean;
  partnerHas: boolean;
  dedication?: string;
  addedAt: number;
}

export interface PartialTransfer {
  hash: string;
  totalSize: number;
  chunkSize: number;
  mime: string;
  receivedChunks: number;
  updatedAt: number;
}

export interface SecretMessageRecord {
  id: string;
  from: 'you' | 'partner';
  box: EncryptedBox;
  createdAt: number;
}

export interface MemoryRecord {
  id: string;
  date: string;
  box: EncryptedBox;
  createdAt: number;
}

export interface StickerRecord {
  id: string;
  name: string;
  pack?: string;
  mime: string;
  blob: Blob;
  adult: boolean;
  encrypted?: EncryptedBox;
  from: 'you' | 'partner';
  createdAt: number;
}

export interface PlaylistState {
  id: 'shared';
  trackHashes: string[];
  currentIndex: number;
  shuffle: boolean;
  repeat: 'off' | 'all' | 'one';
  updatedAt: number;
  seq: number;
}

const DB_NAME = 'couple-music-db';
const DB_VERSION = 2;

const STORES = [
  'tracks',
  'audioBlobs',
  'transfers',
  'transferChunks',
  'playlist',
  'secrets',
  'memories',
  'stickers',
  'kv',
  'cryptoKeys'
] as const;

export type StoreName = (typeof STORES)[number];

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const name of STORES) {
        if (!db.objectStoreNames.contains(name)) {
          db.createObjectStore(name);
        }
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB open failed'));
  });
  return dbPromise;
}

export async function idbGet<T>(store: StoreName, key: IDBValidKey): Promise<T | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readonly');
    const req = tx.objectStore(store).get(key);
    req.onsuccess = () => resolve((req.result as T | undefined) ?? null);
    req.onerror = () => reject(req.error ?? new Error(`IDB get failed: ${store}`));
  });
}

export async function idbPut<T>(store: StoreName, key: IDBValidKey, value: T): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error(`IDB put failed: ${store}`));
  });
}

export async function idbDelete(store: StoreName, key: IDBValidKey): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error(`IDB delete failed: ${store}`));
  });
}

export async function idbGetAll<T>(store: StoreName): Promise<T[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readonly');
    const req = tx.objectStore(store).getAll();
    req.onsuccess = () => resolve((req.result as T[]) ?? []);
    req.onerror = () => reject(req.error ?? new Error(`IDB getAll failed: ${store}`));
  });
}

export async function idbClear(store: StoreName): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error(`IDB clear failed: ${store}`));
  });
}

export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (!navigator.storage?.persist) return false;
    if (await navigator.storage.persisted?.()) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

export async function checkStorageAvailable(requiredBytes: number): Promise<{ ok: boolean; freeBytes: number | null }> {
  if (!navigator.storage?.estimate) {
    return { ok: true, freeBytes: null };
  }
  const est = await navigator.storage.estimate();
  if (typeof est.quota !== 'number' || typeof est.usage !== 'number') {
    return { ok: true, freeBytes: null };
  }
  const freeBytes = Math.max(0, est.quota - est.usage);
  return { ok: freeBytes > requiredBytes + 5 * 1024 * 1024, freeBytes };
}
