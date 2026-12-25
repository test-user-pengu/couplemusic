export type TttMark = 'A' | 'B' | null;

export interface TttState {
  board: TttMark[];
  turn: 'A' | 'B';
  winner: 'A' | 'B' | 'draw' | null;
  scoreA: number;
  scoreB: number;
}

export function initialTttState(): TttState {
  return {
    board: Array<TttMark>(9).fill(null),
    turn: 'A',
    winner: null,
    scoreA: 0,
    scoreB: 0
  };
}

const WIN_LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6]
];

export function checkTttWinner(board: TttMark[]): 'A' | 'B' | 'draw' | null {
  for (const [a, b, c] of WIN_LINES) {
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return board[a];
    }
  }
  return board.every(Boolean) ? 'draw' : null;
}

export function applyTttMove(state: TttState, index: number, player: 'A' | 'B'): TttState {
  if (state.winner || state.turn !== player || index < 0 || index > 8 || state.board[index]) {
    return state;
  }
  const board = [...state.board];
  board[index] = player;
  const winner = checkTttWinner(board);
  return {
    board,
    turn: player === 'A' ? 'B' : 'A',
    winner,
    scoreA: state.scoreA + (winner === 'A' ? 1 : 0),
    scoreB: state.scoreB + (winner === 'B' ? 1 : 0)
  };
}

export type RpsChoice = 'rock' | 'paper' | 'scissors';

export function resolveRps(a: RpsChoice, b: RpsChoice): 'A' | 'B' | 'draw' {
  if (a === b) return 'draw';
  if (
    (a === 'rock' && b === 'scissors') ||
    (a === 'paper' && b === 'rock') ||
    (a === 'scissors' && b === 'paper')
  ) {
    return 'A';
  }
  return 'B';
}

export const TRUTHS_SFW = [
  'What was the very first thing you noticed about me?',
  'Which song instantly reminds you of us?',
  'What is one small habit of mine you secretly adore?',
  'Where should our next late-night date be?',
  'What moment with me made you smile the hardest?',
  'What is a cute nickname you want to call me more?'
];

export const DARES_SFW = [
  'Send a 1-sentence love note in Love Chat right now.',
  'Pick the next song and add a dedication to it.',
  'Send 3 emojis that describe how you feel about me right now.',
  'Tell me your favorite memory of us in one breath/message.',
  'Give me a virtual kiss + hug gesture combo right now.',
  'Describe our ideal rainy-day evening together.'
];

export const TRUTHS_ADULT = [
  'What is something I wear that drives you crazy?',
  'What is your favorite place for us to kiss?',
  'Which fantasy of ours do you want to try next?',
  'What text from me instantly turns you on?',
  'What is the boldest thing you’ve thought about me today?',
  'Slow and romantic, or fast and passionate?',
  'Which part of my body do you miss touching the most?',
  'Where is the riskiest place we’ve wanted to kiss?',
  'What compliment from me makes you melt instantly?',
  'Describe our ideal midnight hotel room vibe in one line.',
  'What scent of mine lingers in your head the longest?',
  'Which song instantly puts you in the mood for us?',
  'Do you prefer eye contact or closed eyes during a deep kiss?',
  'What is one thing I did accidentally that drove you wild?',
  'Morning intimacy or late-night intimacy — and why?',
  'What is a teasing move you secretly wish I did more often?',
  'What is your favorite memory of us alone together?',
  'Which outfit of yours do you love wearing just for me?',
  'What kind of touch gives you instant goosebumps?',
  'If we had zero distractions for 24 hours, what would hour one look like?',
  'What secret craving about us haven’t you said out loud yet?',
  'Lights dim, candlelight, or total darkness?',
  'Do you like being pulled closer unexpectedly or leading the moment?',
  'What is the most romantic thing you want me to whisper to you?',
  'Which part of your body is the most sensitive to a slow kiss?',
  'What dream about us did you wake up smiling from?',
  'When did you last pause in the middle of the day just to miss me?',
  'What is one rule you’d gladly break when we’re behind closed doors?',
  'How long can you last without smiling if I just stare into your eyes?',
  'Describe the exact feeling you get right before we kiss.'
];

export const DARES_ADULT = [
  'Send your boldest flirty emoji combo right now.',
  'Write a secret hold-to-reveal message I have to unlock.',
  'Send your favorite sticker from the 18+ tab.',
  'Describe what you would do first if I were right next to you.',
  'Type the exact 3 words you want whispered in your ear next time we meet.',
  'Give me a nickname only allowed after midnight.',
  'Pick a slow song, dedicate it with something spicy, and play it.',
  'Send a “next time I see you…” promise in Secret Messages.',
  'Rate how much you miss me right now from 1 to 10 (and explain why).',
  'Tell me one thing we have to do on our very next night alone.',
  'Send a Love Chat message using only emojis to describe tonight’s mood.',
  'Confess one intimate thought you had about me earlier this week.',
  'Give me a 10-second slow-burn countdown in chat before saying something bold.',
  'Pick a romantic movie scene you want us to recreate.',
  'Name 3 things you want me to do the second you open the door.',
  'Write a 1-line midnight dare for me to complete tomorrow.',
  'Send the flirtiest compliment you can think of without using the word “hot”.',
  'Describe the exact lighting, music, and vibe of our next night in.',
  'Send a secret message that I’m only allowed to read after the song ends.',
  'Tell me what you’re wearing right now — and what you wish you were wearing.',
  'Pick our next Love Dice spin outcome instead of rolling it.',
  'Type a slow kiss scenario in 2 short sentences.',
  'Send a promise you have to keep the next time we’re in the same room.',
  'Share one fantasy destination where you’d want us all to ourselves.',
  'Tell me the exact spot on your neck or shoulder you want kissed first.',
  'Write a flirty dedication on the current song right now.',
  'Switch to a calm slow track and let me control the mood for the next song.',
  'Send a bold “I want…” sentence as a Hold-to-Reveal secret.',
  'Describe my hug in 3 words that make me blush.',
  'Pick a date this week/month for our next uninterrupted late-night session.'
];

export interface ThisOrThatQuestion {
  id: number;
  a: string;
  b: string;
}

export const THIS_OR_THAT: ThisOrThatQuestion[] = [
  { id: 0, a: 'Late-night drive 🚗', b: 'Cozy movie night 🎬' },
  { id: 1, a: 'Coffee date ☕', b: 'Chai & rain 🌧️' },
  { id: 2, a: 'Mountains 🏔️', b: 'Beach sunset 🌅' },
  { id: 3, a: 'Long hugs 🫂', b: 'Slow kisses 💋' },
  { id: 4, a: 'Street food 🌮', b: 'Candlelight dinner 🕯️' },
  { id: 5, a: 'Early morning walk 🌄', b: 'Midnight stargazing ✨' },
  { id: 6, a: 'Matching outfits 👕', b: 'Stealing my hoodie 🧥' },
  { id: 7, a: 'Spontaneous trip ✈️', b: 'Planned getaway 🗺️' }
];

// --- Connect 4 (7 cols x 6 rows) ---
export const C4_COLS = 7;
export const C4_ROWS = 6;

export interface C4State {
  board: TttMark[]; // length 42, row-major (row 0 = top)
  turn: 'A' | 'B';
  winner: 'A' | 'B' | 'draw' | null;
  scoreA: number;
  scoreB: number;
}

export function initialC4State(): C4State {
  return {
    board: Array<TttMark>(C4_COLS * C4_ROWS).fill(null),
    turn: 'A',
    winner: null,
    scoreA: 0,
    scoreB: 0
  };
}

export function checkC4Winner(board: TttMark[]): 'A' | 'B' | 'draw' | null {
  const at = (r: number, c: number) => board[r * C4_COLS + c];
  const dirs = [[0, 1], [1, 0], [1, 1], [1, -1]];
  for (let r = 0; r < C4_ROWS; r += 1) {
    for (let c = 0; c < C4_COLS; c += 1) {
      const cell = at(r, c);
      if (!cell) continue;
      for (const [dr, dc] of dirs) {
        let ok = true;
        for (let k = 1; k < 4; k += 1) {
          const nr = r + dr * k;
          const nc = c + dc * k;
          if (nr < 0 || nr >= C4_ROWS || nc < 0 || nc >= C4_COLS || at(nr, nc) !== cell) {
            ok = false;
            break;
          }
        }
        if (ok) return cell;
      }
    }
  }
  return board.every(Boolean) ? 'draw' : null;
}

export function dropC4Disc(state: C4State, col: number, player: 'A' | 'B'): C4State {
  if (state.winner || state.turn !== player || col < 0 || col >= C4_COLS) return state;
  let targetRow = -1;
  for (let r = C4_ROWS - 1; r >= 0; r -= 1) {
    if (!state.board[r * C4_COLS + col]) {
      targetRow = r;
      break;
    }
  }
  if (targetRow < 0) return state;
  const board = [...state.board];
  board[targetRow * C4_COLS + col] = player;
  const winner = checkC4Winner(board);
  return {
    board,
    turn: player === 'A' ? 'B' : 'A',
    winner,
    scoreA: state.scoreA + (winner === 'A' ? 1 : 0),
    scoreB: state.scoreB + (winner === 'B' ? 1 : 0)
  };
}

// --- Memory Match (6 pairs = 12 cards, compact for phones) ---
export interface MemoryGameState {
  cards: string[];
  matched: number[];
  flipped: number[];
  turn: 'A' | 'B';
  scoreA: number;
  scoreB: number;
}

const MEMORY_SYMBOLS = ['💗', '🌙', '🌹', '🎧', '✨', '💋'];

export function initialMemoryGame(rand: () => number = Math.random): MemoryGameState {
  const deck = [...MEMORY_SYMBOLS, ...MEMORY_SYMBOLS];
  for (let i = deck.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return { cards: deck, matched: [], flipped: [], turn: 'A', scoreA: 0, scoreB: 0 };
}

// --- Who's More Likely To ---
export const MOST_LIKELY_PROMPTS = [
  'Who falls asleep first during a movie?',
  'Who steals the blanket at night?',
  'Who says "I love you" first after a silly fight?',
  'Who takes longer to get ready for a date?',
  'Who cries faster during an emotional scene?',
  'Who picks the better late-night snack?',
  'Who texts "miss you" randomly more often?',
  'Who laughs at their own joke before finishing it?'
];

// --- Guess the Doodle prompts ---
export const DOODLE_WORDS = [
  'Heart', 'Moon', 'Coffee', 'Sunset', 'Guitar', 'Pizza',
  'Umbrella', 'Ring', 'Ice Cream', 'Star', 'Rose', 'Cat',
  'Crown', 'Butterfly', 'Boat', 'Headphones'
];

// --- Dual-consent 18+ spicy extras (only shown while BOTH phones toggle 18+ ON) ---
export const THIS_OR_THAT_ADULT: ThisOrThatQuestion[] = [
  { id: 100, a: 'Lights off 🌑', b: 'Candlelight glow 🕯️' },
  { id: 101, a: 'Neck kisses 🔥', b: 'Slow whispers 💭' },
  { id: 102, a: 'Take control 😈', b: 'Let me lead 💋' },
  { id: 103, a: 'Morning cuddles ☀️', b: '3 AM passion 🌙' },
  { id: 104, a: 'Teasing build-up 😉', b: 'Right now, no waiting 🔥' },
  { id: 105, a: 'Slow playlist mood 🎶', b: 'Complete silence 🤫' }
];

export const MOST_LIKELY_ADULT: string[] = [
  'Who sends the spicier late-night text first?',
  'Who loses self-control faster when we’re alone?',
  'Who initiates the next midnight kiss?',
  'Who gets jealous fastest in a cute way?',
  'Who picks the bolder dare every single time?',
  'Who stays up late thinking about the other?'
];

export const DICE_ACTIONS = ['Kiss', 'Whisper to', 'Massage', 'Hold', 'Trace softly on', 'Tease'];
export const DICE_SPOTS = ['Neck', 'Hand', 'Cheek', 'Shoulder', 'Waist', 'Lips'];
export const DICE_TIMES = ['10 sec', '20 sec', '30 sec', '1 min'];

export interface LoveDiceRoll {
  action: string;
  spot: string;
  time: string;
}

export function rollLoveDice(rand: () => number = Math.random): LoveDiceRoll {
  const pick = <T,>(arr: T[]) => arr[Math.min(arr.length - 1, Math.floor(rand() * arr.length))];
  return {
    action: pick(DICE_ACTIONS),
    spot: pick(DICE_SPOTS),
    time: pick(DICE_TIMES)
  };
}

/**
 * Splits a multi-line pasted list into separate Truth/Dare prompts.
 * - One prompt per line (strips numbering/bullets like "1. ", "- ", "• ").
 * - Supports section headers ("Truths:", "Dares:") and line prefixes ("T:", "Truth:", "D:", "Dare:").
 */
export function parseBulkTodPrompts(
  raw: string,
  defaultKind: 'Truth' | 'Dare'
): Array<{ kind: 'Truth' | 'Dare'; text: string }> {
  let activeKind = defaultKind;
  const out: Array<{ kind: 'Truth' | 'Dare'; text: string }> = [];
  const seen = new Set<string>();

  for (const rawLine of raw.split(/\r?\n/)) {
    let line = rawLine.trim();
    if (!line) continue;

    // Section header switches active kind
    if (/^truths?\s*:?$/i.test(line)) {
      activeKind = 'Truth';
      continue;
    }
    if (/^dares?\s*:?$/i.test(line)) {
      activeKind = 'Dare';
      continue;
    }

    // Strip leading bullets or numbering ("1. ", "2) ", "- ", "* ", "• ")
    line = line.replace(/^(?:\d+[.)]\s*|[-*•]\s+)/, '').trim();

    let lineKind = activeKind;
    const prefixMatch = line.match(/^(t|truth|d|dare)\s*[:\-]\s*/i);
    if (prefixMatch) {
      lineKind = prefixMatch[1].toLowerCase().startsWith('t') ? 'Truth' : 'Dare';
      line = line.slice(prefixMatch[0].length).trim();
    }

    if (!line) continue;
    const dedupeKey = line.toLowerCase();
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    out.push({ kind: lineKind, text: line });
  }

  return out;
}
