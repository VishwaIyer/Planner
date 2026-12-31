'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { getDayOfYear, getDaysInYear, getDublinParts } from '@/lib/domain/time';
import { useSecondBrain } from '@/lib/store/useSecondBrain';

export const MIDNIGHT_CUT_PREVIEW_EVENT = 'sb2027:midnight-cut-preview';

export function triggerMidnightCutPreview() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(MIDNIGHT_CUT_PREVIEW_EVENT));
  }
}

/**
 * The Midnight Cut:
 * If the app is open when Europe/Dublin crosses midnight (or previewed in Settings),
 * fades to ink black, shows the new day number out of 365, and fades up on the new day.
 * Strictly <= 3s (2.6s total) and immediately skippable via click, Escape, or Skip button.
 */
export function MidnightCutOverlay() {
  const { state } = useSecondBrain();
  const [visible, setVisible] = useState(false);
  const [phase, setPhase] = useState<'in' | 'hold' | 'out'>('in');
  const [cutInfo, setCutInfo] = useState<{ dayNum: number; totalDays: number; caption: string }>({
    dayNum: 1,
    totalDays: 365,
    caption: '',
  });
  const lastDateKeyRef = useRef<string | null>(null);
  const timersRef = useRef<number[]>([]);

  const clearTimers = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  }, []);

  const dismiss = useCallback(() => {
    clearTimers();
    setVisible(false);
  }, [clearTimers]);

  const runCut = useCallback(
    (now: Date) => {
      clearTimers();
      const parts = getDublinParts(now);
      const dayNum = getDayOfYear(now);
      const totalDays = getDaysInYear(parts.year);
      setCutInfo({
        dayNum,
        totalDays,
        caption: `${parts.weekday}, ${parts.day} ${parts.monthLong} ${parts.year}`,
      });
      setPhase('in');
      setVisible(true);

      const prefersReduced =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      if (prefersReduced) {
        timersRef.current.push(
          window.setTimeout(() => {
            setVisible(false);
          }, 1400),
        );
        return;
      }

      timersRef.current.push(
        window.setTimeout(() => setPhase('hold'), 350),
        window.setTimeout(() => setPhase('out'), 2100),
        window.setTimeout(() => setVisible(false), 2650),
      );
    },
    [clearTimers],
  );

  // Watch Europe/Dublin date rollover
  useEffect(() => {
    lastDateKeyRef.current = getDublinParts(new Date()).dateKey;
    const interval = window.setInterval(() => {
      const now = new Date();
      const key = getDublinParts(now).dateKey;
      if (lastDateKeyRef.current && key !== lastDateKeyRef.current) {
        lastDateKeyRef.current = key;
        if (state.settings.midnightCutEnabled) {
          runCut(now);
        }
      }
    }, 15_000);
    return () => window.clearInterval(interval);
  }, [state.settings.midnightCutEnabled, runCut]);

  // Listen for preview trigger from Settings
  useEffect(() => {
    const onPreview = () => runCut(new Date());
    window.addEventListener(MIDNIGHT_CUT_PREVIEW_EVENT, onPreview);
    return () => window.removeEventListener(MIDNIGHT_CUT_PREVIEW_EVENT, onPreview);
  }, [runCut]);

  // Escape to skip
  useEffect(() => {
    if (!visible) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        dismiss();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [visible, dismiss]);

  useEffect(() => clearTimers, [clearTimers]);

  if (!visible) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`New day: Day ${cutInfo.dayNum} of ${cutInfo.totalDays}`}
      onClick={dismiss}
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center bg-ink px-6 text-center transition-opacity duration-500 ${
        phase === 'out' ? 'opacity-0' : 'opacity-100'
      }`}
    >
      <p className="font-num text-xs tracking-[0.12em] text-muted">
        {cutInfo.caption}
      </p>
      <div className="font-title-wide font-num mt-4 text-[clamp(3rem,10vw,6.5rem)] leading-none text-text">
        Day {cutInfo.dayNum}
        <span className="text-muted/45"> / {cutInfo.totalDays}</span>
      </div>
      <div className="mt-8 h-[1px] w-32 bg-ember/70" aria-hidden="true" />
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          dismiss();
        }}
        className="mt-10 min-h-[44px] rounded-md px-4 text-xs text-muted transition-colors hover:bg-surface hover:text-text"
      >
        Skip
      </button>
    </div>
  );
}
