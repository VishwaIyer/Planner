import type { LocalDateString } from './localDate';

/**
 * Day mark visual state on the 365-mark 2027 Year Ring.
 * - 'completed': all scheduled tasks completed -> burns ember orange (#FF6B1A)
 * - 'missed': past day with incomplete scheduled tasks -> stays dim grey (#4A413B)
 * - 'unlit': upcoming day, day off, or day with no scheduled tasks yet (#2A231F)
 */
export type DayRingStatus = 'unlit' | 'completed' | 'missed';

export type Year2027RingMap = Readonly<Record<LocalDateString, DayRingStatus>>;

export interface MidnightRolloverEvent {
  settledDate: LocalDateString;
  newTodayDate: LocalDateString;
  wokeFromSleep: boolean;
  occurredAtMs: number;
}

export interface DayMarkScreenPosition {
  dayIndex: number;
  date: LocalDateString;
  clientX: number;
  clientY: number;
}
