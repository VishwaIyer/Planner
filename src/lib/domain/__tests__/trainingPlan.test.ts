import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ProgrammeSchema } from '@/lib/schemas';
import { readSavedState } from '@/lib/store/migrate';
import { createInitialSecondBrainState } from '@/lib/store/seedDefaults';
import { detectBackToBackHardLegAndRun } from '../fitness';
import { getMealsForDate } from '../nutrition';
import {
  buildSessionLog, dropOneSet, getCookingToday, getDueTest, getFoodWeek, getPosition, getSchedule, getSession, getShop,
  mondayOf, testDate, testKey, weeksSharingList, withProgramme, withProgrammeMeals,
} from '../trainingPlan';
import { samplePlan } from './samplePlan';

const plan = withProgramme(null, samplePlan);

describe('weeks', () => {
  it('finds the week and day before, during and after the plan', () => {
    expect(getPosition(plan, '2027-01-02')).toEqual({ status: 'before', daysToGo: 2 });
    expect(getPosition(plan, '2027-01-04')).toEqual({ status: 'on', calendarWeek: 1, week: 1, weekday: 0 });
    expect(getPosition(plan, '2027-02-14')).toMatchObject({ week: 6, weekday: 6 });
    expect(getPosition(plan, '2027-02-15')).toEqual({ status: 'after', calendarWeek: 7 });
  });

  it('moves later weeks back when a week is repeated, but not the food', () => {
    const repeated = { ...plan, repeatedWeeks: [2] };
    expect(getSchedule(repeated)).toEqual([1, 2, 2, 3, 4, 5, 6]);
    expect(getPosition(repeated, '2027-01-18')).toMatchObject({ calendarWeek: 3, week: 2 });
    expect(getFoodWeek(repeated, '2027-01-18')).toBe(3);
    expect(testDate(repeated, 1)).toBe('2027-01-25');
  });

  it('stays on the right day when the clocks change', () => {
    expect(getPosition({ ...plan, startKey: '2027-03-22' }, '2027-03-29')).toMatchObject({ calendarWeek: 2, weekday: 0 });
    expect(mondayOf('2027-01-10')).toBe('2027-01-04');
  });
});

describe('sessions', () => {
  it('shows only the moves for that week, with its sets', () => {
    expect(getSession(samplePlan, 1, 0).moves.map((m) => [m.move.name, m.sets])).toEqual([
      ['Box squat', '3 × 10'], ['Press', '3 × 10 each'], ['Plank', '1 × 30 s']]);
    expect(getSession(samplePlan, 4, 0).moves.map((m) => m.sets)).toEqual(['4 × 8', '4 × 8 each', '1 × 30 s']);
    expect(getSession(samplePlan, 5, 1).moves[0]!.sets).toBe('5 min');
  });

  it('takes one set off in a lighter week, and never the last one', () => {
    const lighter = getSession(samplePlan, 3, 0);
    expect(lighter.moves.map((m) => m.sets)).toEqual(['2 × 10', '2 × 10 each', '1 × 30 s']);
    expect(lighter.note).toBe('Take it easy.');
    expect(dropOneSet('3 × 8 + 30 s')).toBe('2 × 8 + 30 s');
  });

  it('logs the weights you entered, on the day it was planned or done', () => {
    const log = buildSessionLog({ ...plan, loads: { 'Box squat': 12.5 } }, 1, 0, '2027-01-06');
    expect(log).toMatchObject({ dateKey: '2027-01-04', templateId: 'sample:2027-01-04', title: 'Lift day' });
    expect(log.lifts).toEqual([{ id: 'lift_Box squat', exercise: 'Box squat', sets: 3, reps: 10, loadKg: 12.5 }]);
    expect(buildSessionLog(plan, 1, 1, '2027-01-04').dateKey).toBe('2027-01-04');
  });
});

it('asks for tests until they are all filled in', () => {
  expect(getDueTest(plan, '2027-01-02')).toBe(0);
  expect(testDate(plan, 0)).toBe('2027-01-03');
  const started = { ...plan, tests: { [testKey('pushups', 0)]: 10, [testKey('plank', 0)]: 0 } };
  expect(getDueTest(started, '2027-01-10')).toBeNull();
  expect(getDueTest(started, '2027-01-18')).toBe(1);
});

describe('food', () => {
  const meals = withProgrammeMeals([{ id: 'mine', weekday: 0, slot: 'lunch', title: 'Mine', details: '', kcal: null, proteinG: null }], samplePlan);
  const titles = (week: number | null) => getMealsForDate(meals, '2027-01-04', week).map((m) => m.title);

  it('changes meals by week and keeps your own, in order', () => {
    expect(titles(1)).toEqual(['Toast', 'Mine', 'Soup']);
    expect(titles(2)).toEqual(['Toast', 'Mine', 'Stew']);
    expect(titles(null)).toEqual(['Mine']);
  });

  it('takes turns with the shopping lists', () => {
    expect(getShop(samplePlan, 1).totalCents).toBe(268);
    expect(getShop(samplePlan, 4).items.map((i) => i.name)).toEqual(['Milk', 'Potatoes']);
    expect(weeksSharingList(samplePlan, 0)).toEqual([1, 3, 5]);
  });

  it('starts cooking the day before the plan', () => {
    expect(getCookingToday(plan, '2027-01-03')).toBe('cook beans.');
    expect(getCookingToday(plan, '2026-12-27')).toBeNull();
    expect(getCookingToday(plan, '2027-01-04')).toBeNull();
  });
});

describe('saving', () => {
  it('keeps your progress when the plan is loaded again', () => {
    const used = { ...plan, startKey: '2027-01-11', loads: { Press: 20 }, repeatedWeeks: [1] };
    expect(withProgramme(used, { ...samplePlan, name: 'Newer' })).toEqual({ ...used, programme: { ...samplePlan, name: 'Newer' } });
    const once = withProgrammeMeals([], samplePlan);
    expect(withProgrammeMeals(once, samplePlan)).toEqual(once);
    expect(new Set(once.map((m) => m.id)).size).toBe(once.length);
  });

  it('opens backups made before training plans, and round-trips new ones', () => {
    const state = createInitialSecondBrainState('2027-01-01T09:00:00Z');
    const { trainingPlan: _gone, ...old } = state;
    const opened = readSavedState(JSON.parse(JSON.stringify(old)));
    expect(opened.ok && opened.state.trainingPlan).toBeNull();
    const saved = readSavedState(JSON.parse(JSON.stringify({ ...state, trainingPlan: plan })));
    expect(saved.ok && saved.state.trainingPlan).toEqual(plan);
  });
});

const PRIVATE_PLAN = 'library/training-plan.json';
describe.skipIf(!existsSync(PRIVATE_PLAN))('the plan on this laptop', () => {
  const real = () => ProgrammeSchema.parse(JSON.parse(readFileSync(PRIVATE_PLAN, 'utf8')));

  it('has something to do every day of every week, and meals for every day', () => {
    const own = withProgramme(null, real());
    const meals = withProgrammeMeals([], own.programme);
    expect(new Set(meals.map((m) => m.id)).size).toBe(meals.length);
    own.programme.run.minutes.forEach((_, i) => {
      for (let d = 0; d < 7; d++) {
        const moves = getSession(own.programme, i + 1, d).moves;
        expect(moves.length).toBeGreaterThan(1);
        expect(new Set(moves.map((m) => m.move.key)).size).toBe(moves.length);
        const dateKey = `2027-01-${String(4 + d).padStart(2, '0')}`;
        expect(getMealsForDate(meals, dateKey, i + 1).filter((m) => m.slot === 'dinner')).toHaveLength(1);
      }
    });
  });

  it('never puts hard legs next to hard running', () => {
    const own = withProgramme(null, real());
    const logs = [1, 2].flatMap((w) => [0, 1, 2, 3, 4, 5].map((d) => ({
      ...buildSessionLog(own, w, d, '2027-12-01'), id: `${w}${d}`, createdAt: '2027-01-01T09:00:00Z' })));
    expect(detectBackToBackHardLegAndRun(logs)).toEqual([]);
  });
});
