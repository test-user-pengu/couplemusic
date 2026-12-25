export interface ParsedYouTube {
  videoId: string;
  startSec: number;
}

export interface WatchQueueItem {
  videoId: string;
  label: string;
  addedBy: 'you' | 'partner';
  addedAt: number;
}

export interface YouTubeSyncState {
  seq: number;
  sender: 'A' | 'B';
  videoId: string;
  action: 'load' | 'play' | 'pause' | 'seek';
  positionSec: number;
  targetSharedTimeMs: number;
}

const VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;

function parseTimeParam(raw: string | null): number {
  if (!raw) return 0;
  if (/^\d+$/.test(raw)) return Math.max(0, Number(raw));
  const match = raw.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/i);
  if (!match) return 0;
  const h = Number(match[1] ?? 0);
  const m = Number(match[2] ?? 0);
  const s = Number(match[3] ?? 0);
  return h * 3600 + m * 60 + s;
}

/**
 * Extracts a YouTube 11-char video ID (and optional start time) from any
 * standard watch, youtu.be, shorts, embed, live, music.youtube, or bare ID input.
 */
export function parseYouTubeInput(input: string): ParsedYouTube | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  if (VIDEO_ID_RE.test(trimmed)) {
    return { videoId: trimmed, startSec: 0 };
  }

  let url: URL;
  try {
    url = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
  } catch {
    return null;
  }

  const host = url.hostname.replace(/^www\./, '').toLowerCase();
  let candidate = '';

  if (host === 'youtu.be') {
    candidate = url.pathname.split('/').filter(Boolean)[0] ?? '';
  } else if (host.endsWith('youtube.com') || host.endsWith('youtube-nocookie.com')) {
    const v = url.searchParams.get('v');
    if (v) {
      candidate = v;
    } else {
      const parts = url.pathname.split('/').filter(Boolean);
      const idx = parts.findIndex((p) => p === 'embed' || p === 'shorts' || p === 'live' || p === 'v');
      if (idx >= 0 && parts[idx + 1]) candidate = parts[idx + 1];
    }
  }

  if (!VIDEO_ID_RE.test(candidate)) return null;
  const startSec = parseTimeParam(url.searchParams.get('t') ?? url.searchParams.get('start'));
  return { videoId: candidate, startSec };
}

export function shouldApplyYouTubeState(
  current: YouTubeSyncState | null,
  incoming: YouTubeSyncState
): boolean {
  if (!current) return true;
  if (incoming.seq > current.seq) return true;
  if (incoming.seq < current.seq) return false;
  return incoming.sender === 'A' && current.sender !== 'A';
}
