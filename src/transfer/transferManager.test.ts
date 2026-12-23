import { describe, expect, it } from 'vitest';
import { packChunkFrame, unpackChunkFrame } from './transferManager';

describe('transferManager chunk framing', () => {
  it('packs and unpacks binary chunk frames cleanly', () => {
    const hash = 'a'.repeat(64);
    const payload = new Uint8Array([1, 2, 3, 4, 250]);
    const packed = packChunkFrame(hash, 42, payload);
    const unpacked = unpackChunkFrame(packed);
    expect(unpacked).not.toBeNull();
    expect(unpacked?.hashHex).toBe(hash);
    expect(unpacked?.chunkIndex).toBe(42);
    expect(Array.from(unpacked?.payload ?? [])).toEqual([1, 2, 3, 4, 250]);
  });

  it('rejects truncated or malformed frames', () => {
    expect(unpackChunkFrame(new ArrayBuffer(10))).toBeNull();
  });
});
