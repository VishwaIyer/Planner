import type { ChessMistake, Paper } from '@/lib/schemas';

export const PAPER_RECALL_OFFSETS = {
  day3: 3,
  day14: 14,
  day45: 45,
} as const;

export type PaperRecallSlot = keyof typeof PAPER_RECALL_OFFSETS;

export function addDaysDateKey(dateKey: string, days: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y ?? 2027, (m ?? 1) - 1, (d ?? 1) + days));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

/**
 * Generates the 3 / 14 / 45 day recall schedule for a research paper from a base Dublin dateKey.
 */
export function buildPaperRecallSchedule(baseDateKey: string): {
  day3: string;
  day14: string;
  day45: string;
} {
  return {
    day3: addDaysDateKey(baseDateKey, PAPER_RECALL_OFFSETS.day3),
    day14: addDaysDateKey(baseDateKey, PAPER_RECALL_OFFSETS.day14),
    day45: addDaysDateKey(baseDateKey, PAPER_RECALL_OFFSETS.day45),
  };
}

export interface DuePaperRecall {
  paper: Paper;
  slot: PaperRecallSlot;
  dueDateKey: string;
}

/**
 * Returns all paper recall slots due on or before `todayDateKey` that have not yet been completed.
 */
export function getDuePaperRecalls(papers: Paper[], todayDateKey: string): DuePaperRecall[] {
  const due: DuePaperRecall[] = [];
  const slots: PaperRecallSlot[] = ['day3', 'day14', 'day45'];

  for (const paper of papers) {
    for (const slot of slots) {
      const scheduled = paper.recallSchedule[slot];
      const completed = paper.recallCompleted[slot];
      if (scheduled && !completed && scheduled <= todayDateKey) {
        due.push({ paper, slot, dueDateKey: scheduled });
      }
    }
  }

  return due.sort((a, b) => a.dueDateKey.localeCompare(b.dueDateKey));
}

/**
 * SM-2 spaced repetition review update for Chess Mistake FEN deck.
 * quality: 0 (missed again) to 5 (instant recall).
 */
export function reviewChessMistake(
  mistake: ChessMistake,
  quality: 0 | 1 | 2 | 3 | 4 | 5,
  todayDateKey: string,
  nowIso: string = new Date().toISOString()
): ChessMistake {
  let repetitions = mistake.repetitions;
  let intervalDays = mistake.intervalDays;
  let easeFactor = mistake.easeFactor;

  if (quality < 3) {
    repetitions = 0;
    intervalDays = 1;
  } else {
    repetitions += 1;
    if (repetitions === 1) {
      intervalDays = 1;
    } else if (repetitions === 2) {
      intervalDays = 6;
    } else {
      intervalDays = Math.max(1, Math.round(intervalDays * easeFactor));
    }
  }

  easeFactor = Number(
    Math.max(1.3, Math.min(3.5, easeFactor + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02)))).toFixed(2)
  );

  return {
    ...mistake,
    repetitions,
    intervalDays,
    easeFactor,
    nextReviewDateKey: addDaysDateKey(todayDateKey, intervalDays),
    lastReviewedAt: nowIso,
  };
}

/**
 * Returns chess mistakes due for puzzle review on or before `todayDateKey`.
 */
export function getDueChessMistakes(mistakes: ChessMistake[], todayDateKey: string): ChessMistake[] {
  return mistakes
    .filter((m) => m.nextReviewDateKey <= todayDateKey)
    .sort((a, b) => a.nextReviewDateKey.localeCompare(b.nextReviewDateKey));
}
