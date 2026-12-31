import type { TrackMeta } from './db';

function normalizeKeyPart(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Returns a strict duplicate signature ONLY when a song has a meaningful title.
 * Never groups different songs by the same artist, and keeps version words
 * (remix, slowed, lofi, live, acoustic, pt 2, etc.) intact.
 */
export function buildStrictSongKey(
  title: string,
  artist: string
): string | null {
  const normTitle = normalizeKeyPart(title);
  if (!normTitle || normTitle === 'untitled' || normTitle.length < 2) {
    return null;
  }
  const normArtist = normalizeKeyPart(artist);
  const artistKey =
    normArtist && normArtist !== 'unknown artist' && normArtist !== 'unknown'
      ? normArtist
      : '';
  return `${normTitle}||${artistKey}`;
}

export function isStrictDuplicate(
  a: { title: string; artist: string; durationSec: number },
  b: { title: string; artist: string; durationSec: number }
): boolean {
  const ka = buildStrictSongKey(a.title, a.artist);
  const kb = buildStrictSongKey(b.title, b.artist);
  if (!ka || !kb || ka !== kb) return false;
  // Require duration within ±2s when both durations are known so different edits/versions stay safe.
  if (a.durationSec > 0 && b.durationSec > 0) {
    return Math.abs(a.durationSec - b.durationSec) <= 2;
  }
  // If either duration is unknown, only consider duplicate if BOTH have a known non-empty artist.
  const [, artistA] = ka.split('||');
  return Boolean(artistA);
}

function qualityScore(t: TrackMeta): number {
  let score = 0;
  if (t.hasLocalBlob) score += 1_000_000;
  if (t.coverDataUrl) score += 10_000;
  if (t.album.trim()) score += 5_000;
  if (t.dedication?.trim()) score += 2_000;
  if (t.addedBy === 'both') score += 500;
  // Prefer higher bitrate / file size as tie-breaker.
  score += Math.min(400, Math.floor(t.size / (100 * 1024)));
  return score;
}

export interface DuplicateGroup {
  keep: TrackMeta;
  remove: TrackMeta[];
}

/**
 * Finds safe duplicate groups in the library without risking different songs
 * by the same artist or alternate versions (remix/slowed/live).
 */
export function findSafeDuplicates(tracks: TrackMeta[]): DuplicateGroup[] {
  const byKey = new Map<string, TrackMeta[]>();
  for (const t of tracks) {
    const key = buildStrictSongKey(t.title, t.artist);
    if (!key) continue;
    const arr = byKey.get(key) ?? [];
    arr.push(t);
    byKey.set(key, arr);
  }

  const groups: DuplicateGroup[] = [];

  for (const bucket of byKey.values()) {
    if (bucket.length < 2) continue;
    // Cluster inside the exact (title, artist) bucket by ±2s duration.
    const sorted = [...bucket].sort((a, b) => qualityScore(b) - qualityScore(a));
    const used = new Set<string>();

    for (const candidate of sorted) {
      if (used.has(candidate.hash)) continue;
      const dups: TrackMeta[] = [];
      for (const other of sorted) {
        if (other.hash === candidate.hash || used.has(other.hash)) continue;
        if (isStrictDuplicate(candidate, other)) {
          dups.push(other);
          used.add(other.hash);
        }
      }
      if (dups.length > 0) {
        used.add(candidate.hash);
        groups.push({ keep: candidate, remove: dups });
      }
    }
  }

  return groups;
}
