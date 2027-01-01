import { describe, expect, it } from 'vitest';
import { advance, focusProgress, IDLE, loggableMinutes, type FocusSession } from '../deepFocus';

const running = (over: Partial<FocusSession> = {}): FocusSession => ({ ...IDLE, status: 'running', minutes: 25, lastTick: 1000, ...over });

describe('deep focus', () => {
  it('counts time, including the slow ticks of a background tab', () => {
    expect(advance(running(), 2000).elapsedMs).toBe(1000);
    expect(advance(running(), 61_000)).toMatchObject({ elapsedMs: 60_000, status: 'running' });
  });
  it('pauses instead of counting the time a laptop was asleep', () => {
    expect(advance(running({ elapsedMs: 5000 }), 3_600_000)).toMatchObject({ elapsedMs: 5000, status: 'paused' });
  });
  it('stops at the chosen length and ignores a clock that goes back', () => {
    expect(advance(running({ elapsedMs: 1_499_500 }), 2000)).toMatchObject({ elapsedMs: 1_500_000, status: 'done' });
    expect(advance(running({ elapsedMs: 500 }), 0).elapsedMs).toBe(500);
  });
  it('two windows sharing a session count it once', () => {
    const first = advance(running(), 2000);
    expect(advance(first, 2000).elapsedMs).toBe(1000);
  });
  it('does not move while paused or idle', () => {
    const paused = running({ status: 'paused' });
    expect(advance(paused, 9000)).toBe(paused);
    expect(focusProgress(IDLE)).toBe(0);
  });
  it('reports progress and whole minutes', () => {
    expect(focusProgress(running({ elapsedMs: 750_000 }))).toBe(0.5);
    expect(focusProgress(running({ minutes: 0, elapsedMs: 5_400_000 }))).toBe(0.5);
    expect(loggableMinutes(running({ elapsedMs: 59_000 }))).toBe(0);
    expect(loggableMinutes(running({ elapsedMs: 1_500_000 }))).toBe(25);
  });
});
