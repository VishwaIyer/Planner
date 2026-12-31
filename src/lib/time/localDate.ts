import { z } from 'zod';

export type LocalDateString = string;

export const TOTAL_DAYS_2027 = 365;

const MONTH_DAYS_NON_LEAP = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] as const;

const MONTH_NAMES_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

const MONTH_NAMES_LONG = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export interface MonthStart2027 {
  month: number; // 1..12
  shortLabel: string;
  longLabel: string;
  initial: string;
  startIndex: number; // 0..364
  days: number;
}

export const MONTH_STARTS_2027: readonly MonthStart2027[] = (() => {
  const result: MonthStart2027[] = [];
  let offset = 0;
  for (let m = 0; m < 12; m += 1) {
    const days = MONTH_DAYS_NON_LEAP[m] ?? 30;
    const shortLabel = MONTH_NAMES_SHORT[m] ?? 'Jan';
    const longLabel = MONTH_NAMES_LONG[m] ?? 'January';
    result.push({
      month: m + 1,
      shortLabel,
      longLabel,
      initial: shortLabel.charAt(0),
      startIndex: offset,
      days,
    });
    offset += days;
  }
  return result;
})();

const MONTH_START_INDEX_SET_2027 = new Set<number>(
  MONTH_STARTS_2027.map((m) => m.startIndex),
);

export function isMonthStartIndex2027(dayIndex: number): boolean {
  return MONTH_START_INDEX_SET_2027.has(dayIndex);
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInMonth(year: number, month1To12: number): number {
  if (month1To12 < 1 || month1To12 > 12) {
    return 0;
  }
  if (month1To12 === 2 && isLeapYear(year)) {
    return 29;
  }
  return MONTH_DAYS_NON_LEAP[month1To12 - 1] ?? 0;
}

export function parseLocalDateParts(
  value: string,
): { year: number; month: number; day: number } | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return null;
  }
  const year = Number(value.slice(0, 4));
  const month = Number(value.slice(5, 7));
  const day = Number(value.slice(8, 10));
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return null;
  }
  const maxDay = daysInMonth(year, month);
  if (maxDay === 0 || day < 1 || day > maxDay) {
    return null;
  }
  return { year, month, day };
}

export function isValidLocalDateString(value: string): value is LocalDateString {
  return parseLocalDateParts(value) !== null;
}

export const LocalDateSchema = z
  .string()
  .refine(isValidLocalDateString, { message: 'Expected valid local YYYY-MM-DD date' });

/**
 * Formats a Date object as local calendar YYYY-MM-DD without UTC conversion.
 */
export function toLocalDateString(date: Date): LocalDateString {
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatClockHMS(date: Date): {
  hh: string;
  mm: string;
  ss: string;
  full: string;
} {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return { hh, mm, ss, full: `${hh}:${mm}:${ss}` };
}

/**
 * Pure integer day-of-year mapping for 2027 (0 = 2027-01-01 .. 364 = 2027-12-31).
 * Immune to DST hour shifts (e.g. 28 March and 31 October 2027).
 */
export function dayIndexIn2027(dateStr: LocalDateString): number | null {
  const parts = parseLocalDateParts(dateStr);
  if (!parts || parts.year !== 2027) {
    return null;
  }
  const monthStart = MONTH_STARTS_2027[parts.month - 1];
  if (!monthStart) {
    return null;
  }
  return monthStart.startIndex + (parts.day - 1);
}

/**
 * Converts a 2027 day index (0..364) into its exact YYYY-MM-DD string using pure integer arithmetic.
 */
export function dateFrom2027DayIndex(index: number): LocalDateString {
  const clamped = Math.max(0, Math.min(TOTAL_DAYS_2027 - 1, Math.round(index)));
  for (let m = MONTH_STARTS_2027.length - 1; m >= 0; m -= 1) {
    const entry = MONTH_STARTS_2027[m];
    if (entry && clamped >= entry.startIndex) {
      const day = clamped - entry.startIndex + 1;
      const mm = String(entry.month).padStart(2, '0');
      const dd = String(day).padStart(2, '0');
      return `2027-${mm}-${dd}`;
    }
  }
  return '2027-01-01';
}

export function shift2027DayIndex(currentIndex: number, delta: number): number {
  return Math.max(0, Math.min(TOTAL_DAYS_2027 - 1, currentIndex + delta));
}

/**
 * Angle in degrees clockwise from 12 o'clock (0 deg = 1 Jan 2027).
 */
export function dayIndexToAngleDeg(index: number): number {
  const normalized = ((index % TOTAL_DAYS_2027) + TOTAL_DAYS_2027) % TOTAL_DAYS_2027;
  return (normalized / TOTAL_DAYS_2027) * 360;
}

export function dayIndexToSvgPoint(
  index: number,
  cx: number,
  cy: number,
  radius: number,
): { x: number; y: number; angleDeg: number; angleRad: number } {
  const angleDeg = dayIndexToAngleDeg(index);
  const angleRad = (angleDeg * Math.PI) / 180;
  return {
    x: cx + radius * Math.sin(angleRad),
    y: cy - radius * Math.cos(angleRad),
    angleDeg,
    angleRad,
  };
}

/**
 * Maps a pointer position around (centerX, centerY) clockwise from 12 o'clock to day index 0..364.
 */
export function pointerToDayIndex(
  clientX: number,
  clientY: number,
  centerX: number,
  centerY: number,
): number {
  const dx = clientX - centerX;
  const dy = clientY - centerY;
  const rawDeg = (Math.atan2(dx, -dy) * 180) / Math.PI;
  const clockwiseDeg = (rawDeg + 360) % 360;
  return Math.min(
    TOTAL_DAYS_2027 - 1,
    Math.floor((clockwiseDeg / 360) * TOTAL_DAYS_2027),
  );
}

/**
 * Formats a YYYY-MM-DD date string into human-readable labels using local noon (DST-safe).
 */
export function formatHumanDate(dateStr: LocalDateString): {
  weekdayShort: string;
  dayMonthYear: string;
  longMonthDayYear: string;
  full: string;
} {
  const parts = parseLocalDateParts(dateStr);
  if (!parts) {
    return {
      weekdayShort: '',
      dayMonthYear: dateStr,
      longMonthDayYear: dateStr,
      full: dateStr,
    };
  }
  const noonDate = new Date(parts.year, parts.month - 1, parts.day, 12, 0, 0);
  const weekdayShort = WEEKDAYS_SHORT[noonDate.getDay()] ?? 'Mon';
  const shortMonth = MONTH_NAMES_SHORT[parts.month - 1] ?? 'Jan';
  const longMonth = MONTH_NAMES_LONG[parts.month - 1] ?? 'January';
  const dayMonthYear = `${parts.day} ${shortMonth} ${parts.year}`;
  const longMonthDayYear = `${parts.day} ${longMonth} ${parts.year}`;
  return {
    weekdayShort,
    dayMonthYear,
    longMonthDayYear,
    full: `${weekdayShort}, ${dayMonthYear}`,
  };
}
