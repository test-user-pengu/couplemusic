import type { P2PMessage } from '../connection/protocol';

export interface BinaryTransport {
  isOpen(): boolean;
  sendBinaryWithBackpressure(data: ArrayBuffer): Promise<boolean>;
}
import {
  checkStorageAvailable,
  idbDelete,
  idbGet,
  idbPut,
  type PartialTransfer
} from '../library/db';
import { hashSha256Hex } from '../security/crypto';

/**
 * Chunked P2P file transfer over WebRTC DataChannel.
 * - 16 KB chunks (safe across Android Chrome SCTP limits)
 * - Backpressure via PeerClient.sendBinaryWithBackpressure
 * - Persists partial chunks in IndexedDB so interrupted transfers resume cleanly
 * - Verifies SHA-256 on completion before marking track available
 */
export const DEFAULT_CHUNK_SIZE = 16 * 1024;
const HEADER_LEN = 68; // 64-byte ASCII SHA-256 hex + 4-byte uint32 chunk index

export interface TransferProgress {
  hash: string;
  direction: 'send' | 'recv';
  receivedChunks: number;
  totalChunks: number;
  percent: number;
}

export function packChunkFrame(hashHex: string, chunkIndex: number, payload: Uint8Array): ArrayBuffer {
  if (hashHex.length !== 64) throw new Error('Expected 64-char SHA-256 hex');
  const out = new Uint8Array(HEADER_LEN + payload.byteLength);
  for (let i = 0; i < 64; i += 1) {
    out[i] = hashHex.charCodeAt(i);
  }
  const view = new DataView(out.buffer);
  view.setUint32(64, chunkIndex, false);
  out.set(payload, HEADER_LEN);
  return out.buffer;
}

export function unpackChunkFrame(buf: ArrayBuffer): { hashHex: string; chunkIndex: number; payload: Uint8Array } | null {
  if (buf.byteLength < HEADER_LEN) return null;
  const bytes = new Uint8Array(buf);
  let hashHex = '';
  for (let i = 0; i < 64; i += 1) {
    hashHex += String.fromCharCode(bytes[i]);
  }
  if (!/^[0-9a-f]{64}$/.test(hashHex)) return null;
  const chunkIndex = new DataView(buf).getUint32(64, false);
  return { hashHex, chunkIndex, payload: bytes.subarray(HEADER_LEN) };
}

export class TransferManager {
  private activeRecv = new Map<string, PartialTransfer>();
  private sending = new Set<string>();
  private recvQueue: Promise<void> = Promise.resolve();

  constructor(
    private readonly getPeer: () => BinaryTransport | null,
    private readonly sendJson: (msg: P2PMessage) => void,
    private readonly onProgress: (p: TransferProgress | null) => void,
    private readonly onComplete: (hash: string, blob: Blob, mime: string) => void,
    private readonly onError: (hash: string, reason: string) => void
  ) {}

  async requestTrack(hash: string): Promise<void> {
    const partial = await idbGet<PartialTransfer>('transfers', hash);
    const startChunk = partial?.receivedChunks ?? 0;
    if (partial) this.activeRecv.set(hash, partial);
    this.sendJson({ type: 'xfer-req', hash, startChunk, chunkSize: DEFAULT_CHUNK_SIZE });
  }

  async handleRequest(hash: string, startChunk: number, chunkSize: number): Promise<void> {
    if (this.sending.has(hash)) return;
    const blob = await idbGet<Blob>('audioBlobs', hash);
    if (!blob) {
      this.sendJson({ type: 'xfer-err', hash, reason: 'File not found on partner phone.' });
      return;
    }
    const peer = this.getPeer();
    if (!peer || !peer.isOpen()) return;

    const safeChunk = Math.min(Math.max(4096, chunkSize), 32 * 1024);
    const totalChunks = Math.ceil(blob.size / safeChunk);
    this.sendJson({
      type: 'xfer-meta',
      hash,
      totalSize: blob.size,
      chunkSize: safeChunk,
      mime: blob.type || 'audio/mpeg',
      totalChunks
    });

    this.sending.add(hash);
    try {
      for (let idx = Math.max(0, startChunk); idx < totalChunks; idx += 1) {
        if (!peer.isOpen()) return;
        const slice = blob.slice(idx * safeChunk, Math.min(blob.size, (idx + 1) * safeChunk));
        const bytes = new Uint8Array(await slice.arrayBuffer());
        const ok = await peer.sendBinaryWithBackpressure(packChunkFrame(hash, idx, bytes));
        if (!ok) return;
        if (idx % 4 === 0 || idx === totalChunks - 1) {
          this.onProgress({
            hash,
            direction: 'send',
            receivedChunks: idx + 1,
            totalChunks,
            percent: Math.round(((idx + 1) / totalChunks) * 100)
          });
        }
      }
      this.sendJson({ type: 'xfer-done', hash });
      this.onProgress(null);
    } finally {
      this.sending.delete(hash);
    }
  }

  handleMeta(hash: string, totalSize: number, chunkSize: number, mime: string): Promise<void> {
    this.recvQueue = this.recvQueue.then(() => this.handleMetaInternal(hash, totalSize, chunkSize, mime));
    return this.recvQueue;
  }

  private async handleMetaInternal(hash: string, totalSize: number, chunkSize: number, mime: string): Promise<void> {
    const space = await checkStorageAvailable(totalSize);
    if (!space.ok) {
      this.onError(hash, 'Low browser storage. Free up space and retry.');
      return;
    }
    const existing = await idbGet<PartialTransfer>('transfers', hash);
    const next: PartialTransfer = existing && existing.totalSize === totalSize && existing.chunkSize === chunkSize
      ? existing
      : { hash, totalSize, chunkSize, mime, receivedChunks: 0, updatedAt: Date.now() };
    this.activeRecv.set(hash, next);
    await idbPut('transfers', hash, next);
  }

  handleChunk(buf: ArrayBuffer): Promise<void> {
    this.recvQueue = this.recvQueue.then(() => this.handleChunkInternal(buf));
    return this.recvQueue;
  }

  private async handleChunkInternal(buf: ArrayBuffer): Promise<void> {
    const frame = unpackChunkFrame(buf);
    if (!frame) return;
    const meta = this.activeRecv.get(frame.hashHex) ?? (await idbGet<PartialTransfer>('transfers', frame.hashHex));
    if (!meta) return;

    await idbPut('transferChunks', `${frame.hashHex}:${frame.chunkIndex}`, frame.payload);
    const totalChunks = Math.ceil(meta.totalSize / meta.chunkSize);
    const updated: PartialTransfer = {
      ...meta,
      receivedChunks: Math.max(meta.receivedChunks, frame.chunkIndex + 1),
      updatedAt: Date.now()
    };
    this.activeRecv.set(frame.hashHex, updated);
    if (frame.chunkIndex % 4 === 0 || updated.receivedChunks >= totalChunks) {
      await idbPut('transfers', frame.hashHex, updated);
      this.onProgress({
        hash: frame.hashHex,
        direction: 'recv',
        receivedChunks: updated.receivedChunks,
        totalChunks,
        percent: Math.round((updated.receivedChunks / totalChunks) * 100)
      });
    }
  }

  handleDone(hash: string): Promise<void> {
    this.recvQueue = this.recvQueue.then(() => this.handleDoneInternal(hash));
    return this.recvQueue;
  }

  private async handleDoneInternal(hash: string): Promise<void> {
    const meta = this.activeRecv.get(hash) ?? (await idbGet<PartialTransfer>('transfers', hash));
    if (!meta) return;
    const totalChunks = Math.ceil(meta.totalSize / meta.chunkSize);
    const parts: BlobPart[] = [];
    for (let i = 0; i < totalChunks; i += 1) {
      const chunk = await idbGet<Uint8Array>('transferChunks', `${hash}:${i}`);
      if (!chunk) {
        // Missing chunk — leave partial state so next request resumes cleanly.
        this.onError(hash, `Transfer incomplete (missing chunk ${i}). Retry to resume.`);
        return;
      }
      parts.push(chunk.buffer.slice(chunk.byteOffset, chunk.byteOffset + chunk.byteLength) as ArrayBuffer);
    }

    const blob = new Blob(parts, { type: meta.mime || 'audio/mpeg' });
    const actualHash = await hashSha256Hex(await blob.arrayBuffer());
    await this.cleanupPartial(hash, totalChunks);

    if (actualHash !== hash) {
      this.onError(hash, 'SHA-256 hash mismatch (corrupt transfer). Please retry.');
      return;
    }

    await idbPut('audioBlobs', hash, blob);
    this.onProgress(null);
    this.onComplete(hash, blob, meta.mime);
  }

  private async cleanupPartial(hash: string, totalChunks: number): Promise<void> {
    this.activeRecv.delete(hash);
    await idbDelete('transfers', hash);
    await Promise.all(
      Array.from({ length: totalChunks }, (_, i) => idbDelete('transferChunks', `${hash}:${i}`))
    );
  }
}
