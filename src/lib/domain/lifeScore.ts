import type { Goal, Task, TimeLog } from '@/lib/schemas';
import { getDublinParts, getMondayWeekdayIndex } from './time';

export interface GoalLifeScore {
  goalId: string;
  title: string;
  shortTag: string;
  priority: number;
  intendedHours: number;
  doneHours: number;
  ratio: number; // 0..1+
  daysSinceLastTouched: number | null;
}

export interface LifeScoreReport {
  weekStartKey: string;
  scores: GoalLifeScore[];
  neglectedGoal: GoalLifeScore | null;
  factualSummary: string;
  suggestedNextStep: string;
}

function dateKeyToUtcMs(key: string): number {
  const [y, m, d] = key.split('-').map(Number);
  return Date.UTC(y ?? 2027, (m ?? 1) - 1, d ?? 1);
}

export function getMondayWeekStartKey(date: Date = new Date()): string {
  const parts = getDublinParts(date);
  const offset = getMondayWeekdayIndex(date);
  const ms = Date.UTC(parts.year, parts.month - 1, parts.day - offset);
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

/**
 * Computes weekly Life Score per active goal:
 * - hours done vs intended
 * - days since last touched
 * - names the single most neglected goal with a calm, non-shaming fact and one next step.
 */
export function computeLifeScore(input: {
  goals: Goal[];
  tasks: Task[];
  timeLogs: TimeLog[];
  now?: Date;
}): LifeScoreReport {
  const now = input.now ?? new Date();
  const todayKey = getDublinParts(now).dateKey;
  const todayMs = dateKeyToUtcMs(todayKey);
  const weekStartKey = getMondayWeekStartKey(now);
  const weekStartMs = dateKeyToUtcMs(weekStartKey);

  const activeGoals = input.goals
    .filter((g) => !g.archived)
    .sort((a, b) => a.priority - b.priority);

  const scores: GoalLifeScore[] = activeGoals.map((goal) => {
    const goalLogs = input.timeLogs.filter((l) => l.goalId === goal.id);
    const weekMinutes = goalLogs
      .filter((l) => {
        const ms = dateKeyToUtcMs(l.dateKey);
        return ms >= weekStartMs && ms <= todayMs;
      })
      .reduce((sum, l) => sum + l.durationMinutes, 0);

    // Also find last touched date across timeLogs or completed tasks
    let latestTouchMs: number | null = null;
    for (const l of goalLogs) {
      const ms = dateKeyToUtcMs(l.dateKey);
      if (latestTouchMs === null || ms > latestTouchMs) latestTouchMs = ms;
    }
    for (const t of input.tasks) {
      if (t.goalId === goal.id && t.completedAt) {
        const key = getDublinParts(new Date(t.completedAt)).dateKey;
        const ms = dateKeyToUtcMs(key);
        if (latestTouchMs === null || ms > latestTouchMs) latestTouchMs = ms;
      }
    }

    const daysSinceLastTouched =
      latestTouchMs === null ? null : Math.max(0, Math.round((todayMs - latestTouchMs) / 86_400_000));

    const doneHours = Number((weekMinutes / 60).toFixed(2));
    const intendedHours = goal.weeklyTargetHours;
    const ratio = intendedHours > 0 ? Number((doneHours / intendedHours).toFixed(2)) : 1;

    return {
      goalId: goal.id,
      title: goal.title,
      shortTag: goal.shortTag,
      priority: goal.priority,
      intendedHours,
      doneHours,
      ratio,
      daysSinceLastTouched,
    };
  });

  // Identify the most neglected goal (lowest ratio, tie-break by highest priority)
  const neglectedGoal =
    [...scores].sort((a, b) => {
      if (a.ratio !== b.ratio) return a.ratio - b.ratio;
      return a.priority - b.priority;
    })[0] ?? null;

  if (!neglectedGoal) {
    return {
      weekStartKey,
      scores,
      neglectedGoal: null,
      factualSummary: 'No active goals configured yet.',
      suggestedNextStep: 'Add your 2027 goals in Settings.',
    };
  }

  const touchedPhrase =
    neglectedGoal.daysSinceLastTouched === null
      ? 'not logged yet this year'
      : neglectedGoal.daysSinceLastTouched === 0
        ? 'last touched today'
        : `last touched ${neglectedGoal.daysSinceLastTouched} ${neglectedGoal.daysSinceLastTouched === 1 ? 'day' : 'days'} ago`;

  const factualSummary = `${neglectedGoal.title} is at ${neglectedGoal.doneHours}h of ${neglectedGoal.intendedHours}h this week (${touchedPhrase}).`;

  const nextTask = input.tasks.find(
    (t) =>
      t.goalId === neglectedGoal.goalId &&
      t.status !== 'done' &&
      t.status !== 'dropped' &&
      !t.rolloverBlocked
  );

  const suggestedNextStep = nextTask
    ? `Schedule one ${Math.min(nextTask.estimateMinutes, 45)}m block for "${nextTask.title}".`
    : `Add one concrete 30m task tagged #${neglectedGoal.shortTag} for tomorrow.`;

  return {
    weekStartKey,
    scores,
    neglectedGoal,
    factualSummary,
    suggestedNextStep,
  };
}
