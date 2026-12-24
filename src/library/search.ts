import type { TrackMeta } from './db';

function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function editDistance(a: string, b: string, maxDist: number): number {
  if (Math.abs(a.length - b.length) > maxDist) return maxDist + 1;
  const prev = new Int32Array(b.length + 1);
  const curr = new Int32Array(b.length + 1);
  for (let j = 0; j <= b.length; j += 1) prev[j] = j;

  for (let i = 1; i <= a.length; i += 1) {
    curr[0] = i;
    let rowMin = curr[0];
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= b.length; j += 1) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
      const val = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      curr[j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxDist) return maxDist + 1;
    for (let j = 0; j <= b.length; j += 1) prev[j] = curr[j];
  }
  return prev[b.length];
}

function scoreTokenAgainstText(token: string, fullText: string, words: string[]): number {
  if (fullText.includes(token)) {
    if (words.some((w) => w === token)) return 100;
    if (words.some((w) => w.startsWith(token))) return 80;
    return 65;
  }

  // Fuzzy prefix/word match for spelling mistakes & partial words.
  const maxDist = token.length <= 3 ? 0 : token.length <= 5 ? 1 : 2;
  if (maxDist > 0) {
    let bestDist = maxDist + 1;
    for (const word of words) {
      const d = editDistance(token, word, maxDist);
      if (d < bestDist) bestDist = d;
      // Also check prefix of longer word (handles half-typed word with a typo).
      if (word.length > token.length) {
        const dp = editDistance(token, word.slice(0, token.length), maxDist);
        if (dp < bestDist) bestDist = dp;
      }
      if (bestDist === 1) break;
    }
    if (bestDist <= maxDist) return bestDist === 1 ? 45 : 30;
  }

  // Subsequence fallback for abbreviated queries (e.g. "strlt" -> "starlight").
  if (token.length >= 3) {
    let ti = 0;
    for (let i = 0; i < fullText.length && ti < token.length; i += 1) {
      if (fullText.charCodeAt(i) === token.charCodeAt(ti)) ti += 1;
    }
    if (ti === token.length) return 15;
  }

  return 0;
}

/**
 * Typo-tolerant, partial, case-insensitive multi-word search across title, artist, album, and addedBy.
 * Returns matching tracks sorted by relevance score (highest first).
 */
export function fuzzySearchTracks(tracks: TrackMeta[], rawQuery: string): TrackMeta[] {
  const query = normalize(rawQuery);
  if (!query) return tracks;

  const tokens = query.split(' ').filter(Boolean);
  const scored: Array<{ track: TrackMeta; score: number }> = [];

  for (const track of tracks) {
    const titleNorm = normalize(track.title);
    const haystack = normalize(`${track.title} ${track.artist} ${track.album} ${track.addedBy}`);
    const words = haystack.split(' ').filter(Boolean);

    let total = 0;
    let matchedAll = true;
    for (const token of tokens) {
      const s = scoreTokenAgainstText(token, haystack, words);
      if (s === 0) {
        matchedAll = false;
        break;
      }
      total += s;
    }
    if (!matchedAll) continue;

    // Slight boost for matches directly in the song title.
    if (titleNorm.includes(query)) total += 35;
    scored.push({ track, score: total });
  }

  scored.sort((a, b) => b.score - a.score || a.track.title.localeCompare(b.track.title));
  return scored.map((x) => x.track);
}
