import { describe, expect, it } from 'vitest';
import type { TrackMeta } from './db';
import { findSafeDuplicates, isStrictDuplicate } from './dedupe';

function mk(
  hash: string,
  title: string,
  artist: string,
  durationSec: number,
  extra: Partial<TrackMeta> = {}
): TrackMeta {
  return {
    hash,
    title,
    artist,
    album: '',
    durationSec,
    size: 3_000_000,
    mime: 'audio/mpeg',
    addedBy: 'you',
    hasLocalBlob: true,
    partnerHas: false,
    addedAt: 1,
    ...extra
  };
}

describe('safe duplicate detection', () => {
  it('merges exact same song (title + artist + ±2s duration) and keeps highest quality copy', () => {
    const a = mk('h1', 'Tum Hi Ho', 'Arijit Singh', 262, { size: 3_000_000 });
    const b = mk('h2', 'tum hi ho!', 'Arijit Singh', 263, {
      size: 6_000_000,
      coverDataUrl: 'data:image/jpeg;base64,abc'
    });
    const groups = findSafeDuplicates([a, b]);
    expect(groups).toHaveLength(1);
    expect(groups[0].keep.hash).toBe('h2');
    expect(groups[0].remove.map((r) => r.hash)).toEqual(['h1']);
  });

  it('never treats different songs by the same artist or remixes as duplicates', () => {
    const s1 = mk('h1', 'Tum Hi Ho', 'Arijit Singh', 262);
    const s2 = mk('h2', 'Channa Mereya', 'Arijit Singh', 289);
    const s3 = mk('h3', 'Tum Hi Ho (Remix)', 'Arijit Singh', 262);
    const s4 = mk('h4', 'Tum Hi Ho', 'Arijit Singh', 210); // different edit length
    expect(findSafeDuplicates([s1, s2, s3, s4])).toHaveLength(0);
  });

  it('protects untitled songs and unknown-artist songs without matching duration', () => {
    expect(
      isStrictDuplicate(
        { title: 'Untitled', artist: 'Arijit Singh', durationSec: 200 },
        { title: 'Untitled', artist: 'Arijit Singh', durationSec: 200 }
      )
    ).toBe(false);
    expect(
      isStrictDuplicate(
        { title: 'Track 1', artist: 'Unknown artist', durationSec: 0 },
        { title: 'Track 1', artist: 'Unknown artist', durationSec: 0 }
      )
    ).toBe(false);
  });
});
