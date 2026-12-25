import { describe, expect, it } from 'vitest';
import {
  addClockSample,
  computeDriftDecision,
  computeExpectedPositionSec,
  parseSyncMessage,
  shouldApplyIncomingState,
  type SyncState
} from './syncEngine';

describe('syncEngine', () => {
  it('picks lowest-RTT sample for clock offset', () => {
    // Phone B is 100ms behind Phone A (true offset = +100ms).
    const first = addClockSample([], 1000, 1140, 1145, 1085); // rtt = 80
    const second = addClockSample(first.samples, 2000, 2110, 2112, 2022); // rtt = 20
    expect(second.best.rttMs).toBe(20);
    expect(second.best.offsetMs).toBe(100);
  });

  it('resolves simultaneous presses deterministically with seq and A tie-breaker', () => {
    const localA: SyncState = {
      seq: 5,
      sender: 'A',
      action: 'play',
      positionSec: 10,
      targetSharedTimeMs: 5000,
      trackHash: 'abc'
    };
    const localB: SyncState = { ...localA, sender: 'B', action: 'pause' };
    const higherSeq: SyncState = { ...localB, seq: 6 };

    expect(shouldApplyIncomingState(localA, localB)).toBe(false);
    expect(shouldApplyIncomingState(localB, localA)).toBe(true);
    expect(shouldApplyIncomingState(localA, higherSeq)).toBe(true);
  });

  it('handles expected position and drift thresholds', () => {
    const state: SyncState = {
      seq: 1,
      sender: 'A',
      action: 'play',
      positionSec: 12,
      targetSharedTimeMs: 10_000,
      trackHash: 'abc'
    };
    expect(computeExpectedPositionSec(state, 12_000, 200)).toBeCloseTo(14.2, 3);
    expect(computeDriftDecision(10.02, 10.0).kind).toBe('none');
    expect(computeDriftDecision(10.15, 10.0)).toMatchObject({ kind: 'rate', rate: 1.01 });
    expect(computeDriftDecision(9.85, 10.0)).toMatchObject({ kind: 'rate', rate: 0.99 });
    expect(computeDriftDecision(10.8, 10.0)).toMatchObject({ kind: 'seek', targetSec: 10.8 });
  });

  it('rejects malformed sync messages', () => {
    expect(parseSyncMessage('{bad')).toBeNull();
    expect(parseSyncMessage('{"type":"unknown"}')).toBeNull();
    expect(parseSyncMessage('{"type":"ping","id":1,"t1":100}')).toEqual({
      type: 'ping',
      id: 1,
      t1: 100
    });
  });
});
