'use client';

import { Utensils } from 'lucide-react';
import Link from 'next/link';
import { CookToday, DayTotals, MealTicks, WaterCounter } from '@/components/food/Meals';
import { shortDay } from '@/lib/domain/dayPlan';
import { getMealsForDate } from '@/lib/domain/nutrition';
import { getCookingToday, getFoodWeek } from '@/lib/domain/trainingPlan';
import { useSecondBrain } from '@/lib/store/useSecondBrain';
import { Panel } from './Panel';

export function FoodCard({ todayKey, className }: { todayKey: string; className?: string }) {
  const { state } = useSecondBrain();
  const plan = state.trainingPlan;
  const foodWeek = getFoodWeek(plan, todayKey);
  const meals = getMealsForDate(state.mealPlan, todayKey, foodWeek);
  const waiting = plan !== null && foodWeek === null;

  return (
    <Panel title="Food" icon={Utensils} href="/food" className={className}>
      <div className="-mt-1 mb-1 flex justify-end">
        <WaterCounter todayKey={todayKey} />
      </div>
      <DayTotals todayKey={todayKey} />
      <div className="mt-2">
        {waiting && (
          <div className="flex flex-wrap items-center justify-between gap-2 hairline-t py-2">
            <p className="text-sm text-text">Your food plan starts {shortDay(plan.startKey)}</p>
            <Link href="/food#shopping" className="dash-secondary">
              Shop for week 1
            </Link>
          </div>
        )}
        <CookToday text={getCookingToday(plan, todayKey)} />
        {meals.length > 0 ? (
          <MealTicks meals={meals} todayKey={todayKey} />
        ) : (
          !waiting && (
            <p className="text-sm leading-relaxed text-muted">
              {state.mealPlan.length === 0 ? 'Your food plan goes here.' : 'No meals planned for today.'}{' '}
              <Link href="/food" className="dash-inline-link">
                Add meals
              </Link>
            </p>
          )
        )}
      </div>
    </Panel>
  );
}
