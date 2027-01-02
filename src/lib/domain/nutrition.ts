import { z } from 'zod';
import { MealPlanItemSchema, type FoodLog, type MealPlanItem, type MealSlot } from '@/lib/schemas';
import { weekdayIndexOfDateKey } from './habits';

export const MEAL_SLOTS: Array<{ value: MealSlot; label: string }> = [
  { value: 'breakfast', label: 'Breakfast' },
  { value: 'lunch', label: 'Lunch' },
  { value: 'snack', label: 'Snack' },
  { value: 'dinner', label: 'Dinner' },
];

export interface DayNutrition {
  /** null when nothing logged today carries a value, so the UI never shows an invented zero. */
  kcal: number | null;
  proteinG: number | null;
  mealsLogged: number;
  /** Logged meals that have no calorie figure, so totals can be labelled as partial. */
  mealsWithoutKcal: number;
}

function sumKnown(values: Array<number | null>): number | null {
  const known = values.filter((v): v is number => v !== null);
  return known.length === 0 ? null : known.reduce((sum, v) => sum + v, 0);
}

export function computeDayNutrition(logs: FoodLog[], dateKey: string): DayNutrition {
  const today = logs.filter((l) => l.dateKey === dateKey);
  return {
    kcal: sumKnown(today.map((l) => l.kcal)),
    proteinG: sumKnown(today.map((l) => l.proteinG)),
    mealsLogged: today.length,
    mealsWithoutKcal: today.filter((l) => l.kcal === null).length,
  };
}

const MealImportSchema = z.array(MealPlanItemSchema.omit({ id: true })).min(1);

export type MealImportResult = { ok: true; meals: MealPlanItem[] } | { ok: false; error: string };

/** Ids come from the day, slot and name, so importing an edited file updates meals instead of doubling them. */
export function parseMealPlanJson(raw: string): MealImportResult {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return { ok: false, error: 'That isn’t valid JSON. Check for a missing comma or bracket.' };
  }
  const parsed = MealImportSchema.safeParse(json);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const where = typeof issue?.path[0] === 'number' ? `Meal ${issue.path[0] + 1}` : 'The file';
    const field = issue?.path[1] ? `, ${String(issue.path[1])}` : '';
    return { ok: false, error: `${where}${field}: ${issue?.message ?? 'not recognised'}` };
  }
  const meals = parsed.data.map((m) => {
    const slug = m.title.trim().toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '-');
    return { ...m, id: `meal_${m.weekday}_${m.slot}_${slug}` };
  });
  return { ok: true, meals: [...new Map(meals.map((m) => [m.id, m])).values()] };
}

/** Where your own meals fall among a plan's numbered ones. */
const SLOT_ORDER: Record<MealSlot, number> = { breakfast: 1.5, lunch: 3.5, snack: 4, dinner: 5.5 };

export const mealLabel = (meal: MealPlanItem): string =>
  meal.label ?? MEAL_SLOTS.find((s) => s.value === meal.slot)?.label ?? meal.slot;

/** The day's meals in order. `foodWeek` is null until a training plan starts, so its meals stay out until then. */
export function getMealsForDate(plan: MealPlanItem[], dateKey: string, foodWeek: number | null = null): MealPlanItem[] {
  const weekday = weekdayIndexOfDateKey(dateKey);
  const order = (m: MealPlanItem) => m.order ?? SLOT_ORDER[m.slot];
  return plan
    .filter((m) => m.weekday === weekday)
    .filter((m) => (foodWeek === null ? !m.programmeId : !m.weeks || m.weeks.includes(foodWeek)))
    .sort((a, b) => order(a) - order(b));
}
