import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  dateFrom2027DayIndex,
  dayIndexIn2027,
  formatClockHMS,
  toLocalDateString,
  type LocalDateString,
} from './localDate';
import {
  TOTAL_REPLAY_DURATION_MS,
  evaluateLiveNewYearPhase,
  evaluateReplayNewYearPhase,
  type NewYearPhase,
} from './newYearStateMachine';
import type { MidnightRolloverEvent, Year2027RingMap } from './types';

export interface TestClockControl {
  /** Sets a simulated clock starting from the given local Date (advancing in real time unless frozen). */
  setClock: (
    year: number,
    month1To12: number,
    day: number,
    hours?: number,
    minutes?: number,
    seconds?: number,
    ms?: number,
    freeze?: boolean,
  ) => void;
  /** Simulates waking a background/sleeping tab at a new local date/time. */
  simulateWakeAt: (
    year: number,
    month1To12: number,
    day: number,
    hours?: number,
    minutes?: number,
    seconds?: number,
  ) => void;
  /** Clears any test clock override and restores real system time. */
  resetClock: () => void;
}

declare global {
  interface Window {
    __EMBER_TEST_CLOCK__?: TestClockControl;
  }
}

interface ClockOverrideState {
  targetMs: number;
  anchorPerfMs: number;
  frozen: boolean;
}

export interface ClockContextValue {
  /** Live or simulated Date (switches to virtual New Year countdown clock during Replay). */
  displayNow: Date;
  /** Formatted 24-hour HH:MM:SS parts for the central Saira clock. */
  hms: { hh: string; mm: string; ss: string; full: string };
  /** Current real/active local calendar date (YYYY-MM-DD). */
  todayDate: LocalDateString;
  /** Currently inspected calendar date on Today / Year Ring (YYYY-MM-DD). */
  selectedDate: LocalDateString;
  /** True when the user has dragged/scrubbed away from todayDate. */
  isScrubbed: boolean;
  /** Index 0..364 if todayDate is in 2027 (or 0 during New Year 1 Jan celebration), else null. */
  todayIndex2027: number | null;
  /** Index 0..364 if selectedDate is in 2027, else null. */
  selectedIndex2027: number | null;
  /** Active New Year sequence state (idle | dimming | celebrating). */
  newYearPhase: NewYearPhase;
  /** Most recent midnight rollover event (for ring settle & task rise-in transitions). */
  lastRollover: MidnightRolloverEvent | null;
  /** Monotonic key incremented when today changes so the new day's panel rises in cleanly. */
  dayTransitionKey: number;
  /** Per-date ring statuses (empty in Phase 1 — zero fake data; populated by storage/scheduler in Phase 2). */
  ringStatuses: Year2027RingMap;
  /** Scrubs to a specific 2027 day index (0..364). */
  select2027DayIndex: (dayIndex: number) => void;
  /** Scrubs to an explicit YYYY-MM-DD date. */
  selectDate: (date: LocalDateString) => void;
  /** Snaps selection immediately back to live todayDate. */
  returnToToday: () => void;
  /** Starts the non-destructive "Replay New Year" sequence from 23:59:50 -> 00:00:08. */
  startNewYearReplay: (initialElapsedMs?: number) => void;
  /** Skips any active live or replay New Year sequence immediately. */
  skipNewYearSequence: () => void;
  /** Dismisses the subtle midnight rollover banner if shown. */
  clearRolloverNotice: () => void;
}

const ClockContext = createContext<ClockContextValue | null>(null);

interface ClockProviderProps {
  children: ReactNode;
  initialRingStatuses?: Year2027RingMap;
}

export function ClockProvider({
  children,
  initialRingStatuses = {},
}: ClockProviderProps) {
  const overrideRef = useRef<ClockOverrideState | null>(null);

  const readCurrentWallDate = useCallback((): Date => {
    const ov = overrideRef.current;
    if (!ov) {
      return new Date();
    }
    if (ov.frozen) {
      return new Date(ov.targetMs);
    }
    const delta = performance.now() - ov.anchorPerfMs;
    return new Date(ov.targetMs + delta);
  }, []);

  const [wallNow, setWallNow] = useState<Date>(() => new Date());
  const [todayDate, setTodayDate] = useState<LocalDateString>(() =>
    toLocalDateString(new Date()),
  );
  const [selectedDate, setSelectedDate] = useState<LocalDateString>(() =>
    toLocalDateString(new Date()),
  );
  const [lastRollover, setLastRollover] = useState<MidnightRolloverEvent | null>(
    null,
  );
  const [dayTransitionKey, setDayTransitionKey] = useState<number>(0);

  // Live New Year skip flag & Replay start anchor
  const [skippedLive2027, setSkippedLive2027] = useState<boolean>(false);
  const [replayAnchorPerfMs, setReplayAnchorPerfMs] = useState<number | null>(
    null,
  );
  const [replayElapsedMs, setReplayElapsedMs] = useState<number>(0);

  const todayDateRef = useRef<LocalDateString>(todayDate);
  todayDateRef.current = todayDate;

  const selectedDateRef = useRef<LocalDateString>(selectedDate);
  selectedDateRef.current = selectedDate;

  const lastTickPerfRef = useRef<number>(performance.now());
  const wasDocumentHiddenRef = useRef<boolean>(false);

  const reconcileTime = useCallback(
    (forceWakeFlag = false) => {
      const current = readCurrentWallDate();
      const nowPerf = performance.now();
      const tickGapMs = nowPerf - lastTickPerfRef.current;
      lastTickPerfRef.current = nowPerf;

      setWallNow(current);

      const nextToday = toLocalDateString(current);
      const prevToday = todayDateRef.current;

      if (nextToday !== prevToday) {
        const wokeFromSleep =
          forceWakeFlag || wasDocumentHiddenRef.current || tickGapMs > 4_000;
        wasDocumentHiddenRef.current = false;

        todayDateRef.current = nextToday;
        setTodayDate(nextToday);
        setLastRollover({
          settledDate: prevToday,
          newTodayDate: nextToday,
          wokeFromSleep,
          occurredAtMs: Date.now(),
        });
        setDayTransitionKey((k) => k + 1);

        // If user was viewing today (not scrubbed to a different day), advance to the new today
        if (selectedDateRef.current === prevToday) {
          selectedDateRef.current = nextToday;
          setSelectedDate(nextToday);
        }
      }
    },
    [readCurrentWallDate],
  );

  // Standard clock tick + visibility/focus wake recovery for sleeping tabs
  useEffect(() => {
    const intervalId = window.setInterval(() => {
      reconcileTime(false);
    }, 200);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        wasDocumentHiddenRef.current = true;
      } else if (document.visibilityState === 'visible') {
        reconcileTime(true);
      }
    };

    const handleWindowFocus = () => {
      reconcileTime(false);
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleWindowFocus);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleWindowFocus);
    };
  }, [reconcileTime]);

  // High-frame-rate loop ONLY while live New Year window or Replay is active
  const livePhaseCandidate = useMemo(
    () => evaluateLiveNewYearPhase(wallNow, skippedLive2027),
    [wallNow, skippedLive2027],
  );

  const isAnimatingNewYear =
    replayAnchorPerfMs !== null || livePhaseCandidate.kind !== 'idle';

  useEffect(() => {
    if (!isAnimatingNewYear) {
      return undefined;
    }
    let rafId = 0;
    const step = () => {
      const nowPerf = performance.now();
      if (replayAnchorPerfMs !== null) {
        const elapsed = nowPerf - replayAnchorPerfMs;
        if (elapsed >= TOTAL_REPLAY_DURATION_MS) {
          setReplayAnchorPerfMs(null);
          setReplayElapsedMs(0);
        } else {
          setReplayElapsedMs(elapsed);
        }
      } else {
        reconcileTime(false);
      }
      rafId = window.requestAnimationFrame(step);
    };
    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [isAnimatingNewYear, replayAnchorPerfMs, reconcileTime]);

  // Expose deterministic test clock controller for Playwright E2E verification
  useEffect(() => {
    window.__EMBER_TEST_CLOCK__ = {
      setClock: (
        year,
        month1To12,
        day,
        hours = 0,
        minutes = 0,
        seconds = 0,
        ms = 0,
        freeze = false,
      ) => {
        const d = new Date(year, month1To12 - 1, day, hours, minutes, seconds, ms);
        overrideRef.current = {
          targetMs: d.getTime(),
          anchorPerfMs: performance.now(),
          frozen: freeze,
        };
        setSkippedLive2027(false);
        reconcileTime(false);
      },
      simulateWakeAt: (
        year,
        month1To12,
        day,
        hours = 7,
        minutes = 30,
        seconds = 0,
      ) => {
        const d = new Date(year, month1To12 - 1, day, hours, minutes, seconds, 0);
        overrideRef.current = {
          targetMs: d.getTime(),
          anchorPerfMs: performance.now(),
          frozen: false,
        };
        wasDocumentHiddenRef.current = true;
        reconcileTime(true);
      },
      resetClock: () => {
        overrideRef.current = null;
        reconcileTime(false);
      },
    };
    return () => {
      delete window.__EMBER_TEST_CLOCK__;
    };
  }, [reconcileTime]);

  const newYearPhase: NewYearPhase = useMemo(() => {
    if (replayAnchorPerfMs !== null) {
      return evaluateReplayNewYearPhase(replayElapsedMs);
    }
    return livePhaseCandidate;
  }, [replayAnchorPerfMs, replayElapsedMs, livePhaseCandidate]);

  const select2027DayIndex = useCallback((dayIndex: number) => {
    const next = dateFrom2027DayIndex(dayIndex);
    selectedDateRef.current = next;
    setSelectedDate(next);
  }, []);

  const selectDate = useCallback((date: LocalDateString) => {
    selectedDateRef.current = date;
    setSelectedDate(date);
  }, []);

  const returnToToday = useCallback(() => {
    const liveToday = todayDateRef.current;
    selectedDateRef.current = liveToday;
    setSelectedDate(liveToday);
  }, []);

  const startNewYearReplay = useCallback((initialElapsedMs = 0) => {
    const clampedOffset = Math.max(0, initialElapsedMs);
    setReplayElapsedMs(clampedOffset);
    setReplayAnchorPerfMs(performance.now() - clampedOffset);
  }, []);

  const skipNewYearSequence = useCallback(() => {
    if (replayAnchorPerfMs !== null) {
      setReplayAnchorPerfMs(null);
      setReplayElapsedMs(0);
    }
    if (livePhaseCandidate.kind !== 'idle') {
      setSkippedLive2027(true);
    }
  }, [replayAnchorPerfMs, livePhaseCandidate.kind]);

  const clearRolloverNotice = useCallback(() => {
    setLastRollover(null);
  }, []);

  // Global Escape shortcut skips an active New Year sequence immediately
  useEffect(() => {
    if (newYearPhase.kind === 'idle') {
      return undefined;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        skipNewYearSequence();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [newYearPhase.kind, skipNewYearSequence]);

  const displayNow =
    newYearPhase.kind !== 'idle' ? newYearPhase.displayDate : wallNow;

  const hms = useMemo(() => formatClockHMS(displayNow), [displayNow]);

  const effectiveTodayDate =
    newYearPhase.kind !== 'idle'
      ? toLocalDateString(newYearPhase.displayDate)
      : todayDate;

  const effectiveSelectedDate =
    newYearPhase.kind !== 'idle' && newYearPhase.mode === 'replay'
      ? effectiveTodayDate
      : selectedDate;

  const todayIndex2027 = useMemo(
    () => dayIndexIn2027(effectiveTodayDate),
    [effectiveTodayDate],
  );

  const selectedIndex2027 = useMemo(
    () => dayIndexIn2027(effectiveSelectedDate),
    [effectiveSelectedDate],
  );

  const isScrubbed = effectiveSelectedDate !== effectiveTodayDate;

  const value = useMemo<ClockContextValue>(
    () => ({
      displayNow,
      hms,
      todayDate: effectiveTodayDate,
      selectedDate: effectiveSelectedDate,
      isScrubbed,
      todayIndex2027,
      selectedIndex2027,
      newYearPhase,
      lastRollover,
      dayTransitionKey,
      ringStatuses: initialRingStatuses,
      select2027DayIndex,
      selectDate,
      returnToToday,
      startNewYearReplay,
      skipNewYearSequence,
      clearRolloverNotice,
    }),
    [
      displayNow,
      hms,
      effectiveTodayDate,
      effectiveSelectedDate,
      isScrubbed,
      todayIndex2027,
      selectedIndex2027,
      newYearPhase,
      lastRollover,
      dayTransitionKey,
      initialRingStatuses,
      select2027DayIndex,
      selectDate,
      returnToToday,
      startNewYearReplay,
      skipNewYearSequence,
      clearRolloverNotice,
    ],
  );

  return <ClockContext.Provider value={value}>{children}</ClockContext.Provider>;
}

export function useClock(): ClockContextValue {
  const ctx = useContext(ClockContext);
  if (!ctx) {
    throw new Error('useClock must be used within a ClockProvider');
  }
  return ctx;
}
