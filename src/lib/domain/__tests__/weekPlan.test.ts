import { describe, expect, it } from 'vitest';
import { TaskSchema, type DailyPlan, type Task } from '@/lib/schemas';
import {
  changeStatus, getDayTasks, getPlanCandidates, getUnfinishedEarlier, getWeekKeys, minutesForDay, minutesOverCapacity, moveWithinDay,
  scheduleTask, setTaskDone, toggleDayTask, unscheduleTask, type Planning,
} from '../dayPlan';

const NOW = '2027-01-01T09:00:00Z';
const FRI = '2027-01-01';
const SAT = '2027-01-02';
const SUN = '2027-01-03';
const THU = '2026-12-31';

const task = (id: string, patch: Partial<Task> = {}): Task =>
  TaskSchema.parse({ id, title: id, createdAt: NOW, updatedAt: NOW, ...patch });
const start = (...tasks: Task[]): Planning => ({ dailyPlans: {}, tasks });
const put = (p: Planning, taskId: string, dateKey: string, more = {}) =>
  scheduleTask(p, { taskId, dateKey, todayKey: FRI, capacityMinutes: 360, ...more }, NOW);
const tick = (p: Planning, taskId: string, dateKey: string) =>
  toggleDayTask(p, { taskId, dateKey, todayKey: FRI, capacityMinutes: 360 }, NOW);
const on = (p: Planning, dateKey: string) =>
  getDayTasks(p, new Map(p.tasks.map((t) => [t.id, t])), dateKey, FRI).map((i) => `${i.task.id}${i.done ? ' done' : ''}`);
const status = (p: Planning, id: string) => p.tasks.find((t) => t.id === id)?.status;

describe('week plan', () => {
  it('runs Monday to Sunday', () => {
    expect(getWeekKeys(FRI)).toEqual([
      '2026-12-28', '2026-12-29', '2026-12-30', THU, FRI, SAT, SUN,
    ]);
    expect(getWeekKeys(SUN)[0]).toBe('2026-12-28');
    expect(getWeekKeys('2027-01-04')[0]).toBe('2027-01-04');
  });

  it('keeps an ordinary task on one day at a time, with a matching status', () => {
    let p = put(start(task('a'), task('b')), 'a', FRI);
    expect(status(p, 'a')).toBe('today');
    p = put(p, 'a', SAT);
    expect([on(p, FRI), on(p, SAT), status(p, 'a')]).toEqual([[], ['a'], 'week']);
    p = put(p, 'b', SAT, { beforeTaskId: 'a' });
    expect(on(p, SAT)).toEqual(['b', 'a']);
    p = unscheduleTask(p, { taskId: 'a', dateKey: SAT, todayKey: FRI }, NOW);
    expect([on(p, SAT), status(p, 'a')]).toEqual([['b'], 'pool']);
  });

  it('keeps work already marked for today when the day is first planned by hand', () => {
    const p = put(start(task('a', { status: 'today' }), task('b')), 'b', FRI);
    expect(on(p, FRI)).toEqual(['a', 'b']);
    // Planned for Saturday, so it isn't also loose in today.
    expect(on(put(p, 'a', SAT), FRI)).toEqual(['b']);
  });

  it('makes room by taking tasks off the day', () => {
    const p = put(put(start(task('a'), task('b')), 'a', SAT), 'b', SAT, { moveOut: ['a'] });
    expect([on(p, SAT), status(p, 'a')]).toEqual([['b'], 'pool']);
    expect(minutesOverCapacity(330, 30, 360)).toBe(0);
    expect(minutesOverCapacity(330, 45, 360)).toBe(15);
  });

  it('reorders within a day', () => {
    const p = ['a', 'b', 'c'].reduce((acc, id) => put(acc, id, SAT), start(task('a'), task('b'), task('c')));
    const moved = moveWithinDay(p, { dateKey: SAT, fromTaskId: 'c', toTaskId: 'a', todayKey: FRI, capacityMinutes: 360 }, NOW);
    expect(on(moved, SAT)).toEqual(['c', 'a', 'b']);
  });

  it('ticks and unticks a task on its day', () => {
    let p = tick(put(start(task('a')), 'a', FRI), 'a', FRI);
    expect([on(p, FRI), status(p, 'a')]).toEqual([['a done'], 'done']);
    p = tick(p, 'a', FRI);
    expect([on(p, FRI), status(p, 'a')]).toEqual([['a'], 'today']);
    p = setTaskDone(setTaskDone(p, 'a', true, FRI, NOW), 'a', false, FRI, NOW);
    expect([on(p, FRI), status(p, 'a')]).toEqual([['a'], 'today']);
  });

  it('gives a whole course one session a day, on several days, and never finishes it for you', () => {
    const long = task('long', { courseId: 'c', estimateMinutes: 1200 });
    expect(minutesForDay(long)).toBe(90);
    expect(minutesForDay({ ...long, estimateMinutes: 180 })).toBe(180);
    expect(minutesForDay({ ...long, courseId: null, estimateMinutes: 300 })).toBe(300);
    let p = put(put(start(long), 'long', FRI), 'long', SAT);
    p = tick(p, 'long', FRI);
    expect([on(p, FRI), on(p, SAT), status(p, 'long')]).toEqual([['long done'], ['long'], 'week']);
    // Dragging one session moves only that one.
    p = put(p, 'long', SUN, { fromDateKey: SAT });
    expect([on(p, FRI), on(p, SAT), on(p, SUN)]).toEqual([['long done'], [], ['long']]);
  });

  it('keeps days and board columns in step', () => {
    const move = (p: Planning, to: Task['status']) => changeStatus(p, { taskId: 'a', status: to, todayKey: FRI, capacityMinutes: 360 }, NOW);
    const planned = put(start(task('a')), 'a', SAT);
    expect([on(move(planned, 'today'), FRI), on(move(planned, 'today'), SAT)]).toEqual([['a'], []]);
    expect([on(move(planned, 'pool'), SAT), status(move(planned, 'pool'), 'a')]).toEqual([[], 'pool']);
    expect([on(move(planned, 'week'), SAT), status(move(planned, 'week'), 'a')]).toEqual([['a'], 'week']);
    const today = move(planned, 'today');
    expect([on(move(today, 'week'), FRI), status(move(today, 'week'), 'a')]).toEqual([[], 'week']);
  });

  it('finds what was left unfinished, unless it is planned again', () => {
    const plan = (ids: string[], done: string[] = []): DailyPlan => ({
      dateKey: THU, capacityMinutes: 360, approved: true, commitments: [], completedBlockIds: done, reflection: '', generatedAt: NOW,
      blocks: ids.map((taskId) => ({ taskId, startTime: '09:00', durationMinutes: 45, isTopThree: false, reason: '', score: 0 })),
    });
    const p: Planning = {
      dailyPlans: { [THU]: plan(['left', 'again', 'finished'], ['finished']) },
      tasks: [task('left'), task('again'), task('finished', { status: 'done' })],
    };
    const left = (x: Planning) => getUnfinishedEarlier(x, new Map(x.tasks.map((t) => [t.id, t])), FRI).map((u) => u.task.id);
    expect(left(p)).toEqual(['left', 'again']);
    expect(left(put(p, 'again', SAT))).toEqual(['left']);
  });

  it('proposes your own tasks and only the next few of each course', () => {
    const course = { id: 'c', name: 'C', goalId: null, category: 'ai' as const, driveUrl: '', sourceFile: '', notes: '', createdAt: NOW, updatedAt: NOW,
      sections: [{ id: 's', title: 'S', order: 0 }] };
    const inCourse = [0, 1, 2, 3, 4].map((n) => task(`c${n}`, { courseId: 'c', sectionId: 's', courseOrder: n, ...(n === 0 ? { status: 'done' } : {}) }));
    const p = put(start(task('mine'), ...inCourse), 'c1', SAT);
    expect(getPlanCandidates([course], p, 2).map((t) => t.id)).toEqual(['mine', 'c2', 'c3']);
  });
});
