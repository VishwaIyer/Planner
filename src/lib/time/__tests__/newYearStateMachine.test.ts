import { describe, expect, it } from 'vitest';
import {
  CELEBRATION_DURATION_MS,
  DIM_LEAD_IN_MS,
  evaluateLiveNewYearPhase,
  evaluateReplayNewYearPhase,
} from '../newYearStateMachine';

describe('New Year sequence state machine', () => {
  it('stays idle before 23:59:50 on 31 Dec 2026', () => {
    const before = new Date(2026, 11, 31, 23, 59, 49, 900);
    expect(evaluateLiveNewYearPhase(before, false)).toEqual({ kind: 'idle' });
  });

  it('dims progressively from 23:59:50 to 23:59:59 on 31 Dec 2026', () => {
    const startDim = new Date(2026, 11, 31, 23, 59, 50, 0);
    const midDim = new Date(2026, 11, 31, 23, 59, 55, 0);

    const pStart = evaluateLiveNewYearPhase(startDim, false);
    expect(pStart.kind).toBe('dimming');
    if (pStart.kind === 'dimming') {
      expect(pStart.mode).toBe('live');
      expect(pStart.secondsRemaining).toBe(10);
      expect(pStart.dimProgress).toBeCloseTo(0, 3);
      expect(pStart.chromeOpacity).toBeCloseTo(1, 2);
    }

    const pMid = evaluateLiveNewYearPhase(midDim, false);
    expect(pMid.kind).toBe('dimming');
    if (pMid.kind === 'dimming') {
      expect(pMid.secondsRemaining).toBe(5);
      expect(pMid.dimProgress).toBeCloseTo(0.5, 2);
      expect(pMid.chromeOpacity).toBeLessThan(0.65);
      expect(pMid.chromeOpacity).toBeGreaterThan(0.18);
    }
  });

  it('runs the 8-second celebration at 00:00:00 on 1 Jan 2027 (flare, 365 sweep, Jan 1 ignition)', () => {
    const t0 = new Date(2027, 0, 1, 0, 0, 0, 50);
    const p0 = evaluateLiveNewYearPhase(t0, false);
    expect(p0.kind).toBe('celebrating');
    if (p0.kind === 'celebrating') {
      expect(p0.flareIntensity).toBeGreaterThan(0.25);
      expect(p0.sweepDayIndex).toBe(-1);
      expect(p0.jan1Ignited).toBe(false);
    }

    // Mid-sweep at +3.0s
    const tMidSweep = new Date(2027, 0, 1, 0, 0, 3, 0);
    const pMid = evaluateLiveNewYearPhase(tMidSweep, false);
    expect(pMid.kind).toBe('celebrating');
    if (pMid.kind === 'celebrating') {
      expect(pMid.sweepDayIndex).toBeGreaterThan(150);
      expect(pMid.sweepDayIndex).toBeLessThan(220);
    }

    // Post-sweep Jan 1 ignition at +6.0s
    const tIgnite = new Date(2027, 0, 1, 0, 0, 6, 0);
    const pIgnite = evaluateLiveNewYearPhase(tIgnite, false);
    expect(pIgnite.kind).toBe('celebrating');
    if (pIgnite.kind === 'celebrating') {
      expect(pIgnite.sweepDayIndex).toBe(364);
      expect(pIgnite.sweepCompleted).toBe(true);
      expect(pIgnite.jan1Ignited).toBe(true);
    }

    // Completed after 8.0s
    const tDone = new Date(2027, 0, 1, 0, 0, 8, 10);
    expect(evaluateLiveNewYearPhase(tDone, false)).toEqual({ kind: 'idle' });
  });

  it('respects skip flag on live New Year sequence', () => {
    const during = new Date(2027, 0, 1, 0, 0, 2, 0);
    expect(evaluateLiveNewYearPhase(during, true)).toEqual({ kind: 'idle' });
  });

  it('simulates full 10s dim + 8s celebration during Replay New Year regardless of real date', () => {
    expect(DIM_LEAD_IN_MS).toBe(10_000);
    expect(CELEBRATION_DURATION_MS).toBe(8_000);

    const pDim = evaluateReplayNewYearPhase(2_000);
    expect(pDim.kind).toBe('dimming');
    if (pDim.kind === 'dimming') {
      expect(pDim.mode).toBe('replay');
      expect(pDim.secondsRemaining).toBe(8);
    }

    const pCelebrate = evaluateReplayNewYearPhase(10_150);
    expect(pCelebrate.kind).toBe('celebrating');
    if (pCelebrate.kind === 'celebrating') {
      expect(pCelebrate.mode).toBe('replay');
      expect(pCelebrate.flareIntensity).toBeGreaterThan(0.8);
    }

    const pFinished = evaluateReplayNewYearPhase(18_000);
    expect(pFinished).toEqual({ kind: 'idle' });
  });
});
