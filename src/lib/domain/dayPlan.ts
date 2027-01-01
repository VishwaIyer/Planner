import type { Course, DailyPlan, PlannedBlock, Task } from '@/lib/schemas';
import { buildOutlines, getNextCourseTasks } from './courses';
import { weekdayIndexOfDateKey } from './habits';
import { addDaysDateKey } from './recall';
import { isOpen } from './tasks';

/** Course tasks longer than this are whole courses or projects, so a day gets one session at a time. */
const LONG_COURSE_TASK_MINUTES = 180;
const LONGEST_BLOCK_MINUTES = 480;
const SESSION_MINUTES = 90;

export const isLongTask = (task: Task): boolean =>
  task.estimateMinutes > (task.courseId ? LONG_COURSE_TASK_MINUTES : LONGEST_BLOCK_MINUTES);

/** Minutes a task takes out of one day. */
export const minutesForDay = (task: Task): number => (isLongTask(task) ? SESSION_MINUTES : task.estimateMinutes);

// ---------------------------------------------------------------- Dates

/** Monday to Sunday of the week this day is in. */
export function getWeekKeys(dateKey: string): string[] {
  const monday = addDaysDateKey(dateKey, -weekdayIndexOfDateKey(dateKey));
  return Array.from({ length: 7 }, (_, i) => addDaysDateKey(monday, i));
}

export function formatDateKey(dateKey: string, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat('en-IE', { ...options, timeZone: 'UTC' }).format(new Date(`${dateKey}T12:00:00Z`));
}

/** "Fri 1 Jan" */
export const shortDay = (dateKey: string): string =>
  `${formatDateKey(dateKey, { weekday: 'short' })} ${formatDateKey(dateKey, { day: 'numeric' })} ${formatDateKey(dateKey, { month: 'short' })}`;

// ---------------------------------------------------------------- Reading plans

export interface Planning {
  dailyPlans: Record<string, DailyPlan>;
  tasks: Task[];
}

export interface DayTask {
  task: Task;
  block: PlannedBlock;
  done: boolean;
}

const has = (plan: DailyPlan | undefined, taskId: string): boolean =>
  plan?.blocks.some((b) => b.taskId === taskId) ?? false;

const isBlockDone = (plan: DailyPlan | undefined, task: Task): boolean =>
  task.status === 'done' || (plan?.completedBlockIds.includes(task.id) ?? false);

function toBlock(task: Task, reason: string): PlannedBlock {
  return {
    taskId: task.id,
    startTime: '09:00',
    durationMinutes: minutesForDay(task),
    isTopThree: task.isTopThree,
    reason,
    score: 0,
  };
}

/** Every day each task is planned on, earliest first. */
export function getPlannedDays(plans: Record<string, DailyPlan>): Map<string, string[]> {
  const days = new Map<string, string[]>();
  for (const dateKey of Object.keys(plans).sort()) {
    for (const { taskId } of plans[dateKey]?.blocks ?? []) {
      const list = days.get(taskId);
      if (list) list.push(dateKey);
      else days.set(taskId, [dateKey]);
    }
  }
  return days;
}

/** Tasks marked for today without having been put on any day. They show in today's list. */
function looseBlocks({ dailyPlans, tasks }: Planning): PlannedBlock[] {
  const loose = tasks.filter((t) => t.status === 'today' || t.status === 'doing');
  if (loose.length === 0) return [];
  const planned = getPlannedDays(dailyPlans);
  return loose.filter((t) => !planned.has(t.id)).map((t) => toBlock(t, 'You marked this for today.'));
}

export function getDayTasks(
  planning: Planning,
  taskMap: ReadonlyMap<string, Task>,
  dateKey: string,
  todayKey: string,
): DayTask[] {
  const plan = planning.dailyPlans[dateKey];
  const blocks = [...(plan?.blocks ?? []), ...(dateKey === todayKey ? looseBlocks(planning) : [])];
  return blocks.flatMap((block) => {
    const task = taskMap.get(block.taskId);
    if (!task || task.status === 'dropped') return [];
    return [{ task, block: { ...block, durationMinutes: minutesForDay(task) }, done: isBlockDone(plan, task) }];
  });
}

/** Minutes the day would exceed capacity by if `addMinutes` were added. 0 means it fits. */
export function minutesOverCapacity(plannedMinutes: number, addMinutes: number, capacityMinutes: number): number {
  return Math.max(0, plannedMinutes + addMinutes - capacityMinutes);
}

/** Unfinished tasks from the last four weeks that aren't planned again yet, oldest first. */
export function getUnfinishedEarlier(
  { dailyPlans }: Planning,
  taskMap: ReadonlyMap<string, Task>,
  todayKey: string,
): Array<{ task: Task; dateKey: string }> {
  const since = addDaysDateKey(todayKey, -28);
  const found: Array<{ task: Task; dateKey: string }> = [];
  for (const [taskId, days] of getPlannedDays(dailyPlans)) {
    const last = days[days.length - 1];
    const task = taskMap.get(taskId);
    if (!last || !task || last >= todayKey || last < since || !isOpen(task)) continue;
    if (!isBlockDone(dailyPlans[last], task)) found.push({ task, dateKey: last });
  }
  return found.sort((a, b) => a.dateKey.localeCompare(b.dateKey));
}

/** What a proposed day may choose from: your own tasks, and the next few of each course. */
export function getPlanCandidates(courses: Course[], planning: Planning, perCourse = 3): Task[] {
  const planned = new Set(getPlannedDays(planning.dailyPlans).keys());
  const outlines = buildOutlines(courses, planning.tasks);
  return [
    ...outlines.own.filter((t) => isOpen(t) && !planned.has(t.id)),
    ...outlines.courses.flatMap((o) => getNextCourseTasks(o, planned, perCourse)),
  ];
}

// ---------------------------------------------------------------- Changing plans

/** The status an unfinished task has because of the days it is planned on. */
function statusFromPlans(task: Task, plans: Record<string, DailyPlan>, todayKey: string): Task['status'] {
  if (!isOpen(task)) return task.status;
  const today = plans[todayKey];
  if (has(today, task.id)) {
    if (isBlockDone(today, task)) return 'week';
    return task.status === 'doing' ? 'doing' : 'today';
  }
  return Object.keys(plans).some((key) => key > todayKey && has(plans[key], task.id)) ? 'week' : 'pool';
}

function withStatuses(
  { dailyPlans, tasks }: Planning,
  ids: ReadonlySet<string>,
  todayKey: string,
  nowIso: string,
): Planning {
  return {
    dailyPlans,
    tasks: tasks.map((t) => {
      if (!ids.has(t.id)) return t;
      const status = statusFromPlans(t, dailyPlans, todayKey);
      return status === t.status ? t : { ...t, status, updatedAt: nowIso };
    }),
  };
}

function withoutTask(plan: DailyPlan, taskId: string): DailyPlan {
  return {
    ...plan,
    blocks: plan.blocks.filter((b) => b.taskId !== taskId),
    completedBlockIds: plan.completedBlockIds.filter((id) => id !== taskId),
  };
}

/** The day's plan, holding anything already marked for today, so planning by hand never hides work. */
function openDay(planning: Planning, dateKey: string, todayKey: string, capacityMinutes: number, nowIso: string): DailyPlan {
  const plan = planning.dailyPlans[dateKey];
  return {
    dateKey,
    approved: true,
    commitments: [],
    completedBlockIds: [],
    reflection: '',
    generatedAt: nowIso,
    ...plan,
    capacityMinutes,
    blocks: [...(plan?.blocks ?? []), ...(dateKey === todayKey ? looseBlocks(planning) : [])],
  };
}

export interface ScheduleInput {
  taskId: string;
  dateKey: string;
  todayKey: string;
  capacityMinutes: number;
  /** The day it is being moved from. */
  fromDateKey?: string;
  /** Put it ahead of this task; otherwise it goes last. */
  beforeTaskId?: string;
  /** Tasks to take off the day to make room. */
  moveOut?: string[];
}

/**
 * Puts a task on a day. An ordinary task is on one day at a time, so it leaves any other upcoming day.
 * A long course can have a session on as many days as you like.
 */
export function scheduleTask(planning: Planning, input: ScheduleInput, nowIso: string): Planning {
  const { taskId, dateKey, todayKey, capacityMinutes, fromDateKey, beforeTaskId, moveOut = [] } = input;
  const task = planning.tasks.find((t) => t.id === taskId);
  if (!task || !isOpen(task)) return planning;

  const plans = { ...planning.dailyPlans };
  let day = openDay(planning, dateKey, todayKey, capacityMinutes, nowIso);
  const block = day.blocks.find((b) => b.taskId === taskId) ?? toBlock(task, 'You planned this.');
  for (const id of moveOut) day = withoutTask(day, id);
  const others = day.blocks.filter((b) => b.taskId !== taskId);
  const at = others.findIndex((b) => b.taskId === beforeTaskId);
  others.splice(at === -1 ? others.length : at, 0, block);

  for (const [key, plan] of Object.entries(plans)) {
    const leaves = key === fromDateKey || (!isLongTask(task) && key >= todayKey);
    if (key !== dateKey && leaves && has(plan, taskId)) plans[key] = withoutTask(plan, taskId);
  }
  plans[dateKey] = { ...day, blocks: others, completedBlockIds: day.completedBlockIds.filter((id) => id !== taskId) };
  return withStatuses({ dailyPlans: plans, tasks: planning.tasks }, new Set([taskId, ...moveOut]), todayKey, nowIso);
}

export function unscheduleTask(
  planning: Planning,
  { taskId, dateKey, todayKey }: { taskId: string; dateKey: string; todayKey: string },
  nowIso: string,
): Planning {
  const plan = planning.dailyPlans[dateKey];
  const dailyPlans = plan
    ? { ...planning.dailyPlans, [dateKey]: withoutTask(plan, taskId) }
    : planning.dailyPlans;
  return withStatuses({ dailyPlans, tasks: planning.tasks }, new Set([taskId]), todayKey, nowIso);
}

/** Finishes a task, or opens it again on whatever day it is planned. */
export function setTaskDone(planning: Planning, taskId: string, done: boolean, todayKey: string, nowIso: string): Planning {
  const today = planning.dailyPlans[todayKey];
  const dailyPlans =
    today && has(today, taskId)
      ? {
          ...planning.dailyPlans,
          [todayKey]: {
            ...today,
            completedBlockIds: [...today.completedBlockIds.filter((id) => id !== taskId), ...(done ? [taskId] : [])],
          },
        }
      : planning.dailyPlans;
  const tasks = planning.tasks.map((t): Task => {
    if (t.id !== taskId) return t;
    if (done) return { ...t, status: 'done', completedAt: nowIso, updatedAt: nowIso };
    const open: Task = { ...t, status: 'pool', completedAt: null, updatedAt: nowIso };
    return { ...open, status: statusFromPlans(open, dailyPlans, todayKey) };
  });
  return { dailyPlans, tasks };
}

/**
 * Ticks a task on a day. For a long course that means the session is done, not the course:
 * you finish the course itself in Tasks.
 */
export function toggleDayTask(
  planning: Planning,
  input: { taskId: string; dateKey: string; todayKey: string; capacityMinutes: number },
  nowIso: string,
): Planning {
  const { taskId, dateKey, todayKey, capacityMinutes } = input;
  const task = planning.tasks.find((t) => t.id === taskId);
  if (!task) return planning;
  const day = openDay(planning, dateKey, todayKey, capacityMinutes, nowIso);
  const done = !isBlockDone(day, task);
  const completedBlockIds = [...day.completedBlockIds.filter((id) => id !== taskId), ...(done ? [taskId] : [])];
  const next: Planning = {
    dailyPlans: { ...planning.dailyPlans, [dateKey]: { ...day, completedBlockIds } },
    tasks: planning.tasks,
  };
  if (isLongTask(task) && task.status !== 'done') return withStatuses(next, new Set([taskId]), todayKey, nowIso);
  return {
    dailyPlans: next.dailyPlans,
    tasks: setTaskDone(next, taskId, done, todayKey, nowIso).tasks,
  };
}

/** Sets an open task's status by hand, and changes its days to match, so the two never disagree. */
export function changeStatus(
  planning: Planning,
  input: { taskId: string; status: Task['status']; todayKey: string; capacityMinutes: number },
  nowIso: string,
): Planning {
  const { taskId, status, todayKey, capacityMinutes } = input;
  const days = (getPlannedDays(planning.dailyPlans).get(taskId) ?? []).filter((d) => d >= todayKey);
  const forToday = status === 'today' || status === 'doing';
  let next = planning;
  if (forToday && days.length > 0 && !days.includes(todayKey)) {
    next = scheduleTask(next, { taskId, dateKey: todayKey, todayKey, capacityMinutes }, nowIso);
  } else if (!forToday) {
    const leaving = status === 'week' ? days.filter((d) => d === todayKey) : days;
    for (const dateKey of leaving) next = unscheduleTask(next, { taskId, dateKey, todayKey }, nowIso);
  }
  return {
    ...next,
    tasks: next.tasks.map((t) => (t.id === taskId && t.status !== status ? { ...t, status, updatedAt: nowIso } : t)),
  };
}

/** Changes the order within one day. */
export function moveWithinDay(
  planning: Planning,
  input: { dateKey: string; fromTaskId: string; toTaskId: string; todayKey: string; capacityMinutes: number },
  nowIso: string,
): Planning {
  const day = openDay(planning, input.dateKey, input.todayKey, input.capacityMinutes, nowIso);
  const from = day.blocks.findIndex((b) => b.taskId === input.fromTaskId);
  const to = day.blocks.findIndex((b) => b.taskId === input.toTaskId);
  if (from === -1 || to === -1 || from === to) return planning;
  const blocks = day.blocks.slice();
  blocks.splice(to, 0, ...blocks.splice(from, 1));
  return { ...planning, dailyPlans: { ...planning.dailyPlans, [input.dateKey]: { ...day, blocks } } };
}

/** Removes tasks that no longer exist from every day. */
export function dropFromPlans(plans: Record<string, DailyPlan>, ids: ReadonlySet<string>): Record<string, DailyPlan> {
  return Object.fromEntries(
    Object.entries(plans).map(([key, plan]) => [
      key,
      plan.blocks.some((b) => ids.has(b.taskId))
        ? {
            ...plan,
            blocks: plan.blocks.filter((b) => !ids.has(b.taskId)),
            completedBlockIds: plan.completedBlockIds.filter((id) => !ids.has(id)),
          }
        : plan,
    ]),
  );
}
