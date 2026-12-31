import { describe, expect, it } from 'vitest';
import {
  MONTH_STARTS_2027,
  TOTAL_DAYS_2027,
  dateFrom2027DayIndex,
  dayIndexIn2027,
  dayIndexToAngleDeg,
  dayIndexToSvgPoint,
  formatClockHMS,
  formatHumanDate,
  isValidLocalDateString,
  pointerToDayIndex,
  shift2027DayIndex,
  toLocalDateString,
} from '../localDate';

describe('localDate pure helpers', () => {
  it('formats local YYYY-MM-DD without UTC drift near midnight', () => {
    // Local 00:05 on 1 Jan 2027 — in UTC+4 (Dubai) this is still 2026-12-31T20:05Z in UTC!
    const localNewYear = new Date(2027, 0, 1, 0, 5, 9);
    expect(toLocalDateString(localNewYear)).toBe('2027-01-01');

    const localNewYearsEve = new Date(2026, 11, 31, 23, 59, 55);
    expect(toLocalDateString(localNewYearsEve)).toBe('2026-12-31');
  });

  it('validates calendar-accurate YYYY-MM-DD strings (2027 is not a leap year)', () => {
    expect(isValidLocalDateString('2026-12-31')).toBe(true);
    expect(isValidLocalDateString('2027-01-01')).toBe(true);
    expect(isValidLocalDateString('2027-02-28')).toBe(true);
    expect(isValidLocalDateString('2027-02-29')).toBe(false);
    expect(isValidLocalDateString('2027-13-01')).toBe(false);
    expect(isValidLocalDateString('2027-1-1')).toBe(false);
  });

  it('formats 24-hour HH:MM:SS clock strings with leading zeros', () => {
    expect(formatClockHMS(new Date(2026, 11, 31, 0, 4, 9))).toEqual({
      hh: '00',
      mm: '04',
      ss: '09',
      full: '00:04:09',
    });
    expect(formatClockHMS(new Date(2026, 11, 31, 23, 59, 50))).toEqual({
      hh: '23',
      mm: '59',
      ss: '50',
      full: '23:59:50',
    });
  });

  it('round-trips every single one of the 365 days of 2027 accurately (DST-safe)', () => {
    expect(TOTAL_DAYS_2027).toBe(365);
    expect(dayIndexIn2027('2026-12-31')).toBeNull();
    expect(dayIndexIn2027('2028-01-01')).toBeNull();

    const seen = new Set<string>();
    for (let i = 0; i < TOTAL_DAYS_2027; i += 1) {
      const dateStr = dateFrom2027DayIndex(i);
      expect(isValidLocalDateString(dateStr)).toBe(true);
      expect(dayIndexIn2027(dateStr)).toBe(i);
      seen.add(dateStr);
    }
    expect(seen.size).toBe(365);
    expect(dateFrom2027DayIndex(0)).toBe('2027-01-01');
    expect(dateFrom2027DayIndex(58)).toBe('2027-02-28');
    expect(dateFrom2027DayIndex(59)).toBe('2027-03-01');
    // Irish DST transitions: 28 March 2027 & 31 October 2027
    expect(dayIndexIn2027('2027-03-28')).toBe(86);
    expect(dateFrom2027DayIndex(86)).toBe('2027-03-28');
    expect(dayIndexIn2027('2027-10-31')).toBe(303);
    expect(dateFrom2027DayIndex(303)).toBe('2027-10-31');
    expect(dateFrom2027DayIndex(364)).toBe('2027-12-31');
  });

  it('maps ring geometry clockwise from 12 o’clock across all quadrants', () => {
    const cx = 260;
    const cy = 260;
    const r = 200;

    expect(dayIndexToAngleDeg(0)).toBe(0);
    const jan1Pt = dayIndexToSvgPoint(0, cx, cy, r);
    expect(jan1Pt.x).toBeCloseTo(260, 5);
    expect(jan1Pt.y).toBeCloseTo(60, 5);

    // 12 o'clock -> index 0 (1 Jan)
    expect(pointerToDayIndex(cx, cy - r, cx, cy)).toBe(0);
    // 3 o'clock -> ~quarter year (index 91 = 2 Apr 2027)
    expect(pointerToDayIndex(cx + r, cy, cx, cy)).toBe(91);
    // 6 o'clock -> ~half year (index 182 = 2 Jul 2027)
    expect(pointerToDayIndex(cx, cy + r, cx, cy)).toBe(182);
    // 9 o'clock -> ~three-quarters year (index 273 = 1 Oct 2027)
    expect(pointerToDayIndex(cx - r, cy, cx, cy)).toBe(273);
    // Just left of 12 o'clock -> index 364 (31 Dec 2027)
    expect(pointerToDayIndex(cx - 1, cy - r, cx, cy)).toBe(364);
  });

  it('exposes accurate month boundaries and human date formatting', () => {
    expect(MONTH_STARTS_2027).toHaveLength(12);
    expect(MONTH_STARTS_2027[0]?.startIndex).toBe(0);
    expect(MONTH_STARTS_2027[2]?.startIndex).toBe(59); // 1 Mar 2027
    expect(MONTH_STARTS_2027[11]?.startIndex).toBe(334); // 1 Dec 2027

    expect(formatHumanDate('2026-12-31').full).toBe('Thu, 31 Dec 2026');
    expect(formatHumanDate('2027-01-01').full).toBe('Fri, 1 Jan 2027');
    expect(formatHumanDate('2027-03-14').full).toBe('Sun, 14 Mar 2027');
  });

  it('clamps keyboard day-index stepping cleanly within 0..364', () => {
    expect(shift2027DayIndex(0, -1)).toBe(0);
    expect(shift2027DayIndex(0, 1)).toBe(1);
    expect(shift2027DayIndex(364, 1)).toBe(364);
    expect(shift2027DayIndex(100, -30)).toBe(70);
  });
});
