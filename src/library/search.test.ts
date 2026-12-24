import { describe, expect, it } from 'vitest';
import type { TrackMeta } from './db';
import { fuzzySearchTracks } from './search';

function mkTrack(hash: string, title: string, artist: string, album = ''): TrackMeta {
  return {
    hash,
    title,
    artist,
    album,
    durationSec: 180,
    size: 3_000_000,
    mime: 'audio/mpeg',
    addedBy: 'you',
    hasLocalBlob: true,
    partnerHas: true,
    addedAt: 1
  };
}

describe('fuzzySearchTracks', () => {
  const sample = [
    mkTrack('1', 'Starlight Symphony', 'Arijit Singh', 'Midnight'),
    mkTrack('2', 'Tum Hi Ho', 'Arijit Singh', 'Aashiqui 2'),
    mkTrack('3', 'Perfect', 'Ed Sheeran', 'Divide'),
    mkTrack('4', 'Blinding Lights', 'The Weeknd', 'After Hours')
  ];

  it('matches case-insensitively, partially, and out of order', () => {
    expect(fuzzySearchTracks(sample, 'STAR')[0]?.hash).toBe('1');
    expect(fuzzySearchTracks(sample, 'lights blind')[0]?.hash).toBe('4');
    expect(fuzzySearchTracks(sample, 'DIV')[0]?.hash).toBe('3');
  });

  it('tolerates spelling errors and typos', () => {
    expect(fuzzySearchTracks(sample, 'strlight')[0]?.hash).toBe('1');
    expect(fuzzySearchTracks(sample, 'arjit')[0]?.artist).toBe('Arijit Singh');
    expect(fuzzySearchTracks(sample, 'prfct')[0]?.hash).toBe('3');
  });

  it('returns all tracks on empty query and empty when no match', () => {
    expect(fuzzySearchTracks(sample, '   ')).toHaveLength(4);
    expect(fuzzySearchTracks(sample, 'zzzzqqqq')).toHaveLength(0);
  });
});
