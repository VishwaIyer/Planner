import type { FitnessLog, MealPlanItem, Programme, ProgrammeDay, ProgrammeMove, TrainingPlan } from '@/lib/schemas';
import { addDaysDateKey } from './recall';
import { weekdayIndexOfDateKey } from './habits';

const daysBetween = (from: string, to: string): number =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

// ---------------------------------------------------------------- Loading

/** A new plan, or a newer copy of the one you have with your dates, weights, tests and ticks kept. */
export function withProgramme(current: TrainingPlan | null, programme: Programme): TrainingPlan {
  if (current?.programme.id === programme.id) return { ...current, programme };
  return { programme, startKey: programme.startKey, repeatedWeeks: [], loads: {}, tests: {}, bought: [] };
}

/** Swaps in the plan's meals. Meals you added yourself are left alone. */
export function withProgrammeMeals(meals: MealPlanItem[], programme: Programme): MealPlanItem[] {
  return [
    ...meals.filter((m) => !m.programmeId),
    ...programme.food.meals.map((m) => ({
      ...m,
      id: `${programme.id}_${m.weekday}_${m.order ?? m.slot}_${m.weeks?.[0] ?? 'all'}`,
      programmeId: programme.id,
    })),
  ];
}

// ---------------------------------------------------------------- Weeks

export const weekCount = (programme: Programme): number => programme.run.minutes.length;

/** The training week done in each calendar week, so a repeated week appears twice. */
export function getSchedule({ programme, repeatedWeeks }: TrainingPlan): number[] {
  return Array.from({ length: weekCount(programme) }, (_, i) => i + 1).flatMap((week) =>
    Array.from({ length: 1 + repeatedWeeks.filter((r) => r === week).length }, () => week),
  );
}

export type PlanPosition =
  | { status: 'before'; daysToGo: number }
  | { status: 'on'; calendarWeek: number; week: number; weekday: number }
  | { status: 'after'; calendarWeek: number };

/** Where a date falls in the plan. `calendarWeek` counts from 1 and keeps going when a week is repeated. */
export function getPosition(plan: TrainingPlan, dateKey: string): PlanPosition {
  const days = daysBetween(plan.startKey, dateKey);
  if (days < 0) return { status: 'before', daysToGo: -days };
  const calendarWeek = Math.floor(days / 7) + 1;
  const week = getSchedule(plan)[calendarWeek - 1];
  return week === undefined ? { status: 'after', calendarWeek } : { status: 'on', calendarWeek, week, weekday: days % 7 };
}

export const dateOf = (plan: TrainingPlan, calendarWeek: number, weekday: number): string =>
  addDaysDateKey(plan.startKey, (calendarWeek - 1) * 7 + weekday);

/** The Monday of the week a date is in. */
export const mondayOf = (dateKey: string): string => addDaysDateKey(dateKey, -weekdayIndexOfDateKey(dateKey));

/** Meals and shopping follow the calendar, so they carry on when a training week is repeated. Null before the start. */
export function getFoodWeek(plan: TrainingPlan | null, dateKey: string): number | null {
  if (!plan) return null;
  const position = getPosition(plan, dateKey);
  return position.status === 'before' ? null : ((position.calendarWeek - 1) % weekCount(plan.programme)) + 1;
}

/** The cooking job for a day, if it has one. It starts the day before the plan does. */
export function getCookingToday(plan: TrainingPlan | null, dateKey: string): string | null {
  if (!plan || dateKey < addDaysDateKey(plan.startKey, -1)) return null;
  const weekday = weekdayIndexOfDateKey(dateKey);
  return plan.programme.food.cookDays.find((c) => c.weekday === weekday)?.text ?? null;
}

// ---------------------------------------------------------------- Sessions

export const phaseIndex = (programme: Programme, week: number): number =>
  Math.max(0, programme.phases.findLastIndex((p) => week >= p.fromWeek));

/** Picks the entry for a week from a list that has one for every week, one for each phase, or just one. */
export function forWeek(programme: Programme, values: string[], week: number): string {
  if (values.length === 1) return values[0]!;
  const index = values.length === weekCount(programme) ? week - 1 : phaseIndex(programme, week);
  return values[index] ?? values[values.length - 1]!;
}

/** "3 × 10 each" becomes "2 × 10 each". There is always at least one set. */
export const dropOneSet = (sets: string): string =>
  sets.replace(/^(\d+)(?= ×)/, (n) => String(Math.max(1, Number(n) - 1)));

export interface SessionMove {
  move: ProgrammeMove;
  sets: string;
  cue: string;
}

export interface Session {
  day: ProgrammeDay;
  lighter: boolean;
  note: string;
  moves: SessionMove[];
}

export function getSession(programme: Programme, week: number, weekday: number): Session {
  const day = programme.days[weekday]!;
  const lighter = programme.lighterWeeks.includes(week);
  return {
    day,
    lighter,
    note: [day.note, day.weekNotes[String(week)]].filter(Boolean).join(' '),
    moves: day.moves
      .filter((m) => week >= m.fromWeek && week <= m.toWeek)
      .map((move) => {
        const sets = forWeek(programme, move.sets, week);
        return { move, sets: lighter && day.dropsASet ? dropOneSet(sets) : sets, cue: forWeek(programme, move.cue, week) };
      }),
  };
}

export const sessionLogKey = (plan: TrainingPlan, calendarWeek: number, weekday: number): string =>
  `${plan.programme.id}:${dateOf(plan, calendarWeek, weekday)}`;

/** What Mark done writes in the training log. Weighted moves are only listed when you entered a weight. */
export function buildSessionLog(
  plan: TrainingPlan,
  calendarWeek: number,
  weekday: number,
  todayKey: string,
): Omit<FitnessLog, 'id' | 'createdAt'> {
  const { day, moves } = getSession(plan.programme, getSchedule(plan)[calendarWeek - 1] ?? 1, weekday);
  const planned = dateOf(plan, calendarWeek, weekday);
  return {
    dateKey: planned < todayKey ? planned : todayKey,
    templateId: sessionLogKey(plan, calendarWeek, weekday),
    sessionType: day.sessionType,
    title: day.name,
    durationMinutes: day.minutes,
    intensity: day.intensity,
    isHardLeg: day.isHardLeg,
    isHardRun: day.isHardRun,
    lifts: moves.flatMap(({ move, sets }) => {
      const load = plan.loads[move.key];
      const parts = /^(\d+) × (\d+)/.exec(sets);
      if (!move.weighed || load === undefined || !parts) return [];
      return [{ id: `lift_${move.key}`, exercise: move.name, sets: Number(parts[1]), reps: Number(parts[2]), loadKg: load }];
    }),
    run: null,
    sleepHours: null,
    feeling: null,
    notes: day.sessionType === 'strength' ? '' : moves.map(({ move, sets }) => `${move.name}: ${sets}`).join('. '),
  };
}

// ---------------------------------------------------------------- Tests

export const testKey = (key: string, index: number): string => `${key}|${index}`;

/** The day a set of tests opens. The first is the day before the plan starts. */
export function testDate(plan: TrainingPlan, index: number): string {
  const week = plan.programme.tests.weeks[index] ?? 0;
  if (week === 0) return addDaysDateKey(plan.startKey, -1);
  return dateOf(plan, getSchedule(plan).indexOf(week) + 1, 0);
}

export const testLabel = (week: number): string => (week === 0 ? 'Start' : `Week ${week}`);

/** The newest set of tests that has opened and still has gaps. Opens the first set a few days early. */
export function getDueTest(plan: TrainingPlan, todayKey: string): number | null {
  const { weeks, items } = plan.programme.tests;
  const open = weeks.map((_, i) => i).filter((i) => i === 0 || testDate(plan, i) <= todayKey);
  const latest = open[open.length - 1];
  if (latest === undefined) return null;
  return items.some((t) => plan.tests[testKey(t.key, latest)] === undefined) ? latest : null;
}

// ---------------------------------------------------------------- Shopping

export function getShop(programme: Programme, foodWeek: number) {
  const { everyWeek, lists } = programme.shop;
  const items = [...everyWeek, ...lists[(foodWeek - 1) % lists.length]!];
  return { items, totalCents: items.reduce((sum, i) => sum + i.cents, 0) };
}

/** Every week that uses the same list, such as 1, 5 and 9. */
export const weeksSharingList = (programme: Programme, list: number): number[] =>
  Array.from({ length: weekCount(programme) }, (_, i) => i + 1).filter((w) => (w - 1) % programme.shop.lists.length === list);

/** Ticks belong to the week they were bought for, known by its Monday. */
export const boughtKey = (mondayKey: string, name: string): string => `${mondayKey}|${name}`;

export const formatCents = (cents: number): string => `€${(cents / 100).toFixed(2)}`;
