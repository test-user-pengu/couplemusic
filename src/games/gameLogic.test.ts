import { describe, expect, it } from 'vitest';
import {
  applyTttMove,
  dropC4Disc,
  initialC4State,
  initialMemoryGame,
  initialTttState,
  parseBulkTodPrompts,
  resolveRps
} from './gameLogic';

describe('gameLogic', () => {
  it('handles Tic Tac Toe turns, win detection, and score increments', () => {
    let s = initialTttState();
    s = applyTttMove(s, 0, 'A');
    // Ignore wrong-turn or occupied move
    expect(applyTttMove(s, 1, 'A')).toEqual(s);
    expect(applyTttMove(s, 0, 'B')).toEqual(s);

    s = applyTttMove(s, 3, 'B');
    s = applyTttMove(s, 1, 'A');
    s = applyTttMove(s, 4, 'B');
    s = applyTttMove(s, 2, 'A');
    expect(s.winner).toBe('A');
    expect(s.scoreA).toBe(1);
    expect(s.scoreB).toBe(0);
  });

  it('resolves Rock Paper Scissors correctly', () => {
    expect(resolveRps('rock', 'scissors')).toBe('A');
    expect(resolveRps('paper', 'scissors')).toBe('B');
    expect(resolveRps('rock', 'rock')).toBe('draw');
  });

  it('handles Connect 4 gravity and horizontal win', () => {
    let s = initialC4State();
    s = dropC4Disc(s, 0, 'A');
    s = dropC4Disc(s, 0, 'B');
    s = dropC4Disc(s, 1, 'A');
    s = dropC4Disc(s, 1, 'B');
    s = dropC4Disc(s, 2, 'A');
    s = dropC4Disc(s, 2, 'B');
    s = dropC4Disc(s, 3, 'A');
    expect(s.winner).toBe('A');
    expect(s.scoreA).toBe(1);
  });

  it('creates balanced 12-card Memory Match deck', () => {
    const m = initialMemoryGame();
    expect(m.cards).toHaveLength(12);
    expect(new Set(m.cards).size).toBe(6);
  });

  it('splits pasted bulk Truth/Dare lists with headers, prefixes, and numbering', () => {
    const raw = `
      Truths:
      1. First truth
      - Second truth
      Dares:
      1) First dare
      T: Inline truth
      D: Inline dare
      1. First truth
    `;
    expect(parseBulkTodPrompts(raw, 'Truth')).toEqual([
      { kind: 'Truth', text: 'First truth' },
      { kind: 'Truth', text: 'Second truth' },
      { kind: 'Dare', text: 'First dare' },
      { kind: 'Truth', text: 'Inline truth' },
      { kind: 'Dare', text: 'Inline dare' }
    ]);
  });
});
