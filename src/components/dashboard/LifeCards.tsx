'use client';

import {
  AlertTriangle,
  Check,
  Clock,
  Dumbbell,
  Flame,
  Lightbulb,
  Minus,
  Plus,
  Repeat,
  Sunrise,
} from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import { FocusTimer } from '@/components/today/FocusTimer';
import type { TodayBlockItem } from '@/components/today/TodayLayoutStage';
import { detectBackToBackHardLegAndRun, formatRunPace } from '@/lib/domain/fitness';
import {
  computeHabitStreak,
  getHabitDoneDates,
  getHabitWeek,
  isHabitScheduled,
  weekdayIndexOfDateKey,
} from '@/lib/domain/habits';
import { computeDayNutrition, getMealsForDate, MEAL_SLOTS } from '@/lib/domain/nutrition';
import { getDublinParts } from '@/lib/domain/time';
import type { WorkoutSessionType } from '@/lib/schemas';
import { makeId, useSecondBrain } from '@/lib/store/useSecondBrain';
import { EmptyNote, Panel } from './Panel';

const DAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

// ---------------------------------------------------------------- Clock + focus timer

function LiveClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const { hour, minute, second } = getDublinParts(now);
  const two = (n: number) => String(n).padStart(2, '0');
  return (
    <p
      role="timer"
      aria-label={`${two(hour)}:${two(minute)} Dublin time`}
      className="font-title-display flex items-baseline font-num leading-none text-text"
    >
      <span className="text-[clamp(3.25rem,5vw,4.25rem)]">
        {two(hour)}:{two(minute)}
      </span>
      <span className="ml-2 text-xl text-muted">{two(second)}</span>
    </p>
  );
}

export function ClockCard({
  dateCaption,
  activeBlock,
  onLogMinutes,
  onTimerRunningChange,
  className,
}: {
  dateCaption: string;
  activeBlock: TodayBlockItem | undefined;
  onLogMinutes: (id: string, minutes: number) => void;
  onTimerRunningChange: (running: boolean) => void;
  className?: string;
}) {
  return (
    <Panel title="Clock" icon={Clock} className={className}>
      <LiveClock />
      <p className="mt-2 text-[13px] text-muted">{dateCaption}, Dublin</p>
      <div className="mt-5 flex flex-1 flex-col justify-end hairline-t pt-4">
        {activeBlock ? (
          <FocusTimer
            taskTitle={activeBlock.title}
            estimateMinutes={activeBlock.estimateMinutes}
            actualMinutes={activeBlock.actualMinutes}
            onLogMinutes={(mins) => onLogMinutes(activeBlock.taskId, mins)}
            onRunningChange={onTimerRunningChange}
          />
        ) : (
          <p className="text-sm leading-relaxed text-muted">
            Your focus timer appears here when today has a task.
          </p>
        )}
      </div>
    </Panel>
  );
}

// ---------------------------------------------------------------- Habits + food

export function HabitsFoodCard({ todayKey, className }: { todayKey: string; className?: string }) {
  const { state, actions } = useSecondBrain();
  const [title, setTitle] = useState('');
  const habits = state.habits.filter((h) => !h.archived);
  const meals = getMealsForDate(state.mealPlan, todayKey);
  const nutrition = computeDayNutrition(state.foodLogs, todayKey);
  const water = state.waterGlasses[todayKey] ?? 0;

  const addHabit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    actions.upsertHabit({
      id: makeId('habit'),
      title: title.trim().slice(0, 80),
      weekdays: [0, 1, 2, 3, 4, 5, 6],
      archived: false,
      createdAt: new Date().toISOString(),
    });
    setTitle('');
  };

  return (
    <Panel title="Habits and food" icon={Repeat} href="/habits" className={className}>
      {habits.length === 0 ? (
        <p className="text-sm leading-relaxed text-muted">
          Add the first habit you want to keep this year. Streaks count from the day you start.
        </p>
      ) : (
        <ul className="divide-y divide-[rgba(243,236,228,0.08)]">
          {habits.map((habit) => {
            const done = getHabitDoneDates(state.habitLogs, habit.id);
            const streak = computeHabitStreak(habit, done, todayKey);
            const doneToday = done.has(todayKey);
            const scheduled = isHabitScheduled(habit, todayKey);
            return (
              <li key={habit.id} className="flex items-center gap-3 py-1.5">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={doneToday}
                  aria-label={`${habit.title}, done today`}
                  onClick={() => actions.toggleHabit(habit.id, todayKey)}
                  className="group -ml-2.5 flex h-11 w-11 shrink-0 items-center justify-center"
                >
                  <span className="dash-check" data-done={doneToday}>
                    <Check className="h-3.5 w-3.5" strokeWidth={2.4} />
                  </span>
                </button>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-text">{habit.title}</p>
                  <p className="flex items-center gap-1 text-[12px] text-muted">
                    {streak > 0 ? (
                      <>
                        <Flame className="h-3 w-3" strokeWidth={1.6} aria-hidden="true" />
                        <span className="font-num">
                          {streak} {streak === 1 ? 'day' : 'days'}
                        </span>
                      </>
                    ) : (
                      <span>{scheduled ? 'Not started' : 'Rest day'}</span>
                    )}
                  </p>
                </div>
                <ol aria-label="This week" className="flex shrink-0 gap-1.5">
                  {getHabitWeek(habit, done, todayKey).map((day, i) => (
                    <li key={day.dateKey} className="flex flex-col items-center gap-1">
                      <span
                        aria-hidden="true"
                        className={`text-[10px] leading-none ${day.isToday ? 'text-text' : 'text-muted'}`}
                      >
                        {DAY_LETTERS[i]}
                      </span>
                      <span
                        className="dash-dot"
                        data-done={day.done}
                        data-off={!day.scheduled && !day.done}
                        data-today={day.isToday}
                      >
                        <span className="sr-only">
                          {DAY_NAMES[i]}: {day.done ? 'done' : day.scheduled ? 'not done' : 'not scheduled'}
                        </span>
                      </span>
                    </li>
                  ))}
                </ol>
              </li>
            );
          })}
        </ul>
      )}
      <form onSubmit={addHabit} className="mt-3 flex gap-2">
        <input
          value={title}
          maxLength={80}
          onChange={(e) => setTitle(e.target.value)}
          aria-label="New habit"
          placeholder="New habit"
          className="dash-input min-w-0 flex-1"
        />
        <button type="submit" className="dash-secondary shrink-0">
          Add habit
        </button>
      </form>

      <div className="mt-5 hairline-t pt-4">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-sm text-text">Food today</h3>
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
        </div>

        {meals.length === 0 ? (
          <p className="mt-2 text-sm leading-relaxed text-muted">
            {state.mealPlan.length === 0 ? 'Your food plan goes here.' : 'No meals planned for today.'}{' '}
            <Link href="/habits#food" className="dash-inline-link">
              Add meals
            </Link>
          </p>
        ) : (
          <ul className="mt-1">
            {meals.map((meal) => {
              const log = state.foodLogs.find((l) => l.dateKey === todayKey && l.planItemId === meal.id);
              return (
                <li key={meal.id} className="flex items-center gap-3">
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={Boolean(log)}
                    aria-label={`${meal.title}, eaten`}
                    onClick={() =>
                      log
                        ? actions.deleteFoodLog(log.id)
                        : actions.addFoodLog({
                            dateKey: todayKey,
                            slot: meal.slot,
                            title: meal.title,
                            kcal: meal.kcal,
                            proteinG: meal.proteinG,
                            planItemId: meal.id,
                          })
                    }
                    className="-ml-2.5 flex h-11 w-11 shrink-0 items-center justify-center"
                  >
                    <span className="dash-check" data-done={Boolean(log)}>
                      <Check className="h-3.5 w-3.5" strokeWidth={2.4} />
                    </span>
                  </button>
                  <span className="min-w-0 flex-1 truncate text-sm text-text">{meal.title}</span>
                  <span className="shrink-0 text-[13px] text-muted">
                    {MEAL_SLOTS.find((s) => s.value === meal.slot)?.label}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
        {nutrition.mealsLogged > 0 && (
          <p className="mt-2 font-num text-[13px] text-muted">
            {nutrition.mealsLogged} {nutrition.mealsLogged === 1 ? 'meal' : 'meals'} logged
            {nutrition.kcal !== null && `, ${nutrition.kcal} kcal`}
            {nutrition.proteinG !== null && `, ${nutrition.proteinG} g protein`}
            {nutrition.kcal !== null && nutrition.mealsWithoutKcal > 0 &&
              ` (${nutrition.mealsWithoutKcal} without calories)`}
          </p>
        )}
      </div>
    </Panel>
  );
}

// ---------------------------------------------------------------- Training

const SESSION_LABEL: Record<WorkoutSessionType, string> = {
  strength: 'Strength',
  run: 'Run',
  intervals: 'Intervals',
  conditioning: 'Conditioning',
  mobility: 'Mobility',
  rest: 'Rest',
};

export function TrainingCard({ todayKey, className }: { todayKey: string; className?: string }) {
  const { state } = useSecondBrain();
  const today = weekdayIndexOfDateKey(todayKey);
  const [day, setDay] = useState(today);
  const sessions = state.workoutTemplates.filter((t) => t.weekday === day);
  const logs = [...state.fitnessLogs].sort((a, b) => b.dateKey.localeCompare(a.dateKey));
  const lastRun = logs.find((l) => l.run);
  const lastLift = logs.find((l) => l.lifts.length > 0);
  const topLift = lastLift?.lifts.reduce((best, l) => (l.loadKg > best.loadKg ? l : best));
  const warning = detectBackToBackHardLegAndRun(state.fitnessLogs).at(-1);

  return (
    <Panel title="Hybrid training and gym" icon={Dumbbell} href="/workouts" className={className}>
      {state.workoutTemplates.length === 0 ? (
        <EmptyNote
          action={
            <Link href="/workouts" className="dash-secondary">
              Add your plan
            </Link>
          }
        >
          Your weekly strength and running plan goes here: each day&apos;s session, exercises, sets, reps and
          loads.
        </EmptyNote>
      ) : (
        <>
          <div role="group" aria-label="Training week" className="grid grid-cols-7 gap-1.5">
            {DAY_NAMES.map((name, i) => {
              const planned = state.workoutTemplates.filter((t) => t.weekday === i);
              return (
                <button
                  key={name}
                  type="button"
                  aria-pressed={day === i}
                  aria-label={`${name}: ${planned.map((t) => t.name).join(', ') || 'nothing planned'}`}
                  onClick={() => setDay(i)}
                  className="dash-day"
                >
                  <span className={i === today ? 'text-ember' : ''}>{name.slice(0, 3)}</span>
                  <span className="hidden w-full truncate text-[11px] text-muted sm:block">
                    {planned[0] ? SESSION_LABEL[planned[0].sessionType] : 'Open'}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="mt-4 flex-1 space-y-4">
            {sessions.length === 0 && (
              <p className="text-sm text-muted">Nothing planned for {DAY_NAMES[day]}.</p>
            )}
            {sessions.map((s) => (
              <div key={s.id}>
                <div className="flex items-baseline justify-between gap-3">
                  <h3 className="truncate text-base text-text">{s.name}</h3>
                  <span className="shrink-0 font-num text-[13px] text-muted">
                    {SESSION_LABEL[s.sessionType]} · {s.targetMinutes}m · {s.intensity}
                  </span>
                </div>
                {s.exercises.length > 0 && (
                  <ul className="mt-2 divide-y divide-[rgba(243,236,228,0.08)]">
                    {s.exercises.map((ex) => (
                      <li key={ex.id} className="flex items-baseline justify-between gap-3 py-2 text-sm">
                        <span className="min-w-0 text-text">
                          {ex.name}
                          {ex.notes && <span className="block text-[13px] text-muted">{ex.notes}</span>}
                        </span>
                        <span className="shrink-0 font-num text-muted">
                          {ex.sets} × {ex.reps}
                          {ex.targetLoadKg !== null && ` @ ${ex.targetLoadKg} kg`}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                {s.notes && <p className="mt-2 text-[13px] leading-relaxed text-muted">{s.notes}</p>}
              </div>
            ))}
          </div>
        </>
      )}
      {(lastRun?.run || topLift) && (
        <dl className="mt-4 flex flex-wrap gap-x-8 gap-y-2 hairline-t pt-3 text-[13px]">
          {topLift && lastLift && (
            <div>
              <dt className="text-muted">Top lift, {lastLift.dateKey}</dt>
              <dd className="font-num text-text">
                {topLift.exercise} {topLift.sets} × {topLift.reps} @ {topLift.loadKg} kg
              </dd>
            </div>
          )}
          {lastRun?.run && (
            <div>
              <dt className="text-muted">Last run, {lastRun.dateKey}</dt>
              <dd className="font-num text-text">
                {lastRun.run.distanceKm} km, {formatRunPace(lastRun.run.paceSecPerKm)}
              </dd>
            </div>
          )}
        </dl>
      )}
      {warning && (
        <p className="mt-3 flex gap-2 text-[13px] leading-relaxed text-muted">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ember" strokeWidth={1.6} aria-hidden="true" />
          {warning.message}
        </p>
      )}
    </Panel>
  );
}

// ---------------------------------------------------------------- Daily feed

function FeedCard({
  title,
  icon,
  slots,
  empty,
  className,
}: {
  title: string;
  icon: typeof Sunrise;
  slots: Array<{ name: string; detail: string }>;
  empty: string;
  className?: string;
}) {
  return (
    <Panel title={title} icon={icon} className={className}>
      <ul className="grid flex-1 grid-cols-1 gap-x-5 sm:grid-cols-3">
        {slots.map((slot) => (
          <li key={slot.name} className="hairline-t py-3">
            <h3 className="font-title-display text-lg text-text">{slot.name}</h3>
            <p className="mt-1 text-[13px] leading-relaxed text-muted">{slot.detail}</p>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-[13px] leading-relaxed text-muted">
        {empty}{' '}
        <Link href="/settings#connections" className="dash-inline-link">
          See connections
        </Link>
      </p>
    </Panel>
  );
}

export function GyanCard({ className }: { className?: string }) {
  return (
    <FeedCard
      title="Morning Gyan"
      icon={Sunrise}
      className={className}
      slots={[
        { name: 'Bhagavad Gita', detail: 'One verse, in Hindi and English' },
        { name: 'Bible', detail: 'One verse, in Hindi and English' },
        { name: 'Quran', detail: 'One verse, in Hindi and English' },
      ]}
      empty="Nothing received yet. Verses arrive each morning once Notion is connected."
    />
  );
}

export function ConceptsCard({ className }: { className?: string }) {
  return (
    <FeedCard
      title="One concept a day"
      icon={Lightbulb}
      className={className}
      slots={[
        { name: 'Tech', detail: 'From your roadmaps and guides' },
        { name: 'Politics and IR', detail: 'India and the world' },
        { name: 'History and geography', detail: 'India and the world' },
      ]}
      empty="Nothing received yet. Concepts arrive each morning once Notion is connected."
    />
  );
}
