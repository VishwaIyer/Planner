import type { FitnessLog } from '@/lib/schemas';

/**
 * Computes running pace in seconds per kilometre. Returns null for zero distance.
 */
export function computeRunPaceSecPerKm(distanceKm: number, durationSeconds: number): number | null {
  if (distanceKm <= 0 || durationSeconds <= 0) return null;
  return Math.round(durationSeconds / distanceKm);
}

/**
 * Formats seconds per km as mm:ss /km (e.g. 305 -> "5:05 /km").
 */
export function formatRunPace(paceSecPerKm: number | null): string {
  if (paceSecPerKm === null || paceSecPerKm <= 0) return '—';
  const mins = Math.floor(paceSecPerKm / 60);
  const secs = paceSecPerKm % 60;
  return `${mins}:${String(secs).padStart(2, '0')} /km`;
}

export interface BackToBackWarning {
  earlierDateKey: string;
  laterDateKey: string;
  earlierTitle: string;
  laterTitle: string;
  message: string;
}

function dateKeyToEpochDays(key: string): number {
  const [y, m, d] = key.split('-').map(Number);
  return Math.floor(Date.UTC(y ?? 2027, (m ?? 1) - 1, d ?? 1) / 86_400_000);
}

function isHardLegSession(log: FitnessLog): boolean {
  if (log.isHardLeg) return true;
  return (
    log.sessionType === 'strength' &&
    log.intensity === 'hard' &&
    /(leg|squat|deadlift|lower|lunge)/i.test(log.title)
  );
}

function isHardRunSession(log: FitnessLog): boolean {
  if (log.isHardRun) return true;
  return (
    (log.sessionType === 'run' || log.sessionType === 'intervals') &&
    log.intensity === 'hard'
  );
}

/**
 * Detects back-to-back days (1 day apart) where a hard leg session and a hard run/intervals
 * session collide, in either order.
 */
export function detectBackToBackHardLegAndRun(logs: FitnessLog[]): BackToBackWarning[] {
  const sorted = [...logs].sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  const warnings: BackToBackWarning[] = [];

  for (let i = 0; i < sorted.length; i++) {
    const a = sorted[i];
    if (!a) continue;
    const dayA = dateKeyToEpochDays(a.dateKey);

    for (let j = i + 1; j < sorted.length; j++) {
      const b = sorted[j];
      if (!b) continue;
      const diff = dateKeyToEpochDays(b.dateKey) - dayA;
      if (diff > 1) break;
      if (diff === 0) continue;

      const pair1 = isHardLegSession(a) && isHardRunSession(b);
      const pair2 = isHardRunSession(a) && isHardLegSession(b);

      if (pair1 || pair2) {
        warnings.push({
          earlierDateKey: a.dateKey,
          laterDateKey: b.dateKey,
          earlierTitle: a.title,
          laterTitle: b.title,
          message: `Back-to-back lower-body load: "${a.title}" (${a.dateKey}) followed by "${b.title}" (${b.dateKey}). Consider spacing hard legs and hard runs by 48h.`,
        });
      }
    }
  }

  return warnings;
}
