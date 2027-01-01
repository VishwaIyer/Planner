'use client';

import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { DashDialog } from '@/components/dashboard/links';
import {
  getDayTasks,
  minutesForDay,
  minutesOverCapacity,
  type DayTask,
} from '@/lib/domain/dayPlan';
import { weekdayIndexOfDateKey } from '@/lib/domain/habits';
import { formatMinutesCompact } from '@/lib/domain/time';
import type { Task } from '@/lib/schemas';
import { useSecondBrain } from '@/lib/store/useSecondBrain';

export interface ScheduleRequest {
  task: Task;
  dateKey: string;
  fromDateKey?: string;
  beforeTaskId?: string;
}

export interface DayLoad {
  items: DayTask[];
  planned: number;
  capacity: number;
}

/** What is on each day, and how much of it is used. */
export function useDayLoad(todayKey: string): (dateKey: string) => DayLoad {
  const { state } = useSecondBrain();
  const { dailyPlans, tasks, settings } = state;
  const taskMap = useMemo(() => new Map(tasks.map((t) => [t.id, t])), [tasks]);
  return useCallback(
    (dateKey) => {
      const items = getDayTasks({ dailyPlans, tasks }, taskMap, dateKey, todayKey);
      return {
        items,
        planned: items.reduce((sum, i) => sum + i.block.durationMinutes, 0),
        capacity: settings.weekdayCapacitiesMinutes[weekdayIndexOfDateKey(dateKey)] ?? 360,
      };
    },
    [dailyPlans, tasks, taskMap, settings.weekdayCapacitiesMinutes, todayKey],
  );
}

/**
 * Plans a task on a day. When the day is already full it asks what to take off first,
 * so render `dialog` wherever this is used.
 */
export function useScheduler(todayKey: string): {
  /** False when the day is full and the question is now on screen. */
  schedule: (request: ScheduleRequest, alsoAdding?: number) => boolean;
  dialog: ReactNode;
} {
  const { actions } = useSecondBrain();
  const loadOf = useDayLoad(todayKey);
  const [full, setFull] = useState<ScheduleRequest | null>(null);

  const commit = (request: ScheduleRequest, moveOut: string[] = []) =>
    actions.scheduleTask({
      taskId: request.task.id,
      dateKey: request.dateKey,
      fromDateKey: request.fromDateKey,
      beforeTaskId: request.beforeTaskId,
      moveOut,
    });

  const schedule = (request: ScheduleRequest, alsoAdding = 0) => {
    const { items, planned, capacity } = loadOf(request.dateKey);
    const already = items.some((i) => i.task.id === request.task.id);
    if (!already && minutesOverCapacity(planned + alsoAdding, minutesForDay(request.task), capacity) > 0) {
      setFull(request);
      return false;
    }
    commit(request);
    return true;
  };

  const dialog = (
    <DashDialog
      open={full !== null}
      onOpenChange={(open) => !open && setFull(null)}
      title="Today is full"
    >
      {full && (
        <FullDayForm
          task={full.task}
          load={loadOf(full.dateKey)}
          onCancel={() => setFull(null)}
          onConfirm={(ids) => {
            commit(full, ids);
            setFull(null);
          }}
        />
      )}
    </DashDialog>
  );

  return { schedule, dialog };
}

function FullDayForm({
  task,
  load,
  onCancel,
  onConfirm,
}: {
  task: Task;
  load: DayLoad;
  onCancel: () => void;
  onConfirm: (ids: string[]) => void;
}) {
  const [picked, setPicked] = useState<string[]>([]);
  const needs = minutesForDay(task);
  const movable = load.items.filter((i) => !i.done);
  const minutes = (items: DayTask[]) => items.reduce((sum, i) => sum + i.block.durationMinutes, 0);
  const over = minutesOverCapacity(
    load.planned - minutes(movable.filter((i) => picked.includes(i.task.id))),
    needs,
    load.capacity,
  );
  const canEverFit = minutesOverCapacity(load.planned - minutes(movable), needs, load.capacity) === 0;

  return (
    <div>
      <p className="text-sm leading-relaxed text-muted">
        {task.title} takes {formatMinutesCompact(needs)}, and today holds {formatMinutesCompact(load.capacity)} with{' '}
        {formatMinutesCompact(load.planned)} already planned.{' '}
        {canEverFit
          ? 'Choose what comes off. It stays in Tasks.'
          : 'It won’t fit even if you move everything else. Shorten its estimate in Tasks.'}
      </p>
      {canEverFit && (
        <ul className="mt-3 divide-y divide-[rgba(243,236,228,0.08)]">
          {movable.map(({ task: t, block }) => (
            <li key={t.id}>
              <label className="flex min-h-[44px] cursor-pointer items-center gap-3 text-sm text-text">
                <input
                  type="checkbox"
                  checked={picked.includes(t.id)}
                  onChange={(e) =>
                    setPicked((prev) => (e.target.checked ? [...prev, t.id] : prev.filter((id) => id !== t.id)))
                  }
                  className="h-4 w-4 accent-ember"
                />
                <span className="min-w-0 flex-1 truncate">{t.title}</span>
                <span className="font-num text-[13px] text-muted">{block.durationMinutes}m</span>
              </label>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        {canEverFit && (
          <button
            type="button"
            disabled={over > 0}
            onClick={() => onConfirm(picked)}
            className="dash-primary disabled:opacity-40"
          >
            Take off and add
          </button>
        )}
        <button type="button" onClick={onCancel} className="dash-secondary">
          Keep the day as it is
        </button>
        {canEverFit && over > 0 && (
          <span aria-live="polite" className="font-num text-[13px] text-muted">
            {formatMinutesCompact(over)} still to free up
          </span>
        )}
      </div>
    </div>
  );
}
