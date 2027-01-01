import { describe, expect, it } from 'vitest';
import { DEFAULT_GOALS } from '@/lib/store/seedDefaults';
import type { Task } from '@/lib/schemas';
import { computeEstimateInsights } from '../estimates';

function makeDoneTask(id: string, goalId: string, est: number, act: number): Task {
  return {
    id,
    title: `Task ${id}`,
    goalId,
    courseId: null,
    sectionId: null,
    courseOrder: null,
    estimated: false,
    difficulty: null,
    topic: '',
    estimateMinutes: est,
    actualMinutes: act,
    energy: 'deep',
    dueDateKey: null,
    status: 'done',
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
    completedAt: '2027-01-02T09:00:00Z',
    updatedAt: '2027-01-02T09:00:00Z',
  };
}

describe('honest estimates calibration', () => {
  it('waits until 5 completed tasks per goal before suggesting a multiplier', () => {
    const tasks = [
      makeDoneTask('1', 'goal-video', 30, 48),
      makeDoneTask('2', 'goal-video', 30, 48),
      makeDoneTask('3', 'goal-video', 30, 48),
      makeDoneTask('4', 'goal-video', 30, 48),
    ];

    const beforeFive = computeEstimateInsights(tasks, DEFAULT_GOALS);
    const videoBefore = beforeFive.find((i) => i.goalId === 'goal-video');
    expect(videoBefore?.suggestion).toBeNull();

    const afterFive = computeEstimateInsights(
      [...tasks, makeDoneTask('5', 'goal-video', 30, 48)],
      DEFAULT_GOALS
    );
    const videoAfter = afterFive.find((i) => i.goalId === 'goal-video');
    expect(videoAfter?.multiplier).toBe(1.6);
    expect(videoAfter?.suggestion).toContain('1.6x');
  });
});
