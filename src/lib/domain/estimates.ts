import type { Goal, Task } from '@/lib/schemas';

export const MIN_TASKS_FOR_CALIBRATION = 5;

export interface GoalEstimateInsight {
  goalId: string;
  goalTitle: string;
  shortTag: string;
  sampleSize: number;
  multiplier: number; // actual / estimated, e.g. 1.6
  suggestion: string | null;
}

/**
 * Compares estimated vs actual time per goal.
 * Once a goal has >= 5 completed tasks with logged actual time,
 * suggests a plain calibration multiplier (e.g. "Video tasks take 1.6x your estimate.").
 */
export function computeEstimateInsights(tasks: Task[], goals: Goal[]): GoalEstimateInsight[] {
  const results: GoalEstimateInsight[] = [];

  for (const goal of goals) {
    const completed = tasks.filter(
      (t) =>
        t.goalId === goal.id &&
        t.status === 'done' &&
        t.estimateMinutes > 0 &&
        t.actualMinutes > 0
    );

    const sampleSize = completed.length;
    if (sampleSize < MIN_TASKS_FOR_CALIBRATION) {
      results.push({
        goalId: goal.id,
        goalTitle: goal.title,
        shortTag: goal.shortTag,
        sampleSize,
        multiplier: 1,
        suggestion: null,
      });
      continue;
    }

    const totalEst = completed.reduce((s, t) => s + t.estimateMinutes, 0);
    const totalAct = completed.reduce((s, t) => s + t.actualMinutes, 0);
    const multiplier = Number((totalAct / Math.max(1, totalEst)).toFixed(2));

    let suggestion: string | null = null;
    if (multiplier >= 1.15) {
      suggestion = `#${goal.shortTag} tasks take you ${multiplier.toFixed(1)}x your estimate — consider padding estimates by ${Math.round((multiplier - 1) * 100)}%.`;
    } else if (multiplier <= 0.85) {
      suggestion = `#${goal.shortTag} tasks take you ${multiplier.toFixed(1)}x your estimate — you finish faster than planned.`;
    } else {
      suggestion = `#${goal.shortTag} estimates are well calibrated (${multiplier.toFixed(1)}x actual).`;
    }

    results.push({
      goalId: goal.id,
      goalTitle: goal.title,
      shortTag: goal.shortTag,
      sampleSize,
      multiplier,
      suggestion,
    });
  }

  return results;
}
