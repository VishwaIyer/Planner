import type { Task } from '@/lib/schemas';

export const ROLLOVER_BLOCK_THRESHOLD = 3;
export const SHRINK_DURATION_MINUTES = 25;

export type RolloverResolution =
  | { action: 'do_first_tomorrow'; tomorrowDateKey: string }
  | { action: 'shrink_to_25m' }
  | { action: 'drop'; reason: string };

/**
 * Increments a missed task's rollover count.
 * On the 3rd rollover (count >= 3), the task is blocked until Vishwa chooses a resolution.
 */
export function applyTaskRollover(task: Task, nowIso: string = new Date().toISOString()): Task {
  if (task.status === 'done' || task.status === 'dropped') return task;
  const nextCount = task.rolloverCount + 1;
  const blocked = nextCount >= ROLLOVER_BLOCK_THRESHOLD;
  return {
    ...task,
    rolloverCount: nextCount,
    rolloverBlocked: blocked,
    status: blocked ? 'pool' : task.status,
    updatedAt: nowIso,
  };
}

/**
 * Applies rollover to all unfinished tasks from a given day's planned block IDs.
 */
export function rolloverMissedTasks(
  tasks: Task[],
  plannedTaskIds: string[],
  nowIso: string = new Date().toISOString()
): Task[] {
  const idSet = new Set(plannedTaskIds);
  return tasks.map((task) => {
    if (!idSet.has(task.id)) return task;
    if (task.status === 'done' || task.status === 'dropped') return task;
    return applyTaskRollover(task, nowIso);
  });
}

/**
 * Resolves a rollover-blocked task via one of the three mandatory choices:
 * - do_first_tomorrow: unblocks and pins to tomorrow's first slot
 * - shrink_to_25m: unblocks and shrinks estimate to 25 minutes
 * - drop: marks task dropped with a required non-empty reason
 */
export function resolveBlockedRollover(
  task: Task,
  resolution: RolloverResolution,
  nowIso: string = new Date().toISOString()
): Task {
  if (resolution.action === 'do_first_tomorrow') {
    return {
      ...task,
      rolloverBlocked: false,
      rolloverCount: 0,
      doFirstDateKey: resolution.tomorrowDateKey,
      status: 'today',
      updatedAt: nowIso,
    };
  }

  if (resolution.action === 'shrink_to_25m') {
    return {
      ...task,
      rolloverBlocked: false,
      rolloverCount: 0,
      estimateMinutes: Math.min(task.estimateMinutes, SHRINK_DURATION_MINUTES),
      status: 'week',
      updatedAt: nowIso,
    };
  }

  const trimmedReason = resolution.reason.trim();
  if (!trimmedReason) {
    throw new Error('Dropping a rolled-over task requires a short reason.');
  }

  return {
    ...task,
    rolloverBlocked: false,
    status: 'dropped',
    droppedReason: trimmedReason,
    updatedAt: nowIso,
  };
}
