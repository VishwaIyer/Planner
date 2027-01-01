import type { BudgetEntry, Goal } from '@/lib/schemas';
import { getDublinParts } from './time';

export interface ParsedQuickTask {
  kind: 'task';
  title: string;
  estimateMinutes: number;
  goalId: string | null;
  tags: string[];
  dueDateKey: string | null;
  energy: 'deep' | 'light';
}

export interface ParsedQuickBudget {
  kind: 'budget';
  amountMinor: number;
  currency: 'EUR' | 'INR';
  description: string;
  suggestedCategory: string;
}

export type QuickAddResult = ParsedQuickTask | ParsedQuickBudget;

const WEEKDAY_MAP: Record<string, number> = {
  mon: 1,
  monday: 1,
  tue: 2,
  tues: 2,
  tuesday: 2,
  wed: 3,
  wednesday: 3,
  thu: 4,
  thur: 4,
  thurs: 4,
  thursday: 4,
  fri: 5,
  friday: 5,
  sat: 6,
  saturday: 6,
  sun: 0,
  sunday: 0,
};

function addDaysToDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y ?? 2027, (m ?? 1) - 1, (d ?? 1) + deltaDays));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

function nextWeekdayDateKey(baseDateKey: string, targetUtcDay: number): string {
  const [y, m, d] = baseDateKey.split('-').map(Number);
  const base = new Date(Date.UTC(y ?? 2027, (m ?? 1) - 1, d ?? 1));
  const currentDay = base.getUTCDay();
  let diff = (targetUtcDay - currentDay + 7) % 7;
  if (diff === 0) diff = 7;
  return addDaysToDateKey(baseDateKey, diff);
}

/**
 * Parses a fast budget entry such as "12.50 lunch", "€4.80 coffee", or "₹450 dinner".
 * Returns null if the input does not start with a monetary amount.
 */
export function parseQuickBudgetEntry(
  rawInput: string,
  pastEntries: BudgetEntry[] = []
): ParsedQuickBudget | null {
  const trimmed = rawInput.trim();
  const match = trimmed.match(/^(?:(€|eur|₹|inr)\s*)?(\d+(?:\.\d{1,2})?)\s+(.+)$/i);
  if (!match) return null;

  const currencyToken = (match[1] ?? '').toLowerCase();
  const amountStr = match[2];
  const description = (match[3] ?? '').trim();
  if (!amountStr || !description) return null;

  // Avoid mistaking "45m something" or "2027 goal" for a budget entry
  if (/^\d{4}$/.test(amountStr) && !currencyToken) return null;

  const [wholePart, fracPart = ''] = amountStr.split('.');
  const minor = Number(wholePart) * 100 + Number(fracPart.padEnd(2, '0'));
  if (!Number.isFinite(minor) || minor <= 0) return null;

  const currency: 'EUR' | 'INR' =
    currencyToken === '₹' || currencyToken === 'inr' ? 'INR' : 'EUR';

  const suggestedCategory = guessBudgetCategory(description, pastEntries);

  return {
    kind: 'budget',
    amountMinor: minor,
    currency,
    description,
    suggestedCategory,
  };
}

/**
 * Guesses a budget category from past entries by matching description keywords,
 * falling back to lightweight keyword heuristics.
 */
export function guessBudgetCategory(
  description: string,
  pastEntries: BudgetEntry[] = []
): string {
  const normalized = description.toLowerCase().trim();
  const tokens = normalized.split(/\s+/).filter((t) => t.length >= 3);

  // 1. Check past entries for exact or keyword match (most recent wins)
  const counts = new Map<string, number>();
  for (const entry of pastEntries) {
    if (entry.kind !== 'expense') continue;
    const desc = entry.description.toLowerCase();
    if (desc === normalized) {
      return entry.category;
    }
    for (const tok of tokens) {
      if (desc.includes(tok)) {
        counts.set(entry.category, (counts.get(entry.category) ?? 0) + 1);
      }
    }
  }

  let bestCat = '';
  let bestScore = 0;
  for (const [cat, score] of counts.entries()) {
    if (score > bestScore) {
      bestScore = score;
      bestCat = cat;
    }
  }
  if (bestCat) return bestCat;

  // 2. Clean fallback heuristics
  if (/(lunch|dinner|breakfast|coffee|cafe|food|grocer|tesco|lidl|aldi|dunnes|supervalu)/i.test(normalized)) {
    return 'Food & Groceries';
  }
  if (/(bus|leap|train|dart|taxi|uber|freenow|fuel|flight)/i.test(normalized)) {
    return 'Transport';
  }
  if (/(rent|electric|gas|wifi|broadband|bill|phone)/i.test(normalized)) {
    return 'Housing & Bills';
  }
  if (/(gym|protein|run|shoes|physio)/i.test(normalized)) {
    return 'Fitness';
  }
  if (/(book|course|software|domain|hosting|claude|chatgpt|notion)/i.test(normalized)) {
    return 'Tools & Learning';
  }
  return 'General';
}

/**
 * Parses a one-line task entry like:
 *   "Edit reel for client 45m #video fri"
 *   "Review transformer paper 1.5h #career tomorrow @deep"
 */
export function parseQuickTask(
  rawInput: string,
  goals: Goal[] = [],
  now: Date = new Date()
): ParsedQuickTask {
  const baseDateKey = getDublinParts(now).dateKey;
  const tokens = rawInput.trim().split(/\s+/).filter(Boolean);

  let estimateMinutes = 45;
  let dueDateKey: string | null = null;
  let energy: 'deep' | 'light' = 'deep';
  let goalId: string | null = null;
  const tags: string[] = [];
  const titleParts: string[] = [];

  for (const token of tokens) {
    const lower = token.toLowerCase();

    // Duration: 45m, 90min, 1h, 1.5h, 2hr
    const durMinMatch = lower.match(/^(\d{1,3})(?:m|min|mins)$/);
    if (durMinMatch) {
      const mins = Number(durMinMatch[1]);
      if (mins >= 5 && mins <= 480) {
        estimateMinutes = mins;
        continue;
      }
    }
    const durHrMatch = lower.match(/^(\d+(?:\.\d+)?)(?:h|hr|hrs)$/);
    if (durHrMatch) {
      const mins = Math.round(Number(durHrMatch[1]) * 60);
      if (mins >= 5 && mins <= 480) {
        estimateMinutes = mins;
        continue;
      }
    }

    // Tag / Goal: #video, #career, #chess, etc.
    if (token.startsWith('#') && token.length > 1) {
      const tag = lower.slice(1);
      tags.push(tag);
      const matchedGoal = goals.find(
        (g) =>
          g.shortTag.toLowerCase() === tag ||
          g.title.toLowerCase().includes(tag) ||
          g.id.toLowerCase().includes(tag)
      );
      if (matchedGoal && !goalId) {
        goalId = matchedGoal.id;
      }
      continue;
    }

    // Energy: @deep, @light, !light, !deep
    if (lower === '@light' || lower === '!light') {
      energy = 'light';
      continue;
    }
    if (lower === '@deep' || lower === '!deep') {
      energy = 'deep';
      continue;
    }

    // Due date keywords: today, tomorrow, tom, mon..sun, YYYY-MM-DD
    if (lower === 'today' || lower === 'tod') {
      dueDateKey = baseDateKey;
      continue;
    }
    if (lower === 'tomorrow' || lower === 'tom') {
      dueDateKey = addDaysToDateKey(baseDateKey, 1);
      continue;
    }
    if (lower in WEEKDAY_MAP) {
      dueDateKey = nextWeekdayDateKey(baseDateKey, WEEKDAY_MAP[lower]!);
      continue;
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(lower)) {
      dueDateKey = lower;
      continue;
    }

    titleParts.push(token);
  }

  return {
    kind: 'task',
    title: titleParts.join(' ').trim() || rawInput.trim(),
    estimateMinutes,
    goalId,
    tags,
    dueDateKey,
    energy,
  };
}

/**
 * Unified parser: detects budget fast entry first ("12.50 lunch"), otherwise parses as a task.
 */
export function parseQuickAdd(
  rawInput: string,
  options: { goals?: Goal[]; pastBudgetEntries?: BudgetEntry[]; now?: Date } = {}
): QuickAddResult {
  const budget = parseQuickBudgetEntry(rawInput, options.pastBudgetEntries);
  if (budget) return budget;
  return parseQuickTask(rawInput, options.goals, options.now);
}
