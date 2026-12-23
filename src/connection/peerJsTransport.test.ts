import { describe, expect, it } from 'vitest';
import { parseIceServersPayload } from './peerClient';
import { normalizeRoomCode, peerIdForRoom } from './peerJsTransport';

describe('peerJsTransport helpers', () => {
  it('extracts room code from invite link, QR prefix, or raw input', () => {
    expect(normalizeRoomCode('https://example.app/?join=k7m2p9')).toBe('K7M2P9');
    expect(normalizeRoomCode('CM:abc123')).toBe('ABC123');
    expect(normalizeRoomCode('  a1-b2-c3  ')).toBe('A1B2C3');
    expect(peerIdForRoom('k7m2p9')).toBe('couplemusic-v1-K7M2P9-A');
  });

  it('parses TURN credentials in array, wrapped, and single-object formats', () => {
    const arr = [{ urls: 'turn:global.relay.metered.ca:443', username: 'u', credential: 'p' }];
    expect(parseIceServersPayload(arr)).toEqual(arr);
    expect(parseIceServersPayload({ iceServers: arr })).toEqual(arr);
    expect(parseIceServersPayload(arr[0])).toEqual(arr);
    expect(parseIceServersPayload({ bad: true })).toEqual([]);
  });
});
