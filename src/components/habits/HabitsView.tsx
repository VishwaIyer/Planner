'use client';

import { useState, type FormEvent } from 'react';
import { computeHabitStreak, getHabitDoneDates } from '@/lib/domain/habits';
import { addDaysDateKey } from '@/lib/domain/recall';
import { getDublinParts } from '@/lib/domain/time';
import type { Habit } from '@/lib/schemas';
import { makeId, useSecondBrain } from '@/lib/store/useSecondBrain';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];

function WeekdayPicker({ value, onChange, label }: { value: number[]; onChange: (v: number[]) => void; label: string }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1">
      {DAYS.map((day, i) => {
        const on = value.includes(i);
        return (
          <button
            key={day}
            type="button"
            aria-pressed={on}
            aria-label={day}
            // A habit with no days could never be done, so the last day can't be switched off.
            disabled={on && value.length === 1}
            onClick={() => onChange(on ? value.filter((d) => d !== i) : [...value, i].sort())}
            className={`h-11 w-11 rounded-lg border text-xs ${
              on ? 'border-text/50 text-text' : 'border-transparent text-muted hover:text-text'
            }`}
          >
            {day.slice(0, 3)}
          </button>
        );
      })}
    </div>
  );
}

function HabitsSection({ todayKey }: { todayKey: string }) {
  const { state, actions } = useSecondBrain();
  const [title, setTitle] = useState('');
  const [weekdays, setWeekdays] = useState(EVERY_DAY);
  const active = state.habits.filter((h) => !h.archived);
  const archived = state.habits.filter((h) => h.archived);

  const add = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    actions.upsertHabit({
      id: makeId('habit'),
      title: title.trim(),
      weekdays,
      archived: false,
      createdAt: new Date().toISOString(),
    });
    setTitle('');
    setWeekdays(EVERY_DAY);
  };

  const stats = (habit: Habit) => {
    const done = getHabitDoneDates(state.habitLogs, habit.id);
    const since = addDaysDateKey(todayKey, -29);
    const recent = [...done].filter((d) => d >= since && d <= todayKey).length;
    return `Streak ${computeHabitStreak(habit, done, todayKey)}, done ${recent} times in the last 30 days`;
  };

  return (
    <section aria-labelledby="habits-heading" className="mt-10 hairline-t pt-6">
      <h2 id="habits-heading" className="font-title-display text-xl text-text">
        Your habits
      </h2>
      {active.length === 0 ? (
        <p className="mt-2 text-sm text-muted">
          Your habits go here. Add one below, choose its days, and tick it off on the dashboard.
        </p>
      ) : (
        <ul className="mt-3 divide-y divide-[rgba(243,236,228,0.08)]">
          {active.map((habit) => (
            <li key={habit.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-3">
              <div className="min-w-0">
                <p className="text-sm text-text">{habit.title}</p>
                <p className="font-num text-[13px] text-muted">{stats(habit)}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <WeekdayPicker
                  label={`Days for ${habit.title}`}
                  value={habit.weekdays}
                  onChange={(next) => actions.upsertHabit({ ...habit, weekdays: next })}
                />
                <button
                  type="button"
                  onClick={() => actions.upsertHabit({ ...habit, archived: true })}
                  className="dash-secondary"
                >
                  Archive
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={add} className="mt-5 space-y-3">
        <label className="block max-w-md space-y-1.5 text-sm text-muted">
          <span>New habit</span>
          <input value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} className="dash-input" />
        </label>
        <WeekdayPicker label="Days for the new habit" value={weekdays} onChange={setWeekdays} />
        <button type="submit" className="dash-primary">
          Add habit
        </button>
      </form>
      {archived.length > 0 && (
        <details className="mt-6">
          <summary className="min-h-[44px] cursor-pointer py-3 text-sm text-muted">
            Archived habits ({archived.length})
          </summary>
          <ul>
            {archived.map((habit) => (
              <li key={habit.id} className="flex flex-wrap items-center justify-between gap-3 py-2">
                <span className="text-sm text-muted">{habit.title}</span>
                <span className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => actions.upsertHabit({ ...habit, archived: false })}
                    className="dash-secondary"
                  >
                    Restore
                  </button>
                  <button type="button" onClick={() => actions.deleteHabit(habit.id)} className="dash-secondary">
                    Delete with history
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

export function HabitsView() {
  const { hydrated } = useSecondBrain();
  if (!hydrated) return <div className="min-h-[100dvh] flex-1" aria-busy="true" />;
  const { dateKey } = getDublinParts(new Date());
  return (
    <div className="mx-auto w-full max-w-4xl px-5 pb-16 pt-6 sm:px-8 lg:px-12 lg:pt-10">
      <h1 className="font-title-display text-3xl text-text sm:text-4xl">Habits</h1>
      <HabitsSection todayKey={dateKey} />
    </div>
  );
}
