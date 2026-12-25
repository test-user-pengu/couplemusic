import { describe, expect, it } from 'vitest';
import { applyTttMove, initialTttState, resolveRps } from './gameLogic';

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
});
