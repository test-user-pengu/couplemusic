import { describe, expect, it } from 'vitest';
import { parseYouTubeInput, shouldApplyYouTubeState, type YouTubeSyncState } from './youtube';

describe('youtube helpers', () => {
  it('parses standard, short, shorts, embed, music URLs, and bare IDs', () => {
    expect(parseYouTubeInput('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=45')).toEqual({
      videoId: 'dQw4w9WgXcQ',
      startSec: 45
    });
    expect(parseYouTubeInput('https://youtu.be/dQw4w9WgXcQ?t=1m30s')).toEqual({
      videoId: 'dQw4w9WgXcQ',
      startSec: 90
    });
    expect(parseYouTubeInput('https://www.youtube.com/shorts/abcDEF12345')).toEqual({
      videoId: 'abcDEF12345',
      startSec: 0
    });
    expect(parseYouTubeInput('https://music.youtube.com/watch?v=abcDEF12345')).toEqual({
      videoId: 'abcDEF12345',
      startSec: 0
    });
    expect(parseYouTubeInput('dQw4w9WgXcQ')).toEqual({
      videoId: 'dQw4w9WgXcQ',
      startSec: 0
    });
    expect(parseYouTubeInput('https://example.com/not-youtube')).toBeNull();
  });

  it('resolves simultaneous YouTube state changes deterministically', () => {
    const a: YouTubeSyncState = {
      seq: 3,
      sender: 'A',
      videoId: 'dQw4w9WgXcQ',
      action: 'play',
      positionSec: 12,
      targetSharedTimeMs: 5000
    };
    const b: YouTubeSyncState = { ...a, sender: 'B', action: 'pause' };
    expect(shouldApplyYouTubeState(a, b)).toBe(false);
    expect(shouldApplyYouTubeState(b, a)).toBe(true);
    expect(shouldApplyYouTubeState(a, { ...b, seq: 4 })).toBe(true);
  });
});
