import { describe, expect, it } from 'vitest';
import { DEFAULT_GOALS } from '@/lib/store/seedDefaults';
import type { Task } from '@/lib/schemas';
import { proposeDailyPlan } from '../planner';

function makeTask(overrides: Partial<Task> & { id: string; title: string }): Task {
  return {
    goalId: 'goal-ai-job',
    courseId: null,
    sectionId: null,
    courseOrder: null,
    estimated: false,
    difficulty: null,
    topic: '',
    estimateMinutes: 60,
    actualMinutes: 0,
    energy: 'deep',
    dueDateKey: null,
    status: 'pool',
    subtasks: [],
    notes: '',
    links: [],
    rolloverCount: 0,
    rolloverBlocked: false,
    doFirstDateKey: null,
    droppedReason: null,
    assignedAgentId: null,
    isTopThree: false,
    tags: [],
    createdAt: '2027-01-01T08:00:00Z',
    completedAt: null,
    updatedAt: '2027-01-01T08:00:00Z',
    ...overrides,
  };
}

describe('auto-planner', () => {
  it('respects 85% fill cap after subtracting commitments, max 2 consecutive deep blocks, >=2 goals, top 3, and reasons', () => {
    const tasks: Task[] = [
      makeTask({ id: 't1', title: 'ML system design', goalId: 'goal-ai-job', estimateMinutes: 60, energy: 'deep', dueDateKey: '2027-01-10' }),
      makeTask({ id: 't2', title: 'Apply to 3 AI roles', goalId: 'goal-ai-job', estimateMinutes: 60, energy: 'deep' }),
      makeTask({ id: 't3', title: 'Cold outreach emails', goalId: 'goal-ai-consulting', estimateMinutes: 45, energy: 'light' }),
      makeTask({ id: 't4', title: 'Draft consulting pitch', goalId: 'goal-ai-consulting', estimateMinutes: 60, energy: 'deep' }),
      makeTask({ id: 't5', title: 'Edit client clip', goalId: 'goal-video', estimateMinutes: 45, energy: 'light' }),
      makeTask({ id: 't6', title: 'Blocked task', goalId: 'goal-ai-job', estimateMinutes: 30, rolloverBlocked: true }),
    ];

    const plan = proposeDailyPlan({
      dateKey: '2027-01-10',
      capacityMinutes: 360, // 6h weekday
      commitments: [{ id: 'c1', title: 'UCC Lecture', startTime: '11:00', durationMinutes: 60 }],
      tasks,
      goals: DEFAULT_GOALS,
    });

    // Available = 300m, 85% cap = 255m
    const totalPlanned = plan.blocks.reduce((sum, b) => sum + b.durationMinutes, 0);
    expect(plan.approved).toBe(false);
    expect(totalPlanned).toBeLessThanOrEqual(255);

    // Blocked task excluded
    expect(plan.blocks.some((b) => b.taskId === 't6')).toBe(false);

    // Never more than 2 consecutive deep blocks
    const taskMap = new Map(tasks.map((t) => [t.id, t]));
    let streak = 0;
    for (const block of plan.blocks) {
      const energy = taskMap.get(block.taskId)?.energy;
      streak = energy === 'deep' ? streak + 1 : 0;
      expect(streak).toBeLessThanOrEqual(2);
    }

    // At least 2 distinct goals represented
    const goalsPicked = new Set(plan.blocks.map((b) => taskMap.get(b.taskId)?.goalId).filter(Boolean));
    expect(goalsPicked.size).toBeGreaterThanOrEqual(2);

    // Up to 3 marked as top three, and every block has a plain-sentence reason
    const topCount = plan.blocks.filter((b) => b.isTopThree).length;
    expect(topCount).toBe(Math.min(3, plan.blocks.length));
    for (const b of plan.blocks) {
      expect(b.reason.length).toBeGreaterThan(10);
    }
  });
});
