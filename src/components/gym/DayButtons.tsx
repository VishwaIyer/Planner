'use client';

import { Check } from 'lucide-react';
import { shortDay } from '@/lib/domain/dayPlan';
import { dateOf, sessionLogKey } from '@/lib/domain/trainingPlan';
import type { TrainingPlan } from '@/lib/schemas';
import { useSecondBrain } from '@/lib/store/useSecondBrain';

export function DayButtons({ plan, calendarWeek, todayKey, value, onChange }: {
  plan: TrainingPlan; calendarWeek: number; todayKey: string; value: number; onChange: (weekday: number) => void;
}) {
  const { state } = useSecondBrain();
  const logged = new Set(state.fitnessLogs.map((l) => l.templateId));
  return (
    <div role="group" aria-label="Training week" className="grid grid-cols-7 gap-1">
      {plan.programme.days.map((day, i) => {
        const dateKey = dateOf(plan, calendarWeek, i);
        const done = logged.has(sessionLogKey(plan, calendarWeek, i));
        return (
          <button
            key={i}
            type="button"
            aria-pressed={value === i}
            aria-label={`${shortDay(dateKey)}: ${day.name}${done ? ', done' : ''}`}
            onClick={() => onChange(i)}
            className="dash-day"
          >
            <span className={`flex items-center gap-1 ${dateKey === todayKey ? 'text-ember' : ''}`}>
              {shortDay(dateKey).slice(0, 3)}
              {done && <Check className="h-3 w-3 text-text" strokeWidth={2.4} aria-hidden="true" />}
            </span>
            <span className="hidden w-full truncate text-center text-[11px] text-muted sm:block">{day.shortName}</span>
          </button>
        );
      })}
    </div>
  );
}
