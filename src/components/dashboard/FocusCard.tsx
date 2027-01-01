'use client';

import { Check, Hourglass, Pause, Play, X } from 'lucide-react';
import { useEffect, useId, useState, useSyncExternalStore } from 'react';
import type { TodayBlockItem } from '@/components/today/TodayLayoutStage';
import { formatMinutesCompact, formatSecondsTimer } from '@/lib/domain/time';
import {
  deepFocus,
  FOCUS_LENGTHS,
  focusProgress,
  getFocus,
  getServerFocus,
  loggableMinutes,
  subscribeFocus,
} from '@/lib/focus/deepFocus';
import { Panel } from './Panel';

const RING = 2 * Math.PI * 92;

interface Props {
  blocks: TodayBlockItem[];
  activeBlockId: string;
  focusedMinutesToday: number;
  onSelectActive: (id: string) => void;
  onLogMinutes: (id: string, minutes: number) => void;
  onTimerRunningChange: (running: boolean) => void;
  className?: string;
}

/** The deep focus timer. Works with or without a task, and keeps going while you use other pages. */
export function FocusCard({
  blocks,
  activeBlockId,
  focusedMinutesToday,
  onSelectActive,
  onLogMinutes,
  onTimerRunningChange,
  className,
}: Props) {
  const session = useSyncExternalStore(subscribeFocus, getFocus, getServerFocus);
  const [length, setLength] = useState<number>(50);
  const [free, setFree] = useState(false);
  const selectId = useId();
  const { status } = session;
  const idle = status === 'idle';
  const running = status === 'running';

  useEffect(() => onTimerRunningChange(running), [running, onTimerRunningChange]);

  const open = blocks.filter((b) => !b.done);
  const chosen = free ? undefined : open.find((b) => b.taskId === activeBlockId);
  const minutes = idle ? length : session.minutes;
  const seconds = Math.floor(session.elapsedMs / 1000);
  const shown = idle ? length * 60 : minutes > 0 ? minutes * 60 - seconds : seconds;
  const toLog = loggableMinutes(session);

  const finish = () => {
    const ended = deepFocus.finish();
    const mins = loggableMinutes(ended);
    if (mins > 0) onLogMinutes(ended.taskId ?? '', mins);
  };

  const message = idle
    ? 'Ready when you are'
    : status === 'done'
      ? 'Session complete'
      : running
        ? 'Focusing now'
        : 'Paused';

  return (
    <Panel title="Deep focus" icon={Hourglass} className={className}>
      <div className="relative mx-auto w-full max-w-[172px]">
        <svg viewBox="0 0 200 200" className={`block w-full -rotate-90 rounded-full ${running ? 'timer-glow' : ''}`} aria-hidden="true">
          <circle cx="100" cy="100" r="92" fill="none" stroke="rgba(243,236,228,0.14)" strokeWidth="5" />
          {!idle && (
            <circle
              cx="100" cy="100" r="92" fill="none" stroke="var(--ember)" strokeWidth="5" strokeLinecap="round"
              strokeDasharray={`${RING * focusProgress(session)} ${RING}`}
            />
          )}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <p role="timer" aria-live="off" className="font-title-display font-num text-[2.1rem] leading-none text-text">
            {formatSecondsTimer(shown)}
          </p>
          <p role="status" className="mt-2 text-[13px] text-muted">{message}</p>
        </div>
      </div>

      {idle ? (
        <>
          <div role="group" aria-label="Session length" className="mt-4 grid grid-cols-4 gap-2">
            {FOCUS_LENGTHS.map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={length === m}
                aria-label={m ? `${m} minutes` : 'Open, no end time'}
                onClick={() => setLength(m)}
                className="dash-session font-num"
              >
                {m || 'Open'}
              </button>
            ))}
          </div>
          {open.length > 0 && (
            <div className="mt-3">
              <label htmlFor={selectId} className="sr-only">What to focus on</label>
              <select
                id={selectId}
                value={chosen?.taskId ?? ''}
                onChange={(e) => {
                  setFree(e.target.value === '');
                  if (e.target.value) onSelectActive(e.target.value);
                }}
                className="dash-input w-full"
              >
                {open.map((b) => (
                  <option key={b.taskId} value={b.taskId}>{b.title}</option>
                ))}
                <option value="">No particular task</option>
              </select>
            </div>
          )}
        </>
      ) : (
        <p className="mt-4 truncate text-center text-sm text-text">{session.title || 'No particular task'}</p>
      )}

      <div className="mt-3 flex gap-2">
        {idle && (
          <button
            type="button"
            className="dash-primary flex-1 gap-2"
            onClick={() => deepFocus.start({ minutes: length, taskId: chosen?.taskId ?? null, title: chosen?.title ?? '' })}
          >
            <Play className="h-4 w-4" strokeWidth={1.8} /> Start focus
          </button>
        )}
        {(running || status === 'paused') && (
          <button
            type="button"
            className={`${running ? 'dash-secondary' : 'dash-primary'} flex-1 gap-2`}
            onClick={running ? deepFocus.pause : deepFocus.resume}
          >
            {running ? <Pause className="h-4 w-4" strokeWidth={1.8} /> : <Play className="h-4 w-4" strokeWidth={1.8} />}
            {running ? 'Pause' : 'Resume'}
          </button>
        )}
        {!idle && (
          <button
            type="button"
            className={`${status === 'done' ? 'dash-primary' : 'dash-secondary'} flex-1 gap-2`}
            onClick={finish}
          >
            {toLog > 0 ? <Check className="h-4 w-4" strokeWidth={1.8} /> : <X className="h-4 w-4" strokeWidth={1.8} />}
            {toLog > 0 ? `Log ${formatMinutesCompact(toLog)}` : 'Cancel'}
          </button>
        )}
      </div>
      <p className="mt-auto pt-3 text-center text-[13px] text-muted">
        {focusedMinutesToday > 0
          ? `${formatMinutesCompact(focusedMinutesToday)} focused today`
          : 'Logged time adds up here.'}
      </p>
    </Panel>
  );
}
