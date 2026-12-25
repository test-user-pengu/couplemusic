import { describe, expect, it } from 'vitest';
import { parseVideoSource } from './mediaSource';

describe('parseVideoSource', () => {
  it('classifies YouTube, Vimeo, Dailymotion, direct video, and generic HTTPS links', () => {
    expect(parseVideoSource('https://youtu.be/dQw4w9WgXcQ')).toMatchObject({
      kind: 'youtube',
      sourceKey: 'dQw4w9WgXcQ',
      fullSync: true
    });
    expect(parseVideoSource('https://vimeo.com/123456789')).toMatchObject({
      kind: 'vimeo',
      embedUrl: 'https://player.vimeo.com/video/123456789'
    });
    expect(parseVideoSource('https://www.dailymotion.com/video/x8abcde')).toMatchObject({
      kind: 'dailymotion',
      embedUrl: 'https://www.dailymotion.com/embed/video/x8abcde'
    });
    expect(parseVideoSource('https://cdn.example.com/clip.mp4')).toMatchObject({
      kind: 'direct',
      fullSync: true
    });
    expect(parseVideoSource('https://example.org/watch/123')).toMatchObject({
      kind: 'embed',
      fullSync: false
    });
  });

  it('rejects dangerous schemes and empty strings', () => {
    expect(parseVideoSource('')).toBeNull();
    expect(parseVideoSource('javascript:alert(1)')).toBeNull();
    expect(parseVideoSource('data:text/html,hi')).toBeNull();
  });
});
