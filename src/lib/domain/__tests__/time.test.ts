import { describe, expect, it } from 'vitest';
import {
  formatDublinClock,
  formatMinutesCompact,
  formatSecondsTimer,
  getDayOfYear,
  getDaysInYear,
  getDublinDayProgress,
  getDublinParts,
  getMondayWeekdayIndex,
} from '../time';

describe('time (Europe/Dublin)', () => {
  it('converts UTC instants accurately across Irish DST spring forward (2027-03-28)', () => {
    // 2027-03-28 00:30 UTC is 00:30 GMT in Dublin (before 01:00 switch)
    const before = new Date('2027-03-28T00:30:00Z');
    expect(formatDublinClock(before)).toBe('00:30');
    expect(getDublinParts(before).dateKey).toBe('2027-03-28');

    // 2027-03-28 01:30 UTC is 02:30 IST in Dublin (after 01:00 -> 02:00 switch)
    const after = new Date('2027-03-28T01:30:00Z');
    expect(formatDublinClock(after)).toBe('02:30');
    expect(getDublinParts(after).dateKey).toBe('2027-03-28');
  });

  it('converts UTC instants accurately across Irish DST fall back (2027-10-31)', () => {
    // 2027-10-31 00:30 UTC is 01:30 IST in Dublin
    const before = new Date('2027-10-31T00:30:00Z');
    expect(formatDublinClock(before)).toBe('01:30');

    // 2027-10-31 01:30 UTC is 01:30 GMT in Dublin
    const after = new Date('2027-10-31T01:30:00Z');
    expect(formatDublinClock(after)).toBe('01:30');
  });

  it('handles 2027 day-of-year and Monday-start weekday index', () => {
    const jan1 = new Date('2027-01-01T12:00:00Z'); // Friday
    expect(getDayOfYear(jan1)).toBe(1);
    expect(getDaysInYear(2027)).toBe(365);
    expect(getMondayWeekdayIndex(jan1)).toBe(4); // Mon=0..Fri=4

    const dec31 = new Date('2027-12-31T12:00:00Z');
    expect(getDayOfYear(dec31)).toBe(365);

    const sun = new Date('2027-01-03T12:00:00Z');
    expect(getMondayWeekdayIndex(sun)).toBe(6);
  });

  it('computes 24h day progress strictly between 0 and 1', () => {
    expect(getDublinDayProgress(new Date('2027-01-10T00:00:00Z'))).toBeCloseTo(0, 5);
    expect(getDublinDayProgress(new Date('2027-01-10T12:00:00Z'))).toBeCloseTo(0.5, 5);
  });

  it('formats durations and focus timers cleanly', () => {
    expect(formatMinutesCompact(0)).toBe('0m');
    expect(formatMinutesCompact(45)).toBe('45m');
    expect(formatMinutesCompact(120)).toBe('2h');
    expect(formatMinutesCompact(135)).toBe('2h 15m');

    expect(formatSecondsTimer(90)).toBe('01:30');
    expect(formatSecondsTimer(3661)).toBe('01:01:01');
  });
});
