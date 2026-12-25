import type { PeerRole } from '../connection/peerClient';

export type SyncAction = 'play' | 'pause' | 'seek';

export interface SyncState {
  seq: number;
  sender: PeerRole;
  action: SyncAction;
  positionSec: number;
  targetSharedTimeMs: number;
  trackHash: string;
}

export type SyncMessage =
  | { type: 'ping'; id: number; t1: number }
  | { type: 'pong'; id: number; t1: number; t2: number; t3: number }
  | { type: 'state'; state: SyncState }
  | { type: 'track'; name: string; hash: string; durationSec: number };

export interface ClockSample {
  rttMs: number;
  offsetMs: number;
}

export type DriftDecision =
  | { kind: 'none'; rate: 1; driftMs: number }
  | { kind: 'rate'; rate: number; driftMs: number }
  | { kind: 'seek'; targetSec: number; driftMs: number };

export const SCHEDULE_LEAD_MS = 600;
export const SMALL_DRIFT_MS = 80;
export const HARD_SEEK_DRIFT_MS = 650;
const MAX_CLOCK_SAMPLES = 8;

export function addClockSample(
  samples: ClockSample[],
  t1: number,
  t2: number,
  t3: number,
  t4: number
): { samples: ClockSample[]; best: ClockSample } {
  const rttMs = Math.max(0, (t4 - t1) - (t3 - t2));
  const offsetMs = ((t2 - t1) + (t3 - t4)) / 2;
  const next = [...samples, { rttMs, offsetMs }].slice(-MAX_CLOCK_SAMPLES);
  const best = next.reduce((acc, item) => (item.rttMs < acc.rttMs ? item : acc), next[0]);
  return { samples: next, best };
}

export function shouldApplyIncomingState(current: SyncState | null, incoming: SyncState): boolean {
  if (!current) return true;
  if (incoming.seq > current.seq) return true;
  if (incoming.seq < current.seq) return false;
  // Deterministic tie-breaker when both phones press at the exact same sequence number.
  return incoming.sender === 'A' && current.sender !== 'A';
}

export function computeExpectedPositionSec(
  state: SyncState,
  sharedNowMs: number,
  manualDelayMs: number
): number {
  if (state.action !== 'play') {
    return Math.max(0, state.positionSec);
  }
  const elapsedMs = sharedNowMs - state.targetSharedTimeMs + manualDelayMs;
  return Math.max(0, state.positionSec + elapsedMs / 1000);
}

export function computeDriftDecision(expectedPosSec: number, actualPosSec: number): DriftDecision {
  const driftMs = (expectedPosSec - actualPosSec) * 1000;
  const abs = Math.abs(driftMs);
  if (abs < SMALL_DRIFT_MS) {
    return { kind: 'none', rate: 1, driftMs };
  }
  if (abs <= HARD_SEEK_DRIFT_MS) {
    return { kind: 'rate', rate: driftMs > 0 ? 1.01 : 0.99, driftMs };
  }
  return { kind: 'seek', targetSec: Math.max(0, expectedPosSec), driftMs };
}

export function parseSyncMessage(raw: string): SyncMessage | null {
  try {
    const parsed = JSON.parse(raw) as Partial<SyncMessage>;
    if (
      parsed.type === 'ping' ||
      parsed.type === 'pong' ||
      parsed.type === 'state' ||
      parsed.type === 'track'
    ) {
      return parsed as SyncMessage;
    }
    return null;
  } catch {
    return null;
  }
}
