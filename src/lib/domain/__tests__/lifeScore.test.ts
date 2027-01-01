import { describe, expect, it } from 'vitest';
import { DEFAULT_GOALS } from '@/lib/store/seedDefaults';
import { computeLifeScore } from '../lifeScore';

describe('lifeScore', () => {
  it('computes weekly hours done vs intended and identifies the most neglected goal calmly', () => {
    // Wednesday 2027-01-06
    const now = new Date('2027-01-06T18:00:00Z');
    const report = computeLifeScore({
      goals: DEFAULT_GOALS,
      tasks: [],
      timeLogs: [
        {
          id: 'l1',
          taskId: null,
          goalId: 'goal-ai-job',
          dateKey: '2027-01-05',
          startedAt: '2027-01-05T09:00:00Z',
          endedAt: '2027-01-05T12:00:00Z',
          durationMinutes: 180,
          note: '',
        },
      ],
      now,
    });

    expect(report.weekStartKey).toBe('2027-01-04'); // Monday
    const aiJob = report.scores.find((s) => s.goalId === 'goal-ai-job');
    expect(aiJob?.doneHours).toBe(3);
    expect(aiJob?.daysSinceLastTouched).toBe(1);

    // Next highest priority untouched goal is goal-ai-consulting
    expect(report.neglectedGoal?.goalId).toBe('goal-ai-consulting');
    expect(report.factualSummary).toContain('0h of 8h');
    expect(report.suggestedNextStep.length).toBeGreaterThan(10);
  });
});
