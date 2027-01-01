import type { DailyPlan, PlannedBlock, Roadmap, RoadmapStep, Task } from '@/lib/schemas';
import { addDaysDateKey } from './recall';

/** Steps longer than this are whole courses or projects, so a day gets one session at a time. */
const LONG_STEP_MINUTES = 180;
const SESSION_MINUTES = 90;

export const isLongStep = (step: RoadmapStep): boolean => step.estimateMinutes > LONG_STEP_MINUTES;

/** Minutes a step takes out of one day. */
export const minutesForDay = (step: RoadmapStep): number =>
  isLongStep(step) ? SESSION_MINUTES : step.estimateMinutes;

function toBlock(task: Task, reason: string): PlannedBlock {
  return {
    taskId: task.id,
    startTime: '09:00',
    durationMinutes: task.estimateMinutes,
    isTopThree: task.isTopThree,
    reason,
    score: 0,
  };
}

/**
 * Returns today's plan, or builds one from tasks already marked today/doing,
 * so adding a first block by hand never hides work that was already on the screen.
 */
export function ensureDayPlan(
  plan: DailyPlan | undefined,
  tasks: Task[],
  dateKey: string,
  capacityMinutes: number,
  nowIso: string,
): DailyPlan {
  if (plan && plan.blocks.length > 0) return plan;
  return {
    dateKey,
    approved: true,
    capacityMinutes,
    commitments: plan?.commitments ?? [],
    blocks: tasks
      .filter((t) => t.status === 'today' || t.status === 'doing')
      .map((t) => toBlock(t, 'Scheduled directly into Today on your Tasks board.')),
    completedBlockIds: [],
    reflection: plan?.reflection ?? '',
    generatedAt: nowIso,
  };
}

/** Minutes the day would exceed capacity by if `addMinutes` were added. 0 means it fits. */
export function minutesOverCapacity(
  plannedMinutes: number,
  addMinutes: number,
  capacityMinutes: number,
): number {
  return Math.max(0, plannedMinutes + addMinutes - capacityMinutes);
}

export function addTaskToPlan(plan: DailyPlan, task: Task, reason: string): DailyPlan {
  if (plan.blocks.some((b) => b.taskId === task.id)) return plan;
  return { ...plan, blocks: [...plan.blocks, toBlock(task, reason)] };
}

export function movePlanBlock(plan: DailyPlan, fromTaskId: string, toTaskId: string): DailyPlan {
  const from = plan.blocks.findIndex((b) => b.taskId === fromTaskId);
  const to = plan.blocks.findIndex((b) => b.taskId === toTaskId);
  if (from === -1 || to === -1 || from === to) return plan;
  const blocks = plan.blocks.slice();
  const [moved] = blocks.splice(from, 1);
  if (!moved) return plan;
  blocks.splice(to, 0, moved);
  return { ...plan, blocks };
}

/**
 * Keeps a roadmap step's tick in line with the task that was created from it.
 * Finishing one session of a long step doesn't finish the step; you tick that yourself.
 */
export function syncRoadmapStepDone(
  roadmaps: Roadmap[],
  task: Task | undefined,
  done: boolean,
  nowIso: string,
): Roadmap[] {
  if (!task?.roadmapId || !task.roadmapStepId) return roadmaps;
  return roadmaps.map((rm) =>
    rm.id !== task.roadmapId
      ? rm
      : {
          ...rm,
          updatedAt: nowIso,
          phases: rm.phases.map((p) => ({
            ...p,
            steps: p.steps.map((s) =>
              s.id === task.roadmapStepId && s.done !== done && !isLongStep(s)
                ? { ...s, done, completedAt: done ? nowIso : null }
                : s,
            ),
          })),
        },
  );
}

export interface RoadmapTrayStep {
  roadmapId: string;
  phaseId: string;
  phaseTitle: string;
  step: RoadmapStep;
}

/** The next unfinished steps of a roadmap, in phase order, leaving out steps already in today's plan. */
export function getNextRoadmapSteps(
  roadmap: Roadmap,
  plannedTaskIds: Set<string>,
  limit: number,
): RoadmapTrayStep[] {
  return [...roadmap.phases]
    .sort((a, b) => a.order - b.order)
    .flatMap((phase) =>
      phase.steps
        .filter((s) => !s.done && !(s.sentTaskId && plannedTaskIds.has(s.sentTaskId)))
        .map((step) => ({
          roadmapId: roadmap.id,
          phaseId: phase.id,
          phaseTitle: phase.title,
          step,
        })),
    )
    .slice(0, limit);
}

/** Ignores case, accents and curly quotes, so "kadane's" finds "Kadane’s". */
const searchable = (text: string): string =>
  text.normalize('NFD').replace(/\p{M}/gu, '').replace(/[‘’]/g, "'").toLowerCase();

/** Every unfinished step whose title, topic or phase contains all the words, in roadmap order. */
export function searchRoadmapSteps(
  roadmap: Roadmap,
  plannedTaskIds: Set<string>,
  query: string,
): RoadmapTrayStep[] {
  const words = searchable(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  return getNextRoadmapSteps(roadmap, plannedTaskIds, Infinity).filter((item) => {
    const text = searchable(`${item.step.title} ${item.step.pattern} ${item.phaseTitle}`);
    return words.every((w) => text.includes(w));
  });
}

export function getRoadmapProgress(roadmap: Roadmap): { done: number; total: number } {
  const steps = roadmap.phases.flatMap((p) => p.steps);
  return { done: steps.filter((s) => s.done).length, total: steps.length };
}

export interface DayCompletion {
  dateKey: string;
  /** null when that day had no plan, which is different from a plan with nothing finished. */
  percent: number | null;
}

/** Plan completion for the seven days ending today. */
export function getWeekCompletion(
  plans: Record<string, DailyPlan>,
  tasks: Task[],
  todayKey: string,
): DayCompletion[] {
  const doneTaskIds = new Set(tasks.filter((t) => t.status === 'done').map((t) => t.id));
  return Array.from({ length: 7 }, (_, i) => {
    const dateKey = addDaysDateKey(todayKey, i - 6);
    const plan = plans[dateKey];
    if (!plan || !plan.approved || plan.blocks.length === 0) return { dateKey, percent: null };
    const done = plan.blocks.filter(
      (b) =>
        plan.completedBlockIds.includes(b.taskId) ||
        (dateKey === todayKey && doneTaskIds.has(b.taskId)),
    ).length;
    return { dateKey, percent: Math.round((done / plan.blocks.length) * 100) };
  });
}
