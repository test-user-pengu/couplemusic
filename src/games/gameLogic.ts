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
  'What text from me instantly turns you on?'
];

export const DARES_ADULT = [
  'Send your boldest flirty emoji combo right now.',
  'Write a secret hold-to-reveal message I have to unlock.',
  'Send your favorite sticker from the 18+ tab.',
  'Describe what you would do first if I were right next to you.'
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
