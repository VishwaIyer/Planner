'use client';

import { Pause, Play, RotateCcw, Timer } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { formatSecondsTimer } from '@/lib/domain/time';

export type TimerMode = 'countdown' | 'stopwatch';

const SESSION_MINUTES = [25, 50, 90];
/** Background tabs tick about once a minute. A longer gap means the laptop was asleep, so it isn't counted. */
const MAX_TICK_MS = 120_000;

interface FocusTimerProps {
  taskTitle: string;
  estimateMinutes: number;
  actualMinutes: number;
  onLogMinutes: (addedMinutes: number) => void;
  onRunningChange?: (running: boolean) => void;
  compact?: boolean;
  /** Offers fixed session lengths alongside the task's own estimate. */
  sessions?: boolean;
}

export function FocusTimer({
  taskTitle,
  estimateMinutes,
  actualMinutes,
  onLogMinutes,
  onRunningChange,
  compact = false,
  sessions = false,
}: FocusTimerProps) {
  const [mode, setMode] = useState<TimerMode>('countdown');
  const [running, setRunning] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const elapsedMs = useRef(0);
  const [sessionMinutes, setSessionMinutes] = useState<number | null>(null);

  const sessionSeconds = mode === 'countdown' && sessionMinutes !== null ? sessionMinutes * 60 : null;
  const remainingBaseSeconds = sessionSeconds ?? Math.max(0, (estimateMinutes - actualMinutes) * 60);
  const sessionDone = sessionSeconds !== null && elapsedSeconds >= sessionSeconds;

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
      const seconds = Math.floor(elapsedMs.current / 1000);
      if (sessionSeconds !== null && seconds >= sessionSeconds) {
        elapsedMs.current = sessionSeconds * 1000;
        setElapsedSeconds(sessionSeconds);
        setRunning(false);
        onRunningChange?.(false);
        return;
      }
      setElapsedSeconds(seconds);
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, sessionSeconds, onRunningChange]);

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
            {sessionDone ? `${sessionMinutes} minutes done. Log it.` : running ? 'Focusing now' : 'Ready to focus'}
          </span>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            onClick={() => {
              setMode((m) => (m === 'countdown' ? 'stopwatch' : 'countdown'));
              setSessionMinutes(null);
            }}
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

      {sessions && (
        <div role="group" aria-label="Session length in minutes" className="grid grid-cols-3 gap-2">
          {SESSION_MINUTES.map((minutes) => (
            <button
              key={minutes}
              type="button"
              aria-pressed={mode === 'countdown' && sessionMinutes === minutes}
              disabled={running || elapsedSeconds > 0}
              onClick={() => {
                setMode('countdown');
                setSessionMinutes((m) => (mode === 'countdown' && m === minutes ? null : minutes));
              }}
              className="dash-session font-num"
            >
              {minutes}
              <span className="sr-only"> minutes</span>
            </button>
          ))}
        </div>
      )}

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
            disabled={sessionDone}
            aria-label={running ? 'Pause focus timer' : 'Start focus timer'}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-md px-4 text-sm font-medium transition-colors duration-150 disabled:opacity-40 ${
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
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-[rgba(243,236,228,0.14)] px-3 text-xs text-text transition-colors hover:bg-raised"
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
