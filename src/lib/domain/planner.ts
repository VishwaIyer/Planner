import type {
  Commitment,
  DailyPlan,
  Goal,
  PlannedBlock,
  PlannerWeights,
  Task,
} from '@/lib/schemas';
import { minutesForDay } from './dayPlan';

export interface AutoPlannerInput {
  dateKey: string;
  capacityMinutes: number;
  commitments?: Commitment[];
  tasks: Task[];
  goals: Goal[];
  weights?: Partial<PlannerWeights>;
  /** Map of goalId -> ratio of weekly target completed so far (0.0 = untouched, 1.0 = on target) */
  goalWeeklyProgress?: Record<string, number>;
  startHour?: number;
}

export interface ScoredTask {
  task: Task;
  score: number;
  reason: string;
}

const DEFAULT_WEIGHTS: PlannerWeights = {
  goalPriority: 3,
  dueUrgency: 3,
  goalNeglect: 2.5,
  courseOrder: 1.5,
  rolloverBoost: 2,
};

function daysBetweenDateKeys(fromKey: string, toKey: string): number {
  const [y1, m1, d1] = fromKey.split('-').map(Number);
  const [y2, m2, d2] = toKey.split('-').map(Number);
  const t1 = Date.UTC(y1 ?? 2027, (m1 ?? 1) - 1, d1 ?? 1);
  const t2 = Date.UTC(y2 ?? 2027, (m2 ?? 1) - 1, d2 ?? 1);
  return Math.round((t2 - t1) / 86_400_000);
}

function formatClockMinutes(totalMinutes: number): string {
  const wrapped = ((totalMinutes % 1440) + 1440) % 1440;
  const hh = Math.floor(wrapped / 60);
  const mm = wrapped % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

/**
 * Scores a single eligible task and produces one plain-English sentence explaining why it was picked.
 */
export function scoreTaskForPlan(
  task: Task,
  ctx: {
    dateKey: string;
    goalMap: Map<string, Goal>;
    maxPriority: number;
    weights: PlannerWeights;
    goalWeeklyProgress: Record<string, number>;
  }
): ScoredTask {
  const goal = task.goalId ? ctx.goalMap.get(task.goalId) : undefined;
  const w = ctx.weights;

  // 1. Goal priority (priority 1 -> 1.0, lowest -> ~0.15)
  const priorityNorm = goal
    ? (ctx.maxPriority - goal.priority + 1) / Math.max(1, ctx.maxPriority)
    : 0.3;
  const priorityScore = priorityNorm * 10 * w.goalPriority;

  // 2. Due-date urgency
  let urgencyScore = 0;
  let urgencyReason = '';
  if (task.dueDateKey) {
    const daysLeft = daysBetweenDateKeys(ctx.dateKey, task.dueDateKey);
    if (daysLeft < 0) {
      urgencyScore = 12 * w.dueUrgency;
      urgencyReason = 'it is overdue';
    } else if (daysLeft === 0) {
      urgencyScore = 10 * w.dueUrgency;
      urgencyReason = 'it is due today';
    } else if (daysLeft === 1) {
      urgencyScore = 8 * w.dueUrgency;
      urgencyReason = 'it is due tomorrow';
    } else if (daysLeft <= 3) {
      urgencyScore = 6 * w.dueUrgency;
      urgencyReason = `it is due in ${daysLeft} days`;
    } else if (daysLeft <= 7) {
      urgencyScore = 3 * w.dueUrgency;
    }
  }

  // 3. Goal neglect this week
  const progress = task.goalId ? (ctx.goalWeeklyProgress[task.goalId] ?? 0) : 0.5;
  const neglectNorm = Math.max(0, Math.min(1, 1 - progress));
  const neglectScore = neglectNorm * 8 * w.goalNeglect;

  // 4. Course order (earlier steps score slightly higher)
  let courseScore = 0;
  if (task.courseOrder !== null) {
    courseScore = Math.max(1, 8 - task.courseOrder * 0.25) * w.courseOrder;
  }

  // 5. Rollover boost (and explicit "do first tomorrow" pin)
  const rolloverScore = Math.min(task.rolloverCount, 2) * 5 * w.rolloverBoost;
  const doFirstBonus = task.doFirstDateKey === ctx.dateKey ? 200 : 0;

  const totalScore = Number(
    (priorityScore + urgencyScore + neglectScore + courseScore + rolloverScore + doFirstBonus).toFixed(2)
  );

  // Build one calm, plain-English sentence explaining the dominant factor
  let reason: string;
  if (doFirstBonus > 0) {
    reason = 'Pinned to do first today after resolving its rollover limit.';
  } else if (urgencyReason) {
    reason = `Picked because ${urgencyReason}${goal ? ` for #${goal.shortTag}` : ''}.`;
  } else if (task.rolloverCount > 0) {
    reason = `Rolled over ${task.rolloverCount === 1 ? 'once' : `${task.rolloverCount} times`} — finishing it clears the backlog.`;
  } else if (goal && neglectNorm >= 0.7) {
    reason = `Keeps #${goal.shortTag} moving since it has been quiet this week.`;
  } else if (task.courseId) {
    reason = `Next in your course${goal ? ` for #${goal.shortTag}` : ''}.`;
  } else if (goal) {
    reason = `High-priority work for your #${goal.priority} goal (#${goal.shortTag}).`;
  } else {
    reason = 'Fits cleanly into today’s remaining capacity.';
  }

  return { task, score: totalScore, reason };
}

/**
 * Deterministic Auto-Planner (PRD Section 5):
 * 1. Capacity minus fixed commitments.
 * 2. Score eligible tasks (excludes done, dropped, and rollover-blocked tasks).
 * 3. Fill to at most 85% of available capacity, leaving 15% as slack.
 * 4. Never schedule more than 2 consecutive deep-work blocks.
 * 5. Mix at least 2 goals on a normal day when candidates from multiple goals exist.
 * 6. Mark up to 3 highest-impact blocks as "the three that matter".
 * 7. Returns a proposal (`approved: false`) — never final until Vishwa approves.
 */
export function proposeDailyPlan(input: AutoPlannerInput): DailyPlan {
  const commitments = input.commitments ?? [];
  const commitmentMinutes = commitments.reduce((sum, c) => sum + c.durationMinutes, 0);
  const availableMinutes = Math.max(0, input.capacityMinutes - commitmentMinutes);
  const fillCapMinutes = Math.floor(availableMinutes * 0.85);

  const weights: PlannerWeights = { ...DEFAULT_WEIGHTS, ...input.weights };
  const goalMap = new Map(input.goals.map((g) => [g.id, g]));
  const maxPriority = input.goals.reduce((max, g) => Math.max(max, g.priority), 6);
  const goalWeeklyProgress = input.goalWeeklyProgress ?? {};

  const eligible = input.tasks.filter(
    (t) => t.status !== 'done' && t.status !== 'dropped' && !t.rolloverBlocked
  );

  const scored = eligible
    .map((task) =>
      scoreTaskForPlan(task, {
        dateKey: input.dateKey,
        goalMap,
        maxPriority,
        weights,
        goalWeeklyProgress,
      })
    )
    .sort((a, b) => b.score - a.score);

  const chosen: ScoredTask[] = [];
  const remaining = [...scored];
  let usedMinutes = 0;
  let consecutiveDeep = 0;
  const representedGoals = new Set<string>();

  const distinctAvailableGoals = new Set(
    scored.map((s) => s.task.goalId).filter((id): id is string => Boolean(id))
  );

  while (remaining.length > 0 && usedMinutes < fillCapMinutes) {
    const budgetLeft = fillCapMinutes - usedMinutes;

    // Need goal diversity? If we already have >= 1 task from 1 goal and other goals exist, prefer a second goal.
    const shouldSeekSecondGoal =
      chosen.length >= 1 &&
      representedGoals.size < 2 &&
      distinctAvailableGoals.size >= 2;

    const pickIndex = remaining.findIndex((cand) => {
      if (minutesForDay(cand.task) > budgetLeft) return false;
      if (consecutiveDeep >= 2 && cand.task.energy === 'deep') return false;
      if (shouldSeekSecondGoal && cand.task.goalId && representedGoals.has(cand.task.goalId)) {
        // Only defer if there actually IS another fitting candidate from a different goal
        const hasAltGoal = remaining.some(
          (other) =>
            minutesForDay(other.task) <= budgetLeft &&
            !(consecutiveDeep >= 2 && other.task.energy === 'deep') &&
            other.task.goalId &&
            !representedGoals.has(other.task.goalId)
        );
        if (hasAltGoal) return false;
      }
      return true;
    });

    if (pickIndex === -1) break;

    const [picked] = remaining.splice(pickIndex, 1);
    if (!picked) break;

    chosen.push(picked);
    usedMinutes += minutesForDay(picked.task);
    if (picked.task.energy === 'deep') {
      consecutiveDeep += 1;
    } else {
      consecutiveDeep = 0;
    }
    if (picked.task.goalId) {
      representedGoals.add(picked.task.goalId);
    }
  }

  // Determine top 3 by score
  const topThreeIds = new Set(
    [...chosen]
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)
      .map((item) => item.task.id)
  );

  let cursorMinutes = (input.startHour ?? 9) * 60;
  const blocks: PlannedBlock[] = chosen.map((item) => {
    const startTime = formatClockMinutes(cursorMinutes);
    cursorMinutes += minutesForDay(item.task) + 10; // 10m breathing transition
    return {
      taskId: item.task.id,
      startTime,
      durationMinutes: minutesForDay(item.task),
      isTopThree: topThreeIds.has(item.task.id),
      reason: item.reason,
      score: item.score,
    };
  });

  return {
    dateKey: input.dateKey,
    approved: false,
    capacityMinutes: input.capacityMinutes,
    commitments,
    blocks,
    completedBlockIds: [],
    reflection: '',
    generatedAt: new Date().toISOString(),
  };
}
