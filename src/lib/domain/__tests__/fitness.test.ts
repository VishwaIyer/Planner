import { describe, expect, it } from 'vitest';
import type { FitnessLog } from '@/lib/schemas';
import {
  computeRunPaceSecPerKm,
  detectBackToBackHardLegAndRun,
  formatRunPace,
} from '../fitness';

describe('fitness engine', () => {
  it('computes and formats running pace', () => {
    const pace = computeRunPaceSecPerKm(5, 1525); // 25m25s for 5k -> 5:05 /km
    expect(pace).toBe(305);
    expect(formatRunPace(pace)).toBe('5:05 /km');
    expect(computeRunPaceSecPerKm(0, 600)).toBeNull();
  });

  it('flags back-to-back hard leg strength and hard run sessions', () => {
    const logs: FitnessLog[] = [
      {
        id: 'f1',
        dateKey: '2027-01-10',
        templateId: null,
        sessionType: 'strength',
        title: 'Heavy Squats & RDLs',
        durationMinutes: 60,
        intensity: 'hard',
        isHardLeg: true,
        isHardRun: false,
        lifts: [],
        run: null,
        sleepHours: 7.5,
        feeling: 4,
        notes: '',
        createdAt: '2027-01-10T18:00:00Z',
      },
      {
        id: 'f2',
        dateKey: '2027-01-11',
        templateId: null,
        sessionType: 'intervals',
        title: '400m Track Repeats',
        durationMinutes: 45,
        intensity: 'hard',
        isHardLeg: false,
        isHardRun: true,
        lifts: [],
        run: { distanceKm: 6, durationSeconds: 1680, paceSecPerKm: 280 },
        sleepHours: 7,
        feeling: 3,
        notes: '',
        createdAt: '2027-01-11T18:00:00Z',
      },
      {
        id: 'f3',
        dateKey: '2027-01-14',
        templateId: null,
        sessionType: 'strength',
        title: 'Heavy Squats',
        durationMinutes: 55,
        intensity: 'hard',
        isHardLeg: true,
        isHardRun: false,
        lifts: [],
        run: null,
        sleepHours: 8,
        feeling: 5,
        notes: '',
        createdAt: '2027-01-14T18:00:00Z',
      },
    ];

    const warnings = detectBackToBackHardLegAndRun(logs);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]?.earlierDateKey).toBe('2027-01-10');
    expect(warnings[0]?.laterDateKey).toBe('2027-01-11');
  });
});
