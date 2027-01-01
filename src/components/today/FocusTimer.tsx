'use client';

import { Pause, Play, RotateCcw, Timer } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { formatSecondsTimer } from '@/lib/domain/time';

export type TimerMode = 'countdown' | 'stopwatch';

/** Background tabs tick about once a minute. A longer gap means the laptop was asleep, so it isn't counted. */
const MAX_TICK_MS = 120_000;

interface FocusTimerProps {
  taskTitle: string;
  estimateMinutes: number;
  actualMinutes: number;
  onLogMinutes: (addedMinutes: number) => void;
  onRunningChange?: (running: boolean) => void;
  compact?: boolean;
}

export function FocusTimer({
  taskTitle,
  estimateMinutes,
  actualMinutes,
  onLogMinutes,
  onRunningChange,
  compact = false,
}: FocusTimerProps) {
  const [mode, setMode] = useState<TimerMode>('countdown');
  const [running, setRunning] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const elapsedMs = useRef(0);

  const remainingBaseSeconds = Math.max(0, (estimateMinutes - actualMinutes) * 60);

  const resetElapsed = () => {
    elapsedMs.current = 0;
    setElapsedSeconds(0);
  };

  useEffect(() => {
    setRunning(false);
    resetElapsed();
    onRunningChange?.(false);
  }, [taskTitle, onRunningChange]);

  useEffect(() => {
    if (!running) return;
    let last = Date.now();
    const id = window.setInterval(() => {
      const now = Date.now();
      const gap = now - last;
      last = now;
      if (gap > 0 && gap <= MAX_TICK_MS) elapsedMs.current += gap;
      setElapsedSeconds(Math.floor(elapsedMs.current / 1000));
    }, 1000);
    return () => window.clearInterval(id);
  }, [running]);

  const toggleRun = () => {
    setRunning((prev) => {
      const next = !prev;
      onRunningChange?.(next);
      return next;
    });
  };

  const commitSession = () => {
    const loggedMins = Math.max(1, Math.round(elapsedSeconds / 60));
    if (elapsedSeconds >= 10) {
      onLogMinutes(loggedMins);
    }
    setRunning(false);
    resetElapsed();
    onRunningChange?.(false);
  };

  const displaySeconds =
    mode === 'countdown'
      ? Math.max(0, remainingBaseSeconds - elapsedSeconds)
      : elapsedSeconds;

  return (
    <div
      className={`transition-shadow duration-300 ${
        running ? 'timer-glow' : ''
      } ${compact ? 'flex flex-wrap items-center justify-between gap-4' : 'space-y-5'}`}
    >
      <div className={compact ? 'min-w-0 flex-1' : ''}>
        <div className="flex items-center gap-2 text-xs text-muted">
          <Timer className="h-3.5 w-3.5 text-ember" strokeWidth={1.5} />
          <span role="status">
            {running ? 'Focusing now' : 'Ready to focus'}
          </span>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            onClick={() => setMode((m) => (m === 'countdown' ? 'stopwatch' : 'countdown'))}
            className="underline decoration-muted/40 underline-offset-4 transition-colors hover:text-text"
          >
            {mode === 'countdown' ? 'Switch to stopwatch' : 'Switch to countdown'}
          </button>
        </div>

        <p
          className={`mt-1 truncate text-text ${
            compact ? 'text-sm' : 'text-[15px] leading-snug'
          }`}
        >
          {taskTitle}
        </p>
      </div>

      <div
        className={`flex items-center ${
          compact ? 'gap-4' : 'flex-wrap justify-between gap-x-4 gap-y-3 hairline-t pt-4'
        }`}
      >
        <div
          className={`font-num text-text ${
            compact ? 'text-2xl font-light' : 'font-title-display text-5xl'
          }`}
          aria-live="off"
        >
          {formatSecondsTimer(displaySeconds)}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleRun}
            aria-label={running ? 'Pause focus timer' : 'Start focus timer'}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-md px-4 text-sm font-medium transition-colors duration-150 ${
              running
                ? 'bg-raised text-ember hover:bg-surface'
                : 'bg-ember text-ink hover:opacity-90'
            }`}
          >
            {running ? (
              <>
                <Pause className="h-4 w-4" strokeWidth={1.8} />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className="h-4 w-4" strokeWidth={1.8} />
                <span>Start</span>
              </>
            )}
          </button>

          {elapsedSeconds >= 10 && (
            <button
              type="button"
              onClick={commitSession}
              aria-label="Log session and reset timer"
              title="Log elapsed time to task"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-[rgba(255,214,160,0.21)] px-3 text-xs text-text transition-colors hover:bg-raised"
            >
              <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} />
              <span>Log</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
