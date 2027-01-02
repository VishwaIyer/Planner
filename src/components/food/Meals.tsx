'use client';

import { Check, Minus, Plus } from 'lucide-react';
import { computeDayNutrition, mealLabel } from '@/lib/domain/nutrition';
import type { MealPlanItem } from '@/lib/schemas';
import { useSecondBrain } from '@/lib/store/useSecondBrain';

/** Today's planned meals. A tick logs the meal. */
export function MealTicks({ meals, todayKey }: { meals: MealPlanItem[]; todayKey: string }) {
  const { state, actions } = useSecondBrain();
  return (
    <ul className="divide-y divide-[rgba(243,236,228,0.08)]">
      {meals.map((meal) => {
        const log = state.foodLogs.find((l) => l.dateKey === todayKey && l.planItemId === meal.id);
        return (
          <li key={meal.id} className="flex items-start gap-2 py-1">
            <button
              type="button"
              role="checkbox"
              aria-checked={Boolean(log)}
              aria-label={`${meal.title}, eaten`}
              onClick={() =>
                log
                  ? actions.deleteFoodLog(log.id)
                  : actions.addFoodLog({
                      dateKey: todayKey, slot: meal.slot, title: meal.title, kcal: meal.kcal, proteinG: meal.proteinG, planItemId: meal.id,
                    })
              }
              className="-ml-2.5 flex h-11 w-11 shrink-0 items-center justify-center"
            >
              <span className="dash-check" data-done={Boolean(log)}>
                <Check className="h-3.5 w-3.5" strokeWidth={2.4} />
              </span>
            </button>
            <MealText meal={meal} />
          </li>
        );
      })}
    </ul>
  );
}

export function MealText({ meal }: { meal: MealPlanItem }) {
  const numbers = [meal.kcal !== null && `${meal.kcal} kcal`, meal.proteinG !== null && `${meal.proteinG} g`].filter(Boolean);
  return (
    <div className="min-w-0 flex-1 py-1.5">
      <p className="flex flex-wrap justify-between gap-x-3 text-[13px] text-muted">
        <span>{mealLabel(meal)}</span>
        <span className="font-num">{numbers.join(', ')}</span>
      </p>
      <p className="text-sm leading-snug text-text">
        {meal.title}
        {meal.details && <span className="text-muted">, {meal.details}</span>}
      </p>
    </div>
  );
}

/** What you've logged today, against the plan's target when there is one. */
export function DayTotals({ todayKey }: { todayKey: string }) {
  const { state } = useSecondBrain();
  const target = state.trainingPlan?.programme.food;
  const { kcal, proteinG, mealsLogged, mealsWithoutKcal } = computeDayNutrition(state.foodLogs, todayKey);
  if (!target) {
    if (mealsLogged === 0) return null;
    return (
      <p className="font-num text-[13px] text-muted">
        {mealsLogged} {mealsLogged === 1 ? 'meal' : 'meals'} logged
        {kcal !== null && `, ${kcal} kcal`}
        {proteinG !== null && `, ${proteinG} g protein`}
        {kcal !== null && mealsWithoutKcal > 0 && ` (${mealsWithoutKcal} without calories)`}
      </p>
    );
  }
  const rows = [
    { name: 'kcal', eaten: kcal ?? 0, of: target.kcal },
    { name: 'g protein', eaten: proteinG ?? 0, of: target.proteinG },
  ];
  return (
    <div className="grid grid-cols-2 gap-4">
      {rows.map((r) => (
        <div key={r.name}>
          <p className="font-num text-[13px] text-muted">
            <span className="text-base text-text">{r.eaten.toLocaleString('en-IE')}</span> of {r.of.toLocaleString('en-IE')} {r.name}
          </p>
          <span className="dash-track mt-1.5" aria-hidden="true">
            <span style={{ transform: `scaleX(${Math.min(1, r.eaten / Math.max(1, r.of))})` }} />
          </span>
        </div>
      ))}
      {mealsWithoutKcal > 0 && <p className="col-span-2 text-[13px] text-muted">{mealsWithoutKcal} logged without calories</p>}
    </div>
  );
}

export function WaterCounter({ todayKey }: { todayKey: string }) {
  const { state, actions } = useSecondBrain();
  const water = state.waterGlasses[todayKey] ?? 0;
  return (
    <div className="flex items-center" role="group" aria-label="Glasses of water today">
      <button
        type="button"
        aria-label="One glass less"
        disabled={water === 0}
        onClick={() => actions.setWaterGlasses(todayKey, water - 1)}
        className="dash-icon-button disabled:opacity-40"
      >
        <Minus className="h-3.5 w-3.5" strokeWidth={1.8} />
      </button>
      <span aria-live="polite" className="min-w-[88px] text-center text-[13px] text-muted">
        <span className="font-num text-text">{water}</span> {water === 1 ? 'glass' : 'glasses'} water
      </span>
      <button
        type="button"
        aria-label="One glass more"
        onClick={() => actions.setWaterGlasses(todayKey, water + 1)}
        className="dash-icon-button"
      >
        <Plus className="h-3.5 w-3.5" strokeWidth={1.8} />
      </button>
    </div>
  );
}

/** "Cook today" on the plan's cooking days, including the day before it starts. */
export function CookToday({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <p className="hairline-t py-2.5 text-[13px] leading-relaxed text-muted">
      <span className="text-ember">Cook today:</span> {text}
    </p>
  );
}
