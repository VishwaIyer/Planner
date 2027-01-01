import type { Habit, HabitLog } from '@/lib/schemas';
import { addDaysDateKey } from './recall';

const MAX_LOOKBACK_DAYS = 3660;

/** 0 = Monday ... 6 = Sunday, computed from the calendar date alone (no clock-change drift). */
export function weekdayIndexOfDateKey(dateKey: string): number {
  const [y, m, d] = dateKey.split('-').map(Number);
  return (new Date(Date.UTC(y ?? 2027, (m ?? 1) - 1, d ?? 1)).getUTCDay() + 6) % 7;
}

export function habitLogId(habitId: string, dateKey: string): string {
  return `${habitId}_${dateKey}`;
}

export function isHabitScheduled(habit: Habit, dateKey: string): boolean {
  return habit.weekdays.includes(weekdayIndexOfDateKey(dateKey));
}

export function getHabitDoneDates(logs: HabitLog[], habitId: string): Set<string> {
  return new Set(logs.filter((l) => l.habitId === habitId).map((l) => l.dateKey));
}

/**
 * Consecutive scheduled days completed, counting back from today.
 * Unscheduled days are skipped. An unticked today does not break the streak, because the day isn't over.
 */
export function computeHabitStreak(habit: Habit, doneDates: Set<string>, todayKey: string): number {
  if (habit.weekdays.length === 0) return 0;
  let streak = 0;
  let cursor = todayKey;
  for (let i = 0; i < MAX_LOOKBACK_DAYS; i++) {
    if (isHabitScheduled(habit, cursor)) {
      if (doneDates.has(cursor)) streak += 1;
      else if (cursor !== todayKey) break;
    }
    cursor = addDaysDateKey(cursor, -1);
  }
  return streak;
}

export interface HabitWeekDay {
  dateKey: string;
  scheduled: boolean;
  done: boolean;
  isToday: boolean;
  isFuture: boolean;
}

/** The Monday-to-Sunday week containing today. */
export function getHabitWeek(habit: Habit, doneDates: Set<string>, todayKey: string): HabitWeekDay[] {
  const monday = addDaysDateKey(todayKey, -weekdayIndexOfDateKey(todayKey));
  return Array.from({ length: 7 }, (_, i) => {
    const dateKey = addDaysDateKey(monday, i);
    return {
      dateKey,
      scheduled: isHabitScheduled(habit, dateKey),
      done: doneDates.has(dateKey),
      isToday: dateKey === todayKey,
      isFuture: dateKey > todayKey,
    };
  });
}

/** Today's planned tasks and scheduled habits, counted equally. Drives the day ring and the sunrise. */
export function computeDayScore(
  tasks: Array<{ done: boolean }>,
  habits: Habit[],
  logs: HabitLog[],
  todayKey: string,
): { done: number; total: number; ratio: number } {
  const due = habits.filter((h) => !h.archived && isHabitScheduled(h, todayKey));
  const total = tasks.length + due.length;
  const done =
    tasks.filter((t) => t.done).length +
    due.filter((h) => getHabitDoneDates(logs, h.id).has(todayKey)).length;
  return { done, total, ratio: total > 0 ? done / total : 0 };
}
