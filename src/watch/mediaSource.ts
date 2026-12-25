import { parseYouTubeInput } from './youtube';

export type VideoSourceKind = 'youtube' | 'vimeo' | 'dailymotion' | 'direct' | 'embed';

export interface ParsedVideoSource {
  kind: VideoSourceKind;
  /** Canonical key synced between peers (11-char ID for YouTube, URL for others). */
  sourceKey: string;
  embedUrl?: string;
  startSec: number;
  label: string;
  fullSync: boolean;
}

const DIRECT_VIDEO_RE = /\.(mp4|webm|ogg|mov|m4v)(\?|#|$)/i;

function safeHttpsUrl(raw: string): URL | null {
  try {
    const u = new URL(raw.startsWith('http://') || raw.startsWith('https://') ? raw : `https://${raw}`);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    return u;
  } catch {
    return null;
  }
}

/**
 * Parses a pasted video link into a playable source:
 * - YouTube: full sync (IFrame Player API)
 * - Direct video (.mp4/.webm/.ogg/.mov/.m4v): full sync (HTML5 <video>)
 * - Vimeo / Dailymotion: embedded player (best-effort/manual controls)
 * - Any other HTTPS link: simultaneous iframe embed (manual play/pause due to browser Same-Origin Policy)
 */
export function parseVideoSource(input: string): ParsedVideoSource | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  // Reject dangerous schemes explicitly.
  if (/^(javascript|data|vbscript|file):/i.test(trimmed)) return null;

  // 1. YouTube (watch, youtu.be, shorts, music, embed, live, or bare 11-char ID)
  const yt = parseYouTubeInput(trimmed);
  if (yt) {
    return {
      kind: 'youtube',
      sourceKey: yt.videoId,
      startSec: yt.startSec,
      label: `YouTube (${yt.videoId})`,
      fullSync: true
    };
  }

  const url = safeHttpsUrl(trimmed);
  if (!url) return null;
  const host = url.hostname.replace(/^www\./, '').toLowerCase();

  // 2. Vimeo
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const m = url.pathname.match(/\/(?:video\/)?(\d{6,12})/);
    if (m) {
      return {
        kind: 'vimeo',
        sourceKey: url.toString(),
        embedUrl: `https://player.vimeo.com/video/${m[1]}`,
        startSec: 0,
        label: `Vimeo (${m[1]})`,
        fullSync: false
      };
    }
  }

  // 3. Dailymotion
  if (host === 'dailymotion.com' || host === 'dai.ly') {
    const id =
      host === 'dai.ly'
        ? url.pathname.split('/').filter(Boolean)[0]
        : url.pathname.match(/\/video\/([A-Za-z0-9]+)/)?.[1];
    if (id) {
      return {
        kind: 'dailymotion',
        sourceKey: url.toString(),
        embedUrl: `https://www.dailymotion.com/embed/video/${id}`,
        startSec: 0,
        label: `Dailymotion (${id})`,
        fullSync: false
      };
    }
  }

  // 4. Direct video file (.mp4 / .webm / .ogg / .mov / .m4v)
  if (DIRECT_VIDEO_RE.test(url.pathname + url.search)) {
    const file = url.pathname.split('/').pop() || 'Video';
    return {
      kind: 'direct',
      sourceKey: url.toString(),
      embedUrl: url.toString(),
      startSec: 0,
      label: decodeURIComponent(file).slice(0, 40),
      fullSync: true
    };
  }

  // 5. Generic HTTPS page embed fallback (browser blocks cross-origin JS control)
  return {
    kind: 'embed',
    sourceKey: url.toString(),
    embedUrl: url.toString(),
    startSec: 0,
    label: host,
    fullSync: false
  };
}
