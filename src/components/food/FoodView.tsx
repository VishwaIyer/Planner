'use client';

import { Check, Trash2, Upload } from 'lucide-react';
import { useState, type ChangeEvent, type FormEvent } from 'react';
import { AdviceGroups } from '@/components/gym/Advice';
import { HashTabs } from '@/components/gym/HashTabs';
import { LoadPlanButton } from '@/components/gym/LoadPlanButton';
import { shortDay } from '@/lib/domain/dayPlan';
import { weekdayIndexOfDateKey } from '@/lib/domain/habits';
import { getMealsForDate, MEAL_SLOTS, parseMealPlanJson } from '@/lib/domain/nutrition';
import { addDaysDateKey } from '@/lib/domain/recall';
import { getDublinParts } from '@/lib/domain/time';
import {
  boughtKey,
  formatCents,
  getCookingToday,
  getFoodWeek,
  getShop,
  mondayOf,
  weeksSharingList,
} from '@/lib/domain/trainingPlan';
import { MealSlotSchema, type MealSlot, type TrainingPlan } from '@/lib/schemas';
import { makeId, useSecondBrain } from '@/lib/store/useSecondBrain';
import { CookToday, DayTotals, MealText, MealTicks, WaterCounter } from './Meals';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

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

function readMeal(e: FormEvent<HTMLFormElement>) {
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
}

export function FoodView() {
  const { state, hydrated } = useSecondBrain();
  if (!hydrated) return <div className="min-h-[100dvh] flex-1" aria-busy="true" />;
  const { dateKey: todayKey } = getDublinParts(new Date());
  const plan = state.trainingPlan;
  const food = plan?.programme.food;
  return (
    <div className="mx-auto w-full max-w-4xl px-5 pb-16 pt-6 sm:px-8 lg:px-12 lg:pt-10">
      <h1 className="font-title-display text-3xl text-text sm:text-4xl">Food</h1>
      {food ? (
        <>
          <p className="mt-2 text-base text-text">{food.title}</p>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">{food.intro}</p>
        </>
      ) : (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <p className="max-w-xl text-sm leading-relaxed text-muted">
            Your meals, shopping and cooking go here. Load your plan, or add meals yourself.
          </p>
          <LoadPlanButton />
        </div>
      )}
      <HashTabs
        label="Food"
        tabs={[
          { id: 'today', label: 'Today', content: <TodayTab todayKey={todayKey} /> },
          { id: 'menu', label: 'Week menu', content: <MenuTab todayKey={todayKey} /> },
          ...(plan && food
            ? [
                { id: 'shopping', label: 'Shopping', content: <ShoppingTab plan={plan} todayKey={todayKey} /> },
                { id: 'cooking', label: 'Cooking and adjusting', content: <AdviceGroups groups={food.groups} /> },
              ]
            : []),
        ]}
      />
    </div>
  );
}

function TodayTab({ todayKey }: { todayKey: string }) {
  const { state, actions } = useSecondBrain();
  const plan = state.trainingPlan;
  const foodWeek = getFoodWeek(plan, todayKey);
  const meals = getMealsForDate(state.mealPlan, todayKey, foodWeek);
  const planned = new Set(meals.map((m) => m.id));
  const extra = state.foodLogs.filter((l) => l.dateKey === todayKey && !(l.planItemId && planned.has(l.planItemId)));

  const addLog = (e: FormEvent<HTMLFormElement>) => {
    const read = readMeal(e);
    if (read) actions.addFoodLog({ ...read.meal, dateKey: todayKey, planItemId: null });
  };

  return (
    <section aria-label="Food today">
      <div className="mb-3 flex justify-end">
        <WaterCounter todayKey={todayKey} />
      </div>
      <DayTotals todayKey={todayKey} />
      <div className="mt-4">
        <CookToday text={getCookingToday(plan, todayKey)} />
        {plan && foodWeek === null && (
          <p className="hairline-t py-3 text-sm text-text">
            Your food plan starts {shortDay(plan.startKey)}.{' '}
            <a href="#shopping" className="dash-inline-link">
              Shop for week 1
            </a>
          </p>
        )}
        {meals.length > 0 ? (
          <MealTicks meals={meals} todayKey={todayKey} />
        ) : (
          !plan && <p className="text-sm text-muted">No meals planned for today. Log what you eat below, or plan a week in Week menu.</p>
        )}
      </div>
      {extra.length > 0 && (
        <>
          <h2 className="mt-8 text-base text-text">Also eaten</h2>
          <ul className="mt-1 divide-y divide-[rgba(243,236,228,0.08)]">
            {extra.map((log) => (
              <li key={log.id} className="flex items-center justify-between gap-3 text-sm">
                <span className="min-w-0 truncate text-text">{log.title}</span>
                <span className="flex shrink-0 items-center gap-2 font-num text-[13px] text-muted">
                  {[log.kcal !== null && `${log.kcal} kcal`, log.proteinG !== null && `${log.proteinG} g`].filter(Boolean).join(', ')}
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
        </>
      )}
      <h2 className="mt-10 text-base text-text">Ate something else?</h2>
      <form onSubmit={addLog} aria-label="Log a meal" className="mt-4 space-y-3">
        <MealFields />
        <button type="submit" className="dash-primary">
          Log meal
        </button>
      </form>
    </section>
  );
}

function MenuTab({ todayKey }: { todayKey: string }) {
  const { state, actions } = useSecondBrain();
  const [raw, setRaw] = useState('');
  const [result, setResult] = useState<string | null>(null);
  const [next, setNext] = useState(false);
  const plan = state.trainingPlan;
  const todayIndex = weekdayIndexOfDateKey(todayKey);
  // Before the plan starts, its first week is the useful one to see.
  const thisMonday = plan && plan.startKey > todayKey ? plan.startKey : mondayOf(todayKey);
  const monday = addDaysDateKey(thisMonday, next ? 7 : 0);
  const foodWeek = getFoodWeek(plan, monday);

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
    <section aria-label="Week menu">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-title-display text-xl text-text">
          {foodWeek !== null && `Week ${foodWeek}, `}
          {shortDay(monday)} to {shortDay(addDaysDateKey(monday, 6))}
        </h2>
        <button type="button" onClick={() => setNext((v) => !v)} className="dash-secondary">
          {next ? 'Back a week' : 'Show the next week'}
        </button>
      </div>
      <ol className="mt-3 divide-y divide-[rgba(243,236,228,0.08)]">
        {DAYS.map((day, i) => {
          const dateKey = addDaysDateKey(monday, i);
          const meals = getMealsForDate(state.mealPlan, dateKey, foodWeek);
          const sum = (key: 'kcal' | 'proteinG') => meals.reduce((total, m) => total + (m[key] ?? 0), 0);
          return (
            <li key={day} className="grid grid-cols-1 gap-x-5 py-3 sm:grid-cols-[130px_1fr]">
              <div className="flex items-baseline gap-3 sm:block">
                <h3 className={`text-sm ${dateKey === todayKey ? 'text-ember' : 'text-text'}`}>{day}</h3>
                {sum('kcal') > 0 && (
                  <p className="font-num text-[13px] text-muted">
                    {sum('kcal').toLocaleString('en-IE')} kcal, {sum('proteinG')} g
                  </p>
                )}
              </div>
              {meals.length === 0 ? (
                <span className="text-sm text-muted">No meals planned</span>
              ) : (
                <ul>
                  {meals.map((meal) => (
                    <li key={meal.id} className="flex items-start gap-2">
                      <MealText meal={meal} />
                      {!meal.programmeId && (
                        <button
                          type="button"
                          onClick={() => actions.deleteMealPlanItem(meal.id)}
                          aria-label={`Remove ${meal.title} from ${day}`}
                          className="dash-icon-button"
                        >
                          <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ol>
      <h2 className="mt-10 text-base text-text">Add your own</h2>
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

function ShoppingTab({ plan, todayKey }: { plan: TrainingPlan; todayKey: string }) {
  const { actions } = useSecondBrain();
  const { programme } = plan;
  const thisMonday = plan.startKey > todayKey ? plan.startKey : mondayOf(todayKey);
  const [ahead, setAhead] = useState(0);
  const mondays = programme.shop.lists.map((_, i) => addDaysDateKey(thisMonday, i * 7));
  const monday = mondays[ahead]!;
  const foodWeek = getFoodWeek(plan, monday) ?? 1;
  const { items, totalCents } = getShop(programme, foodWeek);
  const bought = new Set(plan.bought);
  const left = items.filter((i) => !bought.has(boughtKey(monday, i.name)));

  const toggle = (name: string) =>
    actions.changeTrainingPlan((p) => {
      const key = boughtKey(monday, name);
      return { ...p, bought: p.bought.includes(key) ? p.bought.filter((k) => k !== key) : [...p.bought, key] };
    });

  return (
    <section aria-labelledby="shop-heading">
      <h2 id="shop-heading" className="font-title-display text-xl text-text">
        {programme.shop.title}
      </h2>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">{programme.shop.intro}</p>
      <div role="group" aria-label="Choose a week to shop for" className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {mondays.map((m, i) => (
          <button key={m} type="button" aria-pressed={i === ahead} onClick={() => setAhead(i)} className="dash-session py-1.5">
            Week {getFoodWeek(plan, m)}
            <span className="block text-[12px]">from {shortDay(m)}</span>
          </button>
        ))}
      </div>
      <p className="mt-4 flex flex-wrap justify-between gap-x-4 text-sm text-text">
        <span>
          Total about <span className="font-num">{formatCents(totalCents)}</span>
        </span>
        <span aria-live="polite" className="text-muted">
          {left.length === 0 ? 'All bought' : `${left.length} left to buy`}
        </span>
      </p>
      <ul className="mt-2 grid-cols-2 gap-x-10 sm:grid">
        {items.map((item) => {
          const done = bought.has(boughtKey(monday, item.name));
          return (
            <li key={item.name} className="hairline-t">
              <button
                type="button"
                role="checkbox"
                aria-checked={done}
                onClick={() => toggle(item.name)}
                className="flex min-h-[48px] w-full items-center gap-3 py-2 text-left text-sm"
              >
                <span className="dash-check shrink-0" data-done={done}>
                  <Check className="h-3.5 w-3.5" strokeWidth={2.4} />
                </span>
                <span className={`min-w-0 flex-1 ${done ? 'text-muted line-through' : 'text-text'}`}>{item.name}</span>
                <span className="font-num text-muted">
                  {item.estimate && '~'}
                  {formatCents(item.cents)}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="mt-4 max-w-2xl text-sm leading-relaxed text-muted">{programme.shop.note}</p>
      <p className="mt-2 text-[13px] text-muted">
        The same list is used in weeks {weeksSharingList(programme, (foodWeek - 1) % programme.shop.lists.length).join(', ')}.
      </p>
    </section>
  );
}
