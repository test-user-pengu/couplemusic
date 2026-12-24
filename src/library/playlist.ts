import type { PlaylistState } from './db';

export type RepeatMode = 'off' | 'all' | 'one';

export function emptyPlaylist(): PlaylistState {
  return {
    id: 'shared',
    trackHashes: [],
    currentIndex: -1,
    shuffle: false,
    repeat: 'off',
    updatedAt: 0,
    seq: 0
  };
}

export function addToPlaylist(pl: PlaylistState, hash: string, now = Date.now()): PlaylistState {
  const next = [...pl.trackHashes, hash];
  return {
    ...pl,
    trackHashes: next,
    currentIndex: pl.currentIndex < 0 ? 0 : pl.currentIndex,
    updatedAt: now,
    seq: pl.seq + 1
  };
}

/**
 * Inserts a track immediately after the currently playing song (Play Next).
 */
export function playNextInPlaylist(pl: PlaylistState, hash: string, now = Date.now()): PlaylistState {
  const insertAt = pl.trackHashes.length === 0 ? 0 : Math.max(0, pl.currentIndex + 1);
  const next = [...pl.trackHashes];
  next.splice(insertAt, 0, hash);
  return {
    ...pl,
    trackHashes: next,
    currentIndex: pl.currentIndex < 0 ? 0 : pl.currentIndex,
    updatedAt: now,
    seq: pl.seq + 1
  };
}

export function removeFromPlaylist(pl: PlaylistState, index: number, now = Date.now()): PlaylistState {
  if (index < 0 || index >= pl.trackHashes.length) return pl;
  const next = pl.trackHashes.filter((_, i) => i !== index);
  let cur = pl.currentIndex;
  if (next.length === 0) cur = -1;
  else if (index < cur) cur -= 1;
  else if (cur >= next.length) cur = next.length - 1;
  return { ...pl, trackHashes: next, currentIndex: cur, updatedAt: now, seq: pl.seq + 1 };
}

export function moveInPlaylist(
  pl: PlaylistState,
  from: number,
  to: number,
  now = Date.now()
): PlaylistState {
  if (from === to || from < 0 || to < 0 || from >= pl.trackHashes.length || to >= pl.trackHashes.length) {
    return pl;
  }
  const next = [...pl.trackHashes];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  let cur = pl.currentIndex;
  if (cur === from) cur = to;
  else if (from < cur && to >= cur) cur -= 1;
  else if (from > cur && to <= cur) cur += 1;
  return { ...pl, trackHashes: next, currentIndex: cur, updatedAt: now, seq: pl.seq + 1 };
}

export function nextPlaylistIndex(pl: PlaylistState, randomVal = Math.random()): number {
  const len = pl.trackHashes.length;
  if (len === 0) return -1;
  if (pl.repeat === 'one' && pl.currentIndex >= 0) return pl.currentIndex;
  if (pl.shuffle && len > 1) {
    let pick = Math.floor(randomVal * len);
    if (pick === pl.currentIndex) pick = (pick + 1) % len;
    return pick;
  }
  const candidate = pl.currentIndex + 1;
  if (candidate < len) return candidate;
  return pl.repeat === 'all' ? 0 : -1;
}

export function prevPlaylistIndex(pl: PlaylistState): number {
  const len = pl.trackHashes.length;
  if (len === 0) return -1;
  if (pl.currentIndex <= 0) {
    return pl.repeat === 'all' ? len - 1 : 0;
  }
  return pl.currentIndex - 1;
}
