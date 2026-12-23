export type GestureId = 'kiss' | 'hug' | 'wink' | 'miss-you' | 'thinking';

export interface GestureSpec {
  id: GestureId;
  label: string;
  emoji: string;
  pattern: number[];
}

export const GESTURES: GestureSpec[] = [
  { id: 'kiss', label: 'Kiss', emoji: '💋', pattern: [60, 40, 100] },
  { id: 'hug', label: 'Hug', emoji: '🫂', pattern: [180, 60, 180] },
  { id: 'wink', label: 'Wink', emoji: '😉', pattern: [50] },
  { id: 'miss-you', label: 'Miss you', emoji: '🥺', pattern: [80, 80, 80] },
  { id: 'thinking', label: 'Thinking of you', emoji: '💭', pattern: [40, 100, 40, 100] }
];

export const QUICK_EMOJIS = ['❤️', '💖', '✨', '🌙', '🎶', '🥰', '🌹', '🫶'];

export const FLIRTY_COMBOS = ['🔥💋', '😈❤️‍🔥', '🌙🛏️', '🍑🔥', '😉🍒', '🥵💜'];

export const BUILTIN_STICKERS = [
  { id: 'st-heart', label: 'Soft Heart', emoji: '💗' },
  { id: 'st-moon', label: 'Late Night', emoji: '🌙✨' },
  { id: 'st-music', label: 'Our Song', emoji: '🎧❤️' },
  { id: 'st-spark', label: 'Spark', emoji: '💫💞' }
];

export function triggerGestureVibration(id: GestureId, calmMode: boolean): void {
  if (calmMode || document.visibilityState !== 'visible') return;
  const spec = GESTURES.find((g) => g.id === id);
  if (spec && typeof navigator.vibrate === 'function') {
    navigator.vibrate(spec.pattern);
  }
}
