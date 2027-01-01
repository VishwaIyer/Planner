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

const slotOrder = new Map(MEAL_SLOTS.map((s, i) => [s.value, i]));

export function getMealsForDate(plan: MealPlanItem[], dateKey: string): MealPlanItem[] {
  const weekday = weekdayIndexOfDateKey(dateKey);
  return plan
    .filter((m) => m.weekday === weekday)
    .sort((a, b) => (slotOrder.get(a.slot) ?? 0) - (slotOrder.get(b.slot) ?? 0));
}
