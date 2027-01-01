import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Habit, SecondBrainState, Task } from '@/lib/schemas';
import { TaskSchema } from '@/lib/schemas';
import { migrateState } from '@/lib/store/migrate';
import { createInitialSecondBrainState } from '@/lib/store/seedDefaults';
import { loadPersistedState } from '@/lib/store/storage';
import { computeDayScore, computeHabitStreak, getHabitWeek, weekdayIndexOfDateKey } from '../habits';
import { computeDayNutrition, getMealsForDate, parseMealPlanJson } from '../nutrition';

const NOW = '2027-01-01T09:00:00Z';

function habit(weekdays = [0, 1, 2, 3, 4, 5, 6]): Habit {
  return { id: 'h', title: 'Read', weekdays, archived: false, createdAt: NOW };
}

function task(id: string, patch: Partial<Task> = {}): Task {
  return TaskSchema.parse({ id, title: id, createdAt: NOW, updatedAt: NOW, ...patch });
}

describe('habits', () => {
  it('uses Monday as day 0', () => {
    expect(weekdayIndexOfDateKey('2027-01-01')).toBe(4);
    expect(weekdayIndexOfDateKey('2027-01-04')).toBe(0);
  });

  it('counts a streak without breaking on an unticked today', () => {
    const done = new Set(['2027-01-05', '2027-01-06']);
    expect(computeHabitStreak(habit(), done, '2027-01-07')).toBe(2);
    expect(computeHabitStreak(habit(), new Set([...done, '2027-01-07']), '2027-01-07')).toBe(3);
    expect(computeHabitStreak(habit(), done, '2027-01-08')).toBe(0);
  });

  it('skips unscheduled days', () => {
    const monWedFri = habit([0, 2, 4]);
    const done = new Set(['2027-01-04', '2027-01-06', '2027-01-08']);
    expect(computeHabitStreak(monWedFri, done, '2027-01-10')).toBe(3);
  });

  it('stays correct across both Dublin clock changes', () => {
    expect(
      computeHabitStreak(habit(), new Set(['2027-03-27', '2027-03-28', '2027-03-29']), '2027-03-29'),
    ).toBe(3);
    expect(
      computeHabitStreak(habit(), new Set(['2027-10-30', '2027-10-31', '2027-11-01']), '2027-11-01'),
    ).toBe(3);
  });

  it('scores tasks and scheduled habits equally, and leaves an empty day at night', () => {
    const friday = '2027-01-01';
    const log = { id: 'h_x', habitId: 'h', dateKey: friday };
    expect(computeDayScore([], [], [], friday)).toEqual({ done: 0, total: 0, ratio: 0 });
    expect(computeDayScore([{ done: true }, { done: false }, { done: false }], [habit()], [log], friday).ratio).toBe(0.5);
    // Not due today, archived, or ticked on another day: none of these count.
    expect(computeDayScore([], [habit([0])], [log], friday).total).toBe(0);
    expect(computeDayScore([], [{ ...habit(), archived: true }], [log], friday).total).toBe(0);
    expect(computeDayScore([], [habit()], [{ ...log, dateKey: '2026-12-31' }], friday).done).toBe(0);
  });

  it('returns a Monday-first week', () => {
    const week = getHabitWeek(habit(), new Set(['2026-12-31']), '2027-01-01');
    expect(week.map((d) => d.dateKey)[0]).toBe('2026-12-28');
    expect(week.filter((d) => d.done)).toHaveLength(1);
    expect(week.filter((d) => d.isFuture)).toHaveLength(2);
  });
});

describe('nutrition', () => {
  const base = { dateKey: '2027-01-01', slot: 'lunch' as const, planItemId: null, createdAt: NOW };

  it('distinguishes unknown from zero and flags partial totals', () => {
    expect(computeDayNutrition([], '2027-01-01').kcal).toBeNull();
    const day = computeDayNutrition(
      [
        { ...base, id: '1', title: 'Dal', kcal: 400, proteinG: 20 },
        { ...base, id: '2', title: 'Fruit', kcal: null, proteinG: null },
      ],
      '2027-01-01',
    );
    expect(day).toEqual({ kcal: 400, proteinG: 20, mealsLogged: 2, mealsWithoutKcal: 1 });
  });

  it('orders the day’s meals by slot', () => {
    const meal = { weekday: 4, details: '', kcal: null, proteinG: null };
    const meals = getMealsForDate(
      [
        { ...meal, id: 'd', slot: 'dinner', title: 'D' },
        { ...meal, id: 'b', slot: 'breakfast', title: 'B' },
        { ...meal, id: 'x', slot: 'lunch', title: 'X', weekday: 0 },
      ],
      '2027-01-01',
    );
    expect(meals.map((m) => m.id)).toEqual(['b', 'd']);
  });
});

describe('food plan import', () => {
  it('gives the same meal the same id, and explains what is wrong', () => {
    const raw = '[{"weekday":0,"slot":"lunch","title":"दाल चावल"},{"weekday":0,"slot":"lunch","title":"Dal"}]';
    const first = parseMealPlanJson(raw);
    expect(first).toEqual(parseMealPlanJson(raw));
    expect(first.ok && new Set(first.meals.map((m) => m.id)).size).toBe(2);
    expect(parseMealPlanJson('{oops').ok).toBe(false);
    const bad = parseMealPlanJson('[{"weekday":9,"slot":"lunch","title":"X"}]');
    expect(!bad.ok && bad.error).toContain('Meal 1, weekday');
  });
});

/** Data exactly as version 1 of the app saved it: none of the newer fields exist. */
function versionOneData(): Record<string, unknown> {
  const s = createInitialSecondBrainState(NOW) as SecondBrainState & Record<string, unknown>;
  const { habits, habitLogs, mealPlan, foodLogs, waterGlasses, quickLinks, courseTracks, courses, ...rest } = s;
  void [habits, habitLogs, mealPlan, foodLogs, waterGlasses, quickLinks, courseTracks, courses];
  const { dashboardHeading, dashboardBackground, customBackgroundUrl, ...settings } = s.settings;
  void [dashboardHeading, dashboardBackground, customBackgroundUrl];
  return {
    ...rest,
    roadmaps: [],
    version: 1,
    settings: { ...settings, todayLayout: 'split' },
    tasks: [task('keep-me')],
    chessLinks: s.chessLinks.filter((l) => l.id !== 'chess-circlechess'),
  };
}

describe('saved data', () => {
  let store: Map<string, string>;

  beforeEach(() => {
    store = new Map();
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => void store.set(k, v),
        removeItem: (k: string) => void store.delete(k),
      },
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('moves the old default background to the sunrise once, and keeps any other choice', () => {
    const saved = (version: number, dashboardBackground: 'art' | 'sunset') => {
      const s = createInitialSecondBrainState(NOW);
      return migrateState({ ...s, version, settings: { ...s.settings, dashboardBackground } }).settings.dashboardBackground;
    };
    expect(saved(3, 'art')).toBe('sunrise');
    expect(saved(3, 'sunset')).toBe('sunset');
    expect(saved(4, 'art')).toBe('art');
  });

  it('puts Chess.com where the Chess curriculum was, once, and keeps the other links', () => {
    const s = createInitialSecondBrainState(NOW);
    const old = { id: 'chess-drive-curriculum', label: 'Chess curriculum', url: 'https://example.com/old' };
    const mine = { id: 'mine', label: 'Mine', url: 'https://example.com/mine' };
    for (const version of [1, 9]) {
      const ids = migrateState({ ...s, version, chessLinks: [mine, old] }).chessLinks.map((l) => l.id);
      expect(ids.slice(0, 2)).toEqual(['mine', 'chess-com']);
      expect(ids.filter((id) => id === 'chess-com')).toHaveLength(1);
    }
  });

  it('upgrades version 1 data without losing anything', async () => {
    store.set('second-brain-2027-state-v1', JSON.stringify(versionOneData()));
    const res = await loadPersistedState();
    expect(res.rejectedRaw).toBeNull();
    expect(res.state?.tasks.map((t) => t.id)).toEqual(['keep-me']);
    expect(res.state?.settings.todayLayout).toBe('dashboard');
    expect(res.state?.chessLinks.some((l) => l.label === 'CircleChess')).toBe(true);
    expect(res.state?.courseTracks).toHaveLength(8);
  });

  it('does not switch the layout again after the upgrade', () => {
    const s = createInitialSecondBrainState(NOW);
    const chosen = { ...s, settings: { ...s.settings, todayLayout: 'stage' as const } };
    expect(migrateState(chosen).settings.todayLayout).toBe('stage');
  });

  it('keeps an untouched copy of data it cannot read', async () => {
    const broken = '{"version":1,"tasks":"oops"}';
    store.set('second-brain-2027-state-v1', broken);
    const res = await loadPersistedState();
    expect(res.state).toBeNull();
    expect(res.rejectedRaw).toBe(broken);
    expect(res.safeToSave).toBe(true);
    expect(store.get('second-brain-2027-unreadable-copy')).toBe(broken);
  });

  it('refuses to save over unreadable data when it cannot be copied', async () => {
    store.set('second-brain-2027-state-v1', '{bad');
    window.localStorage.setItem = () => {
      throw new Error('quota');
    };
    const res = await loadPersistedState();
    expect(res.safeToSave).toBe(false);
    expect(res.rejectedRaw).toBe('{bad');
  });
});
