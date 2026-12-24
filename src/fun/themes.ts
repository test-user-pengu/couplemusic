export type ThemeId = 'velvet-rose' | 'midnight-berry' | 'sakura-dusk' | 'starlight-pink';

export interface ThemePreset {
  id: ThemeId;
  name: string;
  bg: string;
  glowA: string;
  glowB: string;
  accent: string;
  card: string;
}

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: 'velvet-rose',
    name: 'Velvet Rose',
    bg: '#060208',
    glowA: 'rgba(255, 79, 145, 0.24)',
    glowB: 'rgba(182, 46, 122, 0.16)',
    accent: '#ff6ca4',
    card: 'rgba(24, 11, 24, 0.84)'
  },
  {
    id: 'midnight-berry',
    name: 'Midnight Berry',
    bg: '#05020a',
    glowA: 'rgba(218, 70, 178, 0.22)',
    glowB: 'rgba(124, 38, 168, 0.16)',
    accent: '#f074cf',
    card: 'rgba(20, 10, 28, 0.84)'
  },
  {
    id: 'sakura-dusk',
    name: 'Sakura Dusk',
    bg: '#0b0409',
    glowA: 'rgba(255, 138, 174, 0.22)',
    glowB: 'rgba(214, 82, 128, 0.14)',
    accent: '#ff96ba',
    card: 'rgba(30, 15, 24, 0.82)'
  },
  {
    id: 'starlight-pink',
    name: 'Starlight Pink',
    bg: '#030105',
    glowA: 'rgba(255, 92, 147, 0.18)',
    glowB: 'rgba(110, 48, 130, 0.13)',
    accent: '#ff5c93',
    card: 'rgba(17, 9, 19, 0.88)'
  }
];

export function getThemePreset(id: string | undefined): ThemePreset {
  return THEME_PRESETS.find((t) => t.id === id) ?? THEME_PRESETS[0];
}

export type ChatAnimId = 'bloom' | 'slide-heart' | 'bounce-pop' | 'sparkle-drift' | 'tilt-glow';

export const CHAT_ANIMS: ChatAnimId[] = [
  'bloom',
  'slide-heart',
  'bounce-pop',
  'sparkle-drift',
  'tilt-glow'
];

export function pickRandomChatAnim(rand = Math.random()): ChatAnimId {
  const idx = Math.min(CHAT_ANIMS.length - 1, Math.max(0, Math.floor(rand * CHAT_ANIMS.length)));
  return CHAT_ANIMS[idx];
}
