import { describe, expect, it } from 'vitest';
import { buildTodaySentence } from '../todaySentence';

describe('buildTodaySentence', () => {
  it('renders opening morning sentence matching PRD example style', () => {
    expect(
      buildTodaySentence({
        weekday: 'Friday',
        capacityMinutes: 360,
        threeCount: 3,
        completedCount: 0,
        totalCount: 6,
      }),
    ).toBe('Friday. Six hours, three things that matter.');
  });

  it('renders mid-day progress sentence when blocks are completed', () => {
    expect(
      buildTodaySentence({
        weekday: 'Thursday',
        capacityMinutes: 360,
        threeCount: 2,
        completedCount: 1,
        totalCount: 6,
      }),
    ).toBe('Thursday. 1 done, 5 blocks left to run.');
  });

  it('renders empty and closed scene sentences cleanly', () => {
    expect(
      buildTodaySentence({
        weekday: 'Sunday',
        capacityMinutes: 480,
        threeCount: 0,
        completedCount: 0,
        totalCount: 0,
      }),
    ).toBe('Sunday. Eight hours open, nothing planned yet.');

    expect(
      buildTodaySentence({
        weekday: 'Monday',
        capacityMinutes: 360,
        threeCount: 0,
        completedCount: 4,
        totalCount: 4,
      }),
    ).toBe('Monday. Scene closed — all 4 blocks done.');
  });
});
