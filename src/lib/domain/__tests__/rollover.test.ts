import { describe, expect, it } from 'vitest';
import type { Task } from '@/lib/schemas';
import { applyTaskRollover, resolveBlockedRollover } from '../rollover';

const baseTask: Task = {
  id: 't1',
  title: 'Finish distributed systems lab',
  goalId: 'goal-ai-job',
  courseId: null,
  sectionId: null,
  courseOrder: null,
  estimated: false,
  difficulty: null,
  topic: '',
  estimateMinutes: 90,
  actualMinutes: 0,
  energy: 'deep',
  dueDateKey: null,
  status: 'today',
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
};

describe('rollover engine', () => {
  it('increments rollover count and blocks on the 3rd rollover', () => {
    const r1 = applyTaskRollover(baseTask);
    expect(r1.rolloverCount).toBe(1);
    expect(r1.rolloverBlocked).toBe(false);

    const r2 = applyTaskRollover(r1);
    expect(r2.rolloverCount).toBe(2);
    expect(r2.rolloverBlocked).toBe(false);

    const r3 = applyTaskRollover(r2);
    expect(r3.rolloverCount).toBe(3);
    expect(r3.rolloverBlocked).toBe(true);
  });

  it('resolves blocked task via do_first_tomorrow, shrink_to_25m, or drop with reason', () => {
    const blocked = applyTaskRollover(applyTaskRollover(applyTaskRollover(baseTask)));

    const pinned = resolveBlockedRollover(blocked, {
      action: 'do_first_tomorrow',
      tomorrowDateKey: '2027-01-12',
    });
    expect(pinned.rolloverBlocked).toBe(false);
    expect(pinned.doFirstDateKey).toBe('2027-01-12');

    const shrunk = resolveBlockedRollover(blocked, { action: 'shrink_to_25m' });
    expect(shrunk.rolloverBlocked).toBe(false);
    expect(shrunk.estimateMinutes).toBe(25);

    expect(() => resolveBlockedRollover(blocked, { action: 'drop', reason: '   ' })).toThrow();

    const dropped = resolveBlockedRollover(blocked, {
      action: 'drop',
      reason: 'Superseded by newer benchmark',
    });
    expect(dropped.status).toBe('dropped');
    expect(dropped.droppedReason).toBe('Superseded by newer benchmark');
  });
});
