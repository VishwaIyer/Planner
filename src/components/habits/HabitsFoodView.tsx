'use client';

import { Trash2, Upload } from 'lucide-react';
import { useState, type ChangeEvent, type FormEvent } from 'react';
import { computeHabitStreak, getHabitDoneDates, weekdayIndexOfDateKey } from '@/lib/domain/habits';
import { computeDayNutrition, getMealsForDate, MEAL_SLOTS, parseMealPlanJson } from '@/lib/domain/nutrition';
import { addDaysDateKey } from '@/lib/domain/recall';
import { getDublinParts } from '@/lib/domain/time';
import { MealSlotSchema, type Habit, type MealSlot } from '@/lib/schemas';
import { makeId, useSecondBrain } from '@/lib/store/useSecondBrain';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];

const IMPORT_EXAMPLE = `[
  {
    "weekday": 0,
    "slot": "breakfast",
    "title": "Meal name",
    "details": "",
    "kcal": null,
    "proteinG": null
  }
]`;

function optionalInt(value: FormDataEntryValue | null, max: number): number | null {
  const text = String(value ?? '').trim();
  const n = Math.round(Number(text));
  return text === '' || !Number.isFinite(n) ? null : Math.min(max, Math.max(0, n));
}

function slotFrom(value: FormDataEntryValue | null): MealSlot {
  const parsed = MealSlotSchema.safeParse(value);
  return parsed.success ? parsed.data : 'breakfast';
}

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
        Habits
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

function MealFields({ withDay }: { withDay?: number }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <label className="col-span-2 space-y-1.5 text-sm text-muted">
        <span>Meal</span>
        <input name="title" required maxLength={200} className="dash-input" />
      </label>
      <label className="space-y-1.5 text-sm text-muted">
        <span>Time</span>
        <select name="slot" className="dash-input">
          {MEAL_SLOTS.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
      </label>
      {withDay !== undefined && (
        <label className="space-y-1.5 text-sm text-muted">
          <span>Day</span>
          <select name="weekday" defaultValue={withDay} className="dash-input">
            {DAYS.map((d, i) => (
              <option key={d} value={i}>
                {d}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="space-y-1.5 text-sm text-muted">
        <span>Calories, optional</span>
        <input name="kcal" type="number" min={0} max={10000} className="dash-input font-num" />
      </label>
      <label className="space-y-1.5 text-sm text-muted">
        <span>Protein g, optional</span>
        <input name="proteinG" type="number" min={0} max={1000} className="dash-input font-num" />
      </label>
    </div>
  );
}

function FoodSection({ todayKey, todayIndex }: { todayKey: string; todayIndex: number }) {
  const { state, actions } = useSecondBrain();
  const [raw, setRaw] = useState('');
  const [result, setResult] = useState<string | null>(null);
  const logs = state.foodLogs.filter((l) => l.dateKey === todayKey);
  const nutrition = computeDayNutrition(state.foodLogs, todayKey);

  const readMeal = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const title = String(form.get('title') ?? '').trim();
    if (!title) return null;
    e.currentTarget.reset();
    return {
      form,
      meal: {
        title,
        slot: slotFrom(form.get('slot')),
        kcal: optionalInt(form.get('kcal'), 10000),
        proteinG: optionalInt(form.get('proteinG'), 1000),
      },
    };
  };

  const addLog = (e: FormEvent<HTMLFormElement>) => {
    const read = readMeal(e);
    if (read) actions.addFoodLog({ ...read.meal, dateKey: todayKey, planItemId: null });
  };

  const addPlanned = (e: FormEvent<HTMLFormElement>) => {
    const read = readMeal(e);
    if (read) {
      actions.upsertMealPlanItem({
        ...read.meal,
        id: makeId('meal'),
        weekday: Number(read.form.get('weekday')),
        details: '',
      });
    }
  };

  const importPlan = (e: FormEvent) => {
    e.preventDefault();
    const parsed = parseMealPlanJson(raw);
    if (!parsed.ok) {
      setResult(parsed.error);
      return;
    }
    actions.importMealPlan(parsed.meals);
    setRaw('');
    setResult(`Imported ${parsed.meals.length} ${parsed.meals.length === 1 ? 'meal' : 'meals'}.`);
  };

  const readFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) setRaw(await file.text());
  };

  return (
    <section id="food" aria-labelledby="food-heading" className="mt-12 scroll-mt-6 hairline-t pt-6">
      <h2 id="food-heading" className="font-title-display text-xl text-text">
        Food
      </h2>

      <h3 className="mt-5 text-base text-text">Eaten today</h3>
      {logs.length === 0 ? (
        <p className="mt-1 text-sm text-muted">Nothing logged yet. Add what you eat below.</p>
      ) : (
        <>
          <ul className="mt-2 divide-y divide-[rgba(243,236,228,0.08)]">
            {logs.map((log) => (
              <li key={log.id} className="flex items-center justify-between gap-3 text-sm">
                <span className="min-w-0 truncate text-text">{log.title}</span>
                <span className="flex shrink-0 items-center gap-2 font-num text-[13px] text-muted">
                  {log.kcal !== null && `${log.kcal} kcal`}
                  {log.proteinG !== null && ` ${log.proteinG} g`}
                  <button
                    type="button"
                    onClick={() => actions.deleteFoodLog(log.id)}
                    aria-label={`Remove ${log.title} from today`}
                    className="dash-icon-button"
                  >
                    <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                  </button>
                </span>
              </li>
            ))}
          </ul>
          {nutrition.kcal !== null && (
            <p className="mt-2 font-num text-sm text-muted">
              Total {nutrition.kcal} kcal
              {nutrition.proteinG !== null && `, ${nutrition.proteinG} g protein`}
              {nutrition.mealsWithoutKcal > 0 && ` (${nutrition.mealsWithoutKcal} without calories)`}
            </p>
          )}
        </>
      )}
      <form onSubmit={addLog} aria-label="Log a meal" className="mt-4 space-y-3">
        <MealFields />
        <button type="submit" className="dash-primary">
          Log meal
        </button>
      </form>

      <h3 className="mt-10 text-base text-text">Weekly food plan</h3>
      {state.mealPlan.length === 0 ? (
        <p className="mt-1 text-sm text-muted">
          Your food plan goes here. Add meals one at a time, or import the whole week.
        </p>
      ) : (
        <ol className="mt-2 divide-y divide-[rgba(243,236,228,0.08)]">
          {DAYS.map((day, i) => {
            const meals = getMealsForDate(state.mealPlan, addDaysDateKey(todayKey, i - todayIndex));
            return (
              <li key={day} className="grid grid-cols-1 gap-x-4 py-2 sm:grid-cols-[120px_1fr]">
                <span className={`py-3 text-sm ${i === todayIndex ? 'text-ember' : 'text-muted'}`}>{day}</span>
                {meals.length === 0 ? (
                  <span className="py-3 text-sm text-muted">No meals planned</span>
                ) : (
                  <ul>
                    {meals.map((meal) => (
                      <li key={meal.id} className="flex items-center justify-between gap-3 text-sm">
                        <span className="min-w-0 text-text">
                          {meal.title}
                          <span className="text-muted">
                            {' '}
                            · {MEAL_SLOTS.find((s) => s.value === meal.slot)?.label}
                            {meal.details && ` · ${meal.details}`}
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() => actions.deleteMealPlanItem(meal.id)}
                          aria-label={`Remove ${meal.title} from ${day}`}
                          className="dash-icon-button"
                        >
                          <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ol>
      )}
      <form onSubmit={addPlanned} aria-label="Add a planned meal" className="mt-4 space-y-3">
        <MealFields withDay={todayIndex} />
        <button type="submit" className="dash-secondary">
          Add to plan
        </button>
      </form>

      <details className="mt-6">
        <summary className="min-h-[44px] cursor-pointer py-3 text-sm text-muted">Import a food plan (JSON)</summary>
        <form onSubmit={importPlan} className="space-y-3">
          <p className="text-sm text-muted">
            A list of meals. Weekday 0 is Monday and 6 is Sunday. Slot is breakfast, lunch, snack or dinner.
          </p>
          <label className="dash-secondary cursor-pointer gap-2 focus-within:outline focus-within:outline-2 focus-within:outline-ember">
            <Upload className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
            Choose file
            <input type="file" accept="application/json,.json" onChange={readFile} className="sr-only" />
          </label>
          <textarea
            value={raw}
            rows={8}
            onChange={(e) => setRaw(e.target.value)}
            aria-label="Food plan JSON"
            placeholder={IMPORT_EXAMPLE}
            className="dash-input font-num"
          />
          <button type="submit" disabled={!raw.trim()} className="dash-primary disabled:opacity-40">
            Import meals
          </button>
        </form>
      </details>
      <p role="status" className="mt-3 text-sm text-text">
        {result}
      </p>
    </section>
  );
}

export function HabitsFoodView() {
  const { hydrated } = useSecondBrain();
  if (!hydrated) return <div className="min-h-[100dvh] flex-1" aria-busy="true" />;
  const { dateKey } = getDublinParts(new Date());
  return (
    <div className="mx-auto w-full max-w-4xl px-5 pb-16 pt-6 sm:px-8 lg:px-12 lg:pt-10">
      <h1 className="font-title-display text-3xl text-text sm:text-4xl">Habits and food</h1>
      <HabitsSection todayKey={dateKey} />
      <FoodSection todayKey={dateKey} todayIndex={weekdayIndexOfDateKey(dateKey)} />
    </div>
  );
}
