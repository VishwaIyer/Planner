export const DUBLIN_TZ = 'Europe/Dublin';

export interface DublinDateParts {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
  hour: number; // 0-23
  minute: number; // 0-59
  second: number; // 0-59
  weekday: string; // e.g. "Thursday"
  weekdayShort: string; // e.g. "Thu"
  monthLong: string; // e.g. "December"
  dateKey: string; // YYYY-MM-DD in Europe/Dublin
}

const partsFormatter = new Intl.DateTimeFormat('en-IE', {
  timeZone: DUBLIN_TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
  weekday: 'long',
});

const shortWeekdayFormatter = new Intl.DateTimeFormat('en-IE', {
  timeZone: DUBLIN_TZ,
  weekday: 'short',
});

const longMonthFormatter = new Intl.DateTimeFormat('en-IE', {
  timeZone: DUBLIN_TZ,
  month: 'long',
});

function readPart(parts: Intl.DateTimeFormatPart[], type: Intl.DateTimeFormatPartTypes): string {
  return parts.find((p) => p.type === type)?.value ?? '0';
}

export function getDublinParts(date: Date = new Date()): DublinDateParts {
  const parts = partsFormatter.formatToParts(date);
  const year = Number(readPart(parts, 'year'));
  const month = Number(readPart(parts, 'month'));
  const day = Number(readPart(parts, 'day'));
  const rawHour = Number(readPart(parts, 'hour'));
  // Some Intl implementations format midnight as 24
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = Number(readPart(parts, 'minute'));
  const second = Number(readPart(parts, 'second'));
  const weekday = readPart(parts, 'weekday');
  const weekdayShort = shortWeekdayFormatter.format(date);
  const monthLong = longMonthFormatter.format(date);

  const dateKey = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

  return {
    year,
    month,
    day,
    hour,
    minute,
    second,
    weekday,
    weekdayShort,
    monthLong,
    dateKey,
  };
}

/** Progress through the full 24h Dublin day (0.0 at 00:00:00 to 1.0 at 23:59:59). */
export function getDublinDayProgress(date: Date = new Date()): number {
  const { hour, minute, second } = getDublinParts(date);
  const totalSeconds = hour * 3600 + minute * 60 + second;
  return Math.max(0, Math.min(1, totalSeconds / 86400));
}

export function formatDublinClock(date: Date = new Date()): string {
  const { hour, minute } = getDublinParts(date);
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

export function getDayOfYear(date: Date = new Date()): number {
  const { year, month, day } = getDublinParts(date);
  const current = Date.UTC(year, month - 1, day);
  const start = Date.UTC(year, 0, 1);
  return Math.floor((current - start) / 86_400_000) + 1;
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function getDaysInYear(year: number): number {
  return isLeapYear(year) ? 366 : 365;
}

export function formatMinutesCompact(minutes: number): string {
  if (minutes <= 0) return '0m';
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hrs === 0) return `${mins}m`;
  if (mins === 0) return `${hrs}h`;
  return `${hrs}h ${mins}m`;
}

export function formatSecondsTimer(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/** ISO Monday-start weekday index: Mon = 0 ... Sun = 6 */
export function getMondayWeekdayIndex(date: Date = new Date()): number {
  const { year, month, day } = getDublinParts(date);
  const utcDay = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return (utcDay + 6) % 7;
}
