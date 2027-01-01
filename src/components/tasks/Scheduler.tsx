'use client';

import { Check, Plus, X } from 'lucide-react';
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { DashDialog } from '@/components/dashboard/links';
import {
  getDayTasks,
  getPlannedDays,
  getWeekKeys,
  isLongTask,
  minutesForDay,
  minutesOverCapacity,
  shortDay,
  type DayTask,
} from '@/lib/domain/dayPlan';
import { weekdayIndexOfDateKey } from '@/lib/domain/habits';
import { addDaysDateKey } from '@/lib/domain/recall';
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
      title={full ? (full.dateKey === todayKey ? 'Today is full' : `${shortDay(full.dateKey)} is full`) : ''}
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
        {task.title} takes {formatMinutesCompact(needs)}, and this day holds {formatMinutesCompact(load.capacity)} with{' '}
        {formatMinutesCompact(load.planned)} already planned.{' '}
        {canEverFit
          ? 'Choose what comes off. It stays in Tasks.'
          : 'It won’t fit even if you move everything else. Pick a longer day, or shorten its estimate in Tasks.'}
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

/** Chooses a day for one task: the rest of this week, then all of next week. */
export function DayPickerDialog({
  task,
  fromDateKey,
  todayKey,
  onClose,
}: {
  task: Task | null;
  /** Set when moving a task that is already on a day. */
  fromDateKey?: string;
  todayKey: string;
  onClose: () => void;
}) {
  const { state, actions } = useSecondBrain();
  const loadOf = useDayLoad(todayKey);
  const { schedule, dialog } = useScheduler(todayKey);
  const plannedOn = task ? (getPlannedDays(state.dailyPlans).get(task.id) ?? []) : [];
  const removable = [...new Set([...(fromDateKey ? [fromDateKey] : []), ...plannedOn.filter((d) => d >= todayKey)])];
  const weeks = [
    { label: 'This week', days: getWeekKeys(todayKey).filter((d) => d >= todayKey) },
    { label: 'Next week', days: getWeekKeys(addDaysDateKey(todayKey, 7)) },
  ];

  return (
    <>
      <DashDialog
        open={task !== null}
        onOpenChange={(open) => !open && onClose()}
        title={fromDateKey ? 'Move to another day' : 'Add to your week'}
      >
        {task && (
          <div>
            <p className="text-sm leading-relaxed text-muted">
              <span className="text-text">{task.title}</span>,{' '}
              {isLongTask(task)
                ? `one ${minutesForDay(task)}m session of ${formatMinutesCompact(task.estimateMinutes)}. You can add more on other days.`
                : formatMinutesCompact(task.estimateMinutes)}
            </p>
            {weeks.map((week) => (
              <section key={week.label} className="mt-4">
                <h3 className="text-sm text-muted">{week.label}</h3>
                <ul className="mt-1 divide-y divide-[rgba(243,236,228,0.08)]">
                  {week.days.map((dateKey) => {
                    const { planned, capacity } = loadOf(dateKey);
                    const here = plannedOn.includes(dateKey);
                    return (
                      <li key={dateKey}>
                        <button
                          type="button"
                          disabled={here}
                          onClick={() => {
                            if (schedule({ task, dateKey, fromDateKey })) onClose();
                          }}
                          className="flex min-h-[44px] w-full items-center gap-3 rounded-md px-1 text-left text-sm text-text enabled:hover:bg-surface"
                        >
                          {here ? (
                            <Check className="h-4 w-4 text-muted" strokeWidth={1.6} aria-hidden="true" />
                          ) : (
                            <Plus className="h-4 w-4 text-muted" strokeWidth={1.6} aria-hidden="true" />
                          )}
                          <span className="flex-1">
                            {shortDay(dateKey)}
                            {dateKey === todayKey && <span className="text-ember"> Today</span>}
                            {here && <span className="text-muted"> Already here</span>}
                          </span>
                          <span className="font-num text-[13px] text-muted">
                            {formatMinutesCompact(planned)} of {formatMinutesCompact(capacity)}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
            {removable.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-2 hairline-t pt-4">
                {removable.map((dateKey) => (
                  <button
                    key={dateKey}
                    type="button"
                    onClick={() => {
                      actions.unscheduleTask(task.id, dateKey);
                      onClose();
                    }}
                    className="dash-secondary gap-2"
                  >
                    <X className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
                    Take off {shortDay(dateKey)}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        {dialog}
      </DashDialog>
    </>
  );
}
