import { describe, expect, it } from 'vitest';
import {
  addToPlaylist,
  emptyPlaylist,
  moveInPlaylist,
  nextPlaylistIndex,
  playNextInPlaylist,
  prevPlaylistIndex,
  removeFromPlaylist
} from './playlist';

describe('playlist', () => {
  it('adds, reorders, and removes tracks while tracking currentIndex', () => {
    let pl = emptyPlaylist();
    pl = addToPlaylist(pl, 'a');
    pl = addToPlaylist(pl, 'b');
    pl = addToPlaylist(pl, 'c');
    expect(pl.currentIndex).toBe(0);

    pl = moveInPlaylist(pl, 0, 2);
    expect(pl.trackHashes).toEqual(['b', 'c', 'a']);
    expect(pl.currentIndex).toBe(2);

    pl = removeFromPlaylist(pl, 0);
    expect(pl.trackHashes).toEqual(['c', 'a']);
    expect(pl.currentIndex).toBe(1);
  });

  it('handles repeat and shuffle navigation', () => {
    const pl = { ...emptyPlaylist(), trackHashes: ['a', 'b', 'c'], currentIndex: 2 };
    expect(nextPlaylistIndex(pl)).toBe(-1);
    expect(nextPlaylistIndex({ ...pl, repeat: 'all' })).toBe(0);
    expect(nextPlaylistIndex({ ...pl, repeat: 'one' })).toBe(2);
    expect(nextPlaylistIndex({ ...pl, shuffle: true }, 0.9)).not.toBe(2);
    expect(prevPlaylistIndex({ ...pl, currentIndex: 0, repeat: 'all' })).toBe(2);
  });

  it('inserts track immediately after currentIndex on playNextInPlaylist', () => {
    let pl = emptyPlaylist();
    pl = playNextInPlaylist(pl, 'x');
    expect(pl.trackHashes).toEqual(['x']);
    expect(pl.currentIndex).toBe(0);
    pl = addToPlaylist(pl, 'y');
    pl = playNextInPlaylist(pl, 'z');
    expect(pl.trackHashes).toEqual(['x', 'z', 'y']);
  });
});
