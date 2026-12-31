import type {
  BudgetCategory,
  BudgetEntry,
  BudgetGoal,
  BudgetMonth,
  BudgetSubscription,
} from '@/lib/schemas';

/**
 * Strict integer minor-unit helpers for Budget UI.
 * Never stores floating point amounts.
 */

export function parseMajorToMinor(raw: string): number {
  const cleaned = raw.trim().replace(/,/g, '');
  const match = cleaned.match(/^-?(\d+)(?:\.(\d{1,2}))?/);
  if (!match) return 0;
  const whole = Number.parseInt(match[1] ?? '0', 10);
  const fracStr = (match[2] ?? '').padEnd(2, '0');
  const frac = Number.parseInt(fracStr || '0', 10);
  if (!Number.isFinite(whole) || !Number.isFinite(frac)) return 0;
  const minor = whole * 100 + frac;
  return cleaned.startsWith('-') ? -minor : minor;
}

export function convertToEurMinor(
  originalMinor: number,
  currency: 'EUR' | 'INR',
  fxRateInrPerEur: number
): number {
  if (currency === 'EUR') return Math.round(originalMinor);
  const safeRate = fxRateInrPerEur > 0 ? fxRateInrPerEur : 90;
  return Math.round(originalMinor / safeRate);
}

export function formatMinorCurrency(
  minor: number,
  currency: 'EUR' | 'INR' = 'EUR',
  hidden = false
): string {
  if (hidden) return currency === 'EUR' ? '€••••' : '₹••••';
  const sign = minor < 0 ? '-' : '';
  const abs = Math.abs(minor);
  const whole = Math.floor(abs / 100);
  const cents = abs % 100;
  const formattedWhole = whole.toLocaleString('en-IE');
  const symbol = currency === 'EUR' ? '€' : '₹';
  return `${sign}${symbol}${formattedWhole}.${String(cents).padStart(2, '0')}`;
}

export function shiftMonthKey(monthKey: string, deltaMonths: number): string {
  const [yStr, mStr] = monthKey.split('-');
  const year = Number.parseInt(yStr ?? '2027', 10);
  const month = Number.parseInt(mStr ?? '1', 10);
  const d = new Date(Date.UTC(year, month - 1 + deltaMonths, 1));
  return `${String(d.getUTCFullYear()).padStart(4, '0')}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function formatMonthLabel(monthKey: string): string {
  const [yStr, mStr] = monthKey.split('-');
  const year = Number.parseInt(yStr ?? '2027', 10);
  const month = Number.parseInt(mStr ?? '1', 10);
  return new Intl.DateTimeFormat('en-IE', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, 1)));
}

export interface FastEntryParsed {
  amountMinor: number;
  currency: 'EUR' | 'INR';
  description: string;
  guessedCategory: string;
}

export function guessCategoryFromHistory(
  description: string,
  entries: BudgetEntry[],
  categories: BudgetCategory[]
): string {
  const desc = description.trim().toLowerCase();
  if (!desc) return categories[0]?.name ?? 'General';

  // Exact or substring match from past entries (most recent first)
  for (const entry of entries) {
    const past = entry.description.trim().toLowerCase();
    if (!past) continue;
    if (past === desc || past.includes(desc) || desc.includes(past)) {
      return entry.category;
    }
  }

  // Word overlap with past entries
  const words = desc.split(/\s+/).filter((w) => w.length >= 3);
  if (words.length > 0) {
    for (const entry of entries) {
      const past = `${entry.description} ${entry.category}`.toLowerCase();
      if (words.some((w) => past.includes(w))) {
        return entry.category;
      }
    }
    for (const cat of categories) {
      const name = cat.name.toLowerCase();
      if (words.some((w) => name.includes(w) || w.includes(name))) {
        return cat.name;
      }
    }
  }

  // Common keyword fallbacks
  if (/lunch|dinner|coffee|cafe|tesco|lidl|aldi|dunnes|grocer|food|chai/.test(desc)) return 'Food';
  if (/bus|train|leap|uber|taxi|fuel|flight|ryanair/.test(desc)) return 'Transport';
  if (/rent|electric|wifi|broadband|phone|bill/.test(desc)) return 'Bills';
  if (/gym|run|shoes|protein/.test(desc)) return 'Fitness';

  return categories[0]?.name ?? 'General';
}

export function parseFastBudgetInput(
  raw: string,
  entries: BudgetEntry[],
  categories: BudgetCategory[],
  fallbackCurrency: 'EUR' | 'INR' = 'EUR'
): FastEntryParsed | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Match leading amount like "12.50 lunch", "€12.50 lunch", "850 inr chai", "₹450 coffee"
  const match = trimmed.match(/^(?:(€|eur|₹|inr)\s*)?(\d+(?:[.,]\d{1,2})?)\s*(eur|inr|€|₹)?\s*(.*)$/i);
  if (!match) return null;

  const prefixCur = (match[1] ?? '').toLowerCase();
  const numStr = (match[2] ?? '').replace(',', '.');
  const suffixCur = (match[3] ?? '').toLowerCase();
  const desc = (match[4] ?? '').trim();

  const amountMinor = parseMajorToMinor(numStr);
  if (amountMinor <= 0) return null;

  let currency: 'EUR' | 'INR' = fallbackCurrency;
  if (prefixCur === '₹' || prefixCur === 'inr' || suffixCur === '₹' || suffixCur === 'inr') {
    currency = 'INR';
  } else if (prefixCur === '€' || prefixCur === 'eur' || suffixCur === '€' || suffixCur === 'eur') {
    currency = 'EUR';
  }

  return {
    amountMinor,
    currency,
    description: desc || 'Expense',
    guessedCategory: guessCategoryFromHistory(desc, entries, categories),
  };
}

export function computeMonthlyStats(
  month: BudgetMonth | undefined,
  entries: BudgetEntry[]
) {
  let actualIncomeMinor = 0;
  let actualExpenseMinor = 0;
  let actualSavingsMinor = 0;

  const spentByCategory = new Map<string, number>();

  for (const e of entries) {
    if (e.kind === 'income') {
      actualIncomeMinor += e.amountMinorEur;
    } else if (e.kind === 'expense') {
      actualExpenseMinor += e.amountMinorEur;
      const key = e.category.toLowerCase();
      spentByCategory.set(key, (spentByCategory.get(key) ?? 0) + e.amountMinorEur);
    } else if (e.kind === 'savings') {
      actualSavingsMinor += e.amountMinorEur;
      const key = e.category.toLowerCase();
      spentByCategory.set(key, (spentByCategory.get(key) ?? 0) + e.amountMinorEur);
    }
  }

  const plannedIncomeMinor = month?.incomePlannedMinorEur ?? 0;
  const incomeBaseMinor = Math.max(plannedIncomeMinor, actualIncomeMinor);

  const plannedFixedMinor = (month?.categories ?? [])
    .filter((c) => c.group === 'fixed')
    .reduce((sum, c) => sum + c.plannedMinorEur, 0);
  const plannedFlexibleMinor = (month?.categories ?? [])
    .filter((c) => c.group === 'flexible')
    .reduce((sum, c) => sum + c.plannedMinorEur, 0);
  const plannedSavingsMinor = (month?.categories ?? [])
    .filter((c) => c.group === 'savings')
    .reduce((sum, c) => sum + c.plannedMinorEur, 0);

  const totalPlannedOutMinor = plannedFixedMinor + plannedFlexibleMinor + plannedSavingsMinor;
  const totalOutMinor = actualExpenseMinor + actualSavingsMinor;

  // "How much can I still spend this month?"
  // If a monthly plan exists, compare against income base (or total planned if income isn't set yet)
  const safeToSpendBaseMinor = incomeBaseMinor > 0 ? incomeBaseMinor : totalPlannedOutMinor;
  const safeToSpendMinor = safeToSpendBaseMinor - totalOutMinor;

  return {
    plannedIncomeMinor,
    actualIncomeMinor,
    actualExpenseMinor,
    actualSavingsMinor,
    keptMinor: actualIncomeMinor - actualExpenseMinor,
    plannedFixedMinor,
    plannedFlexibleMinor,
    plannedSavingsMinor,
    safeToSpendMinor,
    spentByCategory,
    hasAnyData:
      plannedIncomeMinor > 0 ||
      (month?.categories.length ?? 0) > 0 ||
      entries.length > 0,
  };
}

export function getSubscriptionYearlyMinor(sub: BudgetSubscription): number {
  if (sub.billingCycle === 'monthly') return sub.amountMinorEur * 12;
  if (sub.billingCycle === 'quarterly') return sub.amountMinorEur * 4;
  return sub.amountMinorEur;
}

export function daysBetweenDateKeys(fromDateKey: string, toDateKey: string): number {
  const from = Date.parse(`${fromDateKey}T00:00:00Z`);
  const to = Date.parse(`${toDateKey}T00:00:00Z`);
  if (!Number.isFinite(from) || !Number.isFinite(to)) return 0;
  return Math.round((to - from) / 86_400_000);
}

export function projectGoalFinishDate(goal: BudgetGoal, todayDateKey: string): string | null {
  const remaining = goal.targetMinorEur - goal.currentMinorEur;
  if (remaining <= 0) return 'Reached';
  if (goal.monthlyPaceMinorEur <= 0) return null;
  const monthsNeeded = Math.ceil(remaining / goal.monthlyPaceMinorEur);
  const baseMonthKey = todayDateKey.slice(0, 7);
  const targetMonthKey = shiftMonthKey(baseMonthKey, monthsNeeded);
  return formatMonthLabel(targetMonthKey);
}

export function computeBiggestChangeFromPrevMonth(
  currentEntries: BudgetEntry[],
  prevEntries: BudgetEntry[],
  hidden: boolean
): string {
  if (prevEntries.length === 0) {
    return 'No previous month entries to compare yet.';
  }

  const curTotals = new Map<string, number>();
  const prevTotals = new Map<string, number>();
  const allCats = new Set<string>();

  for (const e of currentEntries) {
    if (e.kind !== 'expense') continue;
    curTotals.set(e.category, (curTotals.get(e.category) ?? 0) + e.amountMinorEur);
    allCats.add(e.category);
  }
  for (const e of prevEntries) {
    if (e.kind !== 'expense') continue;
    prevTotals.set(e.category, (prevTotals.get(e.category) ?? 0) + e.amountMinorEur);
    allCats.add(e.category);
  }

  let topCat = '';
  let topDelta = 0;
  for (const cat of allCats) {
    const delta = (curTotals.get(cat) ?? 0) - (prevTotals.get(cat) ?? 0);
    if (Math.abs(delta) > Math.abs(topDelta)) {
      topDelta = delta;
      topCat = cat;
    }
  }

  if (!topCat || topDelta === 0) return 'Spending is unchanged from last month.';
  const dir = topDelta > 0 ? 'up' : 'down';
  return `${topCat} ${dir} ${formatMinorCurrency(Math.abs(topDelta), 'EUR', hidden)} vs last month`;
}

// ============================================================================
// CSV Parsing & Bank Presets (Revolut, AIB, BOI, HDFC)
// ============================================================================

export type BankPresetId = 'generic' | 'revolut' | 'aib' | 'boi' | 'hdfc';

export interface CsvColumnMapping {
  dateCol: number;
  descCol: number;
  amountCol: number;
  currencyCol: number; // -1 if none
  defaultCurrency: 'EUR' | 'INR';
}

export const BANK_PRESETS: Array<{
  id: BankPresetId;
  label: string;
  defaultCurrency: 'EUR' | 'INR';
  hints: { date: string[]; desc: string[]; amount: string[]; currency: string[] };
}> = [
  {
    id: 'generic',
    label: 'Generic CSV',
    defaultCurrency: 'EUR',
    hints: {
      date: ['date', 'posted', 'time'],
      desc: ['description', 'merchant', 'details', 'narration', 'memo', 'name'],
      amount: ['amount', 'value', 'debit', 'total'],
      currency: ['currency', 'ccy'],
    },
  },
  {
    id: 'revolut',
    label: 'Revolut',
    defaultCurrency: 'EUR',
    hints: {
      date: ['started date', 'completed date', 'date'],
      desc: ['description'],
      amount: ['amount'],
      currency: ['currency'],
    },
  },
  {
    id: 'aib',
    label: 'AIB Ireland',
    defaultCurrency: 'EUR',
    hints: {
      date: ['posted transactions date', 'date'],
      desc: ['description', 'description1'],
      amount: ['debit amount', 'amount'],
      currency: ['currency'],
    },
  },
  {
    id: 'boi',
    label: 'Bank of Ireland (BOI)',
    defaultCurrency: 'EUR',
    hints: {
      date: ['date'],
      desc: ['details', 'description'],
      amount: ['debit', 'amount'],
      currency: ['currency'],
    },
  },
  {
    id: 'hdfc',
    label: 'HDFC Bank (INR)',
    defaultCurrency: 'INR',
    hints: {
      date: ['date', 'value dt'],
      desc: ['narration', 'description'],
      amount: ['withdrawal amt.', 'withdrawal', 'amount'],
      currency: ['currency'],
    },
  },
];

export function parseCsvRows(raw: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    const next = raw[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && next === '\n') i += 1;
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  row.push(cell.trim());
  if (row.some((c) => c.length > 0)) rows.push(row);
  return rows;
}

export function detectMappingForPreset(headers: string[], presetId: BankPresetId): CsvColumnMapping {
  const preset = BANK_PRESETS.find((p) => p.id === presetId) ?? BANK_PRESETS[0]!;
  const lower = headers.map((h) => h.toLowerCase());

  const findCol = (hints: string[], fallback: number): number => {
    for (const hint of hints) {
      const idx = lower.findIndex((h) => h.includes(hint));
      if (idx !== -1) return idx;
    }
    return fallback < headers.length ? fallback : 0;
  };

  const currencyCol = (() => {
    for (const hint of preset.hints.currency) {
      const idx = lower.findIndex((h) => h.includes(hint));
      if (idx !== -1) return idx;
    }
    return -1;
  })();

  return {
    dateCol: findCol(preset.hints.date, 0),
    descCol: findCol(preset.hints.desc, 1),
    amountCol: findCol(preset.hints.amount, 2),
    currencyCol,
    defaultCurrency: preset.defaultCurrency,
  };
}

export function normalizeCsvDateToKey(raw: string, fallbackDateKey: string): string {
  const s = raw.trim();
  // YYYY-MM-DD (optionally followed by timestamp)
  const iso = s.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;

  // DD/MM/YYYY or DD-MM-YYYY (Irish/Indian bank format)
  const dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})/);
  if (dmy) {
    const day = dmy[1]!.padStart(2, '0');
    const month = dmy[2]!.padStart(2, '0');
    let year = dmy[3]!;
    if (year.length === 2) year = `20${year}`;
    return `${year}-${month}-${day}`;
  }

  return fallbackDateKey;
}

export function makeBudgetDedupeHash(
  dateKey: string,
  description: string,
  originalAmountMinor: number,
  currency: string
): string {
  const normDesc = description.trim().toLowerCase().replace(/\s+/g, ' ');
  return `csv:${dateKey}|${normDesc}|${originalAmountMinor}|${currency}`;
}
