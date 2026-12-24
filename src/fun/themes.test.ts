import { describe, expect, it } from 'vitest';
import { CHAT_ANIMS, getThemePreset, pickRandomChatAnim } from './themes';

describe('themes and chat animations', () => {
  it('returns matching theme preset or falls back to velvet-rose', () => {
    expect(getThemePreset('midnight-berry').id).toBe('midnight-berry');
    expect(getThemePreset('missing').id).toBe('velvet-rose');
  });

  it('picks a valid chat animation for boundary random values', () => {
    expect(pickRandomChatAnim(0)).toBe(CHAT_ANIMS[0]);
    expect(pickRandomChatAnim(0.999)).toBe(CHAT_ANIMS[CHAT_ANIMS.length - 1]);
  });
});
