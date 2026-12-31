import { TOTAL_DAYS_2027 } from './localDate';

export const DIM_LEAD_IN_MS = 10_000;
export const CELEBRATION_DURATION_MS = 8_000;
export const TOTAL_REPLAY_DURATION_MS = DIM_LEAD_IN_MS + CELEBRATION_DURATION_MS;
export const MIN_CHROME_OPACITY = 0.16;

export type NewYearMode = 'live' | 'replay';

export type NewYearPhase =
  | { kind: 'idle' }
  | {
      kind: 'dimming';
      mode: NewYearMode;
      elapsedMs: number;
      secondsRemaining: number;
      dimProgress: number;
      chromeOpacity: number;
      displayDate: Date;
    }
  | {
      kind: 'celebrating';
      mode: NewYearMode;
      elapsedMs: number;
      flareIntensity: number;
      sweepDayIndex: number;
      sweepCompleted: boolean;
      jan1Ignited: boolean;
      chromeOpacity: number;
      displayDate: Date;
    };

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function easeInOutCubic(t: number): number {
  const c = clamp01(t);
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

function buildDimmingPhase(
  elapsedMs: number,
  mode: NewYearMode,
  displayDate: Date,
): NewYearPhase {
  const clamped = Math.max(0, Math.min(DIM_LEAD_IN_MS, elapsedMs));
  const dimProgress = clamp01(clamped / DIM_LEAD_IN_MS);
  const eased = easeInOutCubic(dimProgress);
  const chromeOpacity = 1 - eased * (1 - MIN_CHROME_OPACITY);
  const secondsRemaining = Math.max(1, Math.ceil((DIM_LEAD_IN_MS - clamped) / 1000));

  return {
    kind: 'dimming',
    mode,
    elapsedMs: clamped,
    secondsRemaining,
    dimProgress,
    chromeOpacity,
    displayDate,
  };
}

function buildCelebratingPhase(
  elapsedMs: number,
  mode: NewYearMode,
  displayDate: Date,
): NewYearPhase {
  const clamped = Math.max(0, Math.min(CELEBRATION_DURATION_MS, elapsedMs));

  // Clock flare peaks sharply in the first 180ms of 00:00:00 and settles into a warm ember glow
  let flareIntensity = 0;
  if (clamped < 180) {
    flareIntensity = 0.35 + 0.65 * (clamped / 180);
  } else if (clamped < 2200) {
    const decay = (clamped - 180) / 2020;
    flareIntensity = 1 - 0.72 * easeInOutCubic(decay);
  } else {
    const tail = clamp01((clamped - 2200) / 5800);
    flareIntensity = 0.28 * (1 - tail);
  }

  // 365 marks light up in a sweep from t = 550ms to t = 5550ms (5.0s clockwise sweep)
  const SWEEP_START_MS = 550;
  const SWEEP_END_MS = 5550;
  let sweepDayIndex = -1;
  let sweepCompleted = false;
  if (clamped >= SWEEP_START_MS) {
    const sweepProgress = clamp01(
      (clamped - SWEEP_START_MS) / (SWEEP_END_MS - SWEEP_START_MS),
    );
    sweepDayIndex = Math.min(
      TOTAL_DAYS_2027 - 1,
      Math.floor(sweepProgress * (TOTAL_DAYS_2027 - 1)),
    );
    sweepCompleted = clamped >= SWEEP_END_MS;
  }

  // Once the sweep completes its full revolution, 1 January ignites as Day 1 of 2027
  const jan1Ignited = sweepCompleted;

  // Surrounding interface restores smoothly during final 1.2s (6800ms -> 8000ms)
  const RESTORE_START_MS = 6800;
  let chromeOpacity = MIN_CHROME_OPACITY;
  if (clamped > RESTORE_START_MS) {
    const restoreProgress = easeInOutCubic(
      (clamped - RESTORE_START_MS) / (CELEBRATION_DURATION_MS - RESTORE_START_MS),
    );
    chromeOpacity =
      MIN_CHROME_OPACITY + restoreProgress * (1 - MIN_CHROME_OPACITY);
  }

  return {
    kind: 'celebrating',
    mode,
    elapsedMs: clamped,
    flareIntensity,
    sweepDayIndex,
    sweepCompleted,
    jan1Ignited,
    chromeOpacity,
    displayDate,
  };
}

/**
 * Evaluates live wall-clock New Year transition around 2026-12-31 23:59:50 -> 2027-01-01 00:00:08.
 */
export function evaluateLiveNewYearPhase(
  now: Date,
  skippedFor2027: boolean,
): NewYearPhase {
  if (skippedFor2027) {
    return { kind: 'idle' };
  }

  const year = now.getFullYear();
  const month = now.getMonth();
  const day = now.getDate();

  // 31 December 2026, 23:59:50.000 .. 23:59:59.999
  if (
    year === 2026 &&
    month === 11 &&
    day === 31 &&
    now.getHours() === 23 &&
    now.getMinutes() === 59 &&
    now.getSeconds() >= 50
  ) {
    const elapsedMs =
      (now.getSeconds() - 50) * 1000 + now.getMilliseconds();
    return buildDimmingPhase(elapsedMs, 'live', now);
  }

  // 1 January 2027, 00:00:00.000 .. 00:00:07.999
  if (
    year === 2027 &&
    month === 0 &&
    day === 1 &&
    now.getHours() === 0 &&
    now.getMinutes() === 0 &&
    now.getSeconds() < 8
  ) {
    const elapsedMs = now.getSeconds() * 1000 + now.getMilliseconds();
    return buildCelebratingPhase(elapsedMs, 'live', now);
  }

  return { kind: 'idle' };
}

/**
 * Evaluates simulated "Replay New Year" sequence starting at virtual 2026-12-31 23:59:50.000.
 */
export function evaluateReplayNewYearPhase(replayElapsedMs: number): NewYearPhase {
  if (replayElapsedMs < 0 || replayElapsedMs >= TOTAL_REPLAY_DURATION_MS) {
    return { kind: 'idle' };
  }

  const baseVirtualStartMs = new Date(2026, 11, 31, 23, 59, 50, 0).getTime();
  const virtualDate = new Date(baseVirtualStartMs + replayElapsedMs);

  if (replayElapsedMs < DIM_LEAD_IN_MS) {
    return buildDimmingPhase(replayElapsedMs, 'replay', virtualDate);
  }

  return buildCelebratingPhase(
    replayElapsedMs - DIM_LEAD_IN_MS,
    'replay',
    virtualDate,
  );
}
