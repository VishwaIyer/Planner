import type {
  BudgetCategory,
  BudgetEntry,
  BudgetGoal,
  BudgetMonth,
  BudgetSubscription,
  ClientInvoice,
  MonthCloseSummary,
} from '@/lib/schemas';

/**
 * Converts a decimal currency string (e.g. "12.50") to exact integer minor units (1250)
 * without floating-point rounding drift.
 */
export function parseAmountToMinor(input: string): number | null {
  const cleaned = input.trim().replace(/[€₹,\s]/g, '');
  if (!/^-?\d+(?:\.\d{1,2})?$/.test(cleaned)) return null;
  const negative = cleaned.startsWith('-');
  const unsigned = negative ? cleaned.slice(1) : cleaned;
  const [wholeStr = '0', fracStr = ''] = unsigned.split('.');
  const minor = Number(wholeStr) * 100 + Number(fracStr.padEnd(2, '0'));
  if (!Number.isSafeInteger(minor)) return null;
  return negative ? -minor : minor;
}

/**
 * Formats integer minor units as currency string (e.g. 1250 -> "€12.50").
 * Respects hideAmounts privacy toggle.
 */
export function formatMinorUnits(
  minor: number,
  currency: 'EUR' | 'INR' = 'EUR',
  hideAmounts = false
): string {
  if (hideAmounts) return currency === 'INR' ? '₹••••' : '€••••';
  const symbol = currency === 'INR' ? '₹' : '€';
  const sign = minor < 0 ? '-' : '';
  const abs = Math.abs(Math.trunc(minor));
  const major = Math.floor(abs / 100);
  const cents = abs % 100;
  return `${sign}${symbol}${major.toLocaleString('en-IE')}.${String(cents).padStart(2, '0')}`;
}

/**
 * Converts INR minor units (paise) to EUR minor units (cents) using an explicit FX rate
 * (INR per 1 EUR, e.g. 90 means 90 INR = 1 EUR). Always returns an integer.
 */
export function convertToEurMinor(
  originalMinor: number,
  currency: 'EUR' | 'INR',
  inrPerEur: number
): number {
  if (currency === 'EUR') return Math.trunc(originalMinor);
  if (inrPerEur <= 0) throw new Error('FX rate must be positive.');
  return Math.round(originalMinor / inrPerEur);
}

export interface SafeToSpendReport {
  monthKey: string;
  incomeTotalMinorEur: number;
  fixedPlannedMinorEur: number;
  savingsPlannedMinorEur: number;
  flexibleSpentMinorEur: number;
  totalSpentMinorEur: number;
  totalSavedMinorEur: number;
  safeToSpendMinorEur: number;
}

/**
 * Answers the single primary budget question:
 * "How much can I still spend this month?"
 * Formula (integer minor units only):
 *   effectiveIncome = max(plannedIncome, actualIncome)
 *   safeToSpend = effectiveIncome - fixedObligations - savingsTarget - flexibleSpent
 */
export function computeSafeToSpend(
  month: BudgetMonth | undefined,
  entries: BudgetEntry[],
  monthKey: string
): SafeToSpendReport {
  const monthEntries = entries.filter((e) => e.monthKey === monthKey);

  const actualIncome = monthEntries
    .filter((e) => e.kind === 'income')
    .reduce((sum, e) => sum + e.amountMinorEur, 0);

  const totalSpent = monthEntries
    .filter((e) => e.kind === 'expense')
    .reduce((sum, e) => sum + e.amountMinorEur, 0);

  const totalSaved = monthEntries
    .filter((e) => e.kind === 'savings')
    .reduce((sum, e) => sum + e.amountMinorEur, 0);

  const categories = month?.categories ?? [];
  const fixedNames = new Set(categories.filter((c) => c.group === 'fixed').map((c) => c.name.toLowerCase()));

  const fixedPlanned = categories
    .filter((c) => c.group === 'fixed')
    .reduce((sum, c) => sum + c.plannedMinorEur, 0);

  const savingsPlanned = categories
    .filter((c) => c.group === 'savings')
    .reduce((sum, c) => sum + c.plannedMinorEur, 0);

  const fixedSpent = monthEntries
    .filter((e) => e.kind === 'expense' && fixedNames.has(e.category.toLowerCase()))
    .reduce((sum, e) => sum + e.amountMinorEur, 0);

  const flexibleSpent = totalSpent - fixedSpent;
  const fixedCommitted = Math.max(fixedPlanned, fixedSpent);
  const savingsCommitted = Math.max(savingsPlanned, totalSaved);

  const incomeBase = Math.max(month?.incomePlannedMinorEur ?? 0, actualIncome);
  const safeToSpend = incomeBase - fixedCommitted - savingsCommitted - flexibleSpent;

  return {
    monthKey,
    incomeTotalMinorEur: incomeBase,
    fixedPlannedMinorEur: fixedPlanned,
    savingsPlannedMinorEur: savingsPlanned,
    flexibleSpentMinorEur: flexibleSpent,
    totalSpentMinorEur: totalSpent,
    totalSavedMinorEur: totalSaved,
    safeToSpendMinorEur: safeToSpend,
  };
}

/**
 * Copies a previous month's budget plan into a target monthKey in one tap.
 */
export function copyBudgetMonthPlan(source: BudgetMonth, targetMonthKey: string): BudgetMonth {
  const categories: BudgetCategory[] = source.categories.map((c) => ({ ...c }));
  return {
    monthKey: targetMonthKey,
    incomePlannedMinorEur: source.incomePlannedMinorEur,
    categories,
    closed: false,
    closeSummary: null,
  };
}

/**
 * Computes annualised cost of a subscription in integer EUR minor units.
 */
export function getSubscriptionYearlyMinorEur(sub: BudgetSubscription): number {
  if (!sub.active) return 0;
  if (sub.billingCycle === 'monthly') return sub.amountMinorEur * 12;
  if (sub.billingCycle === 'quarterly') return sub.amountMinorEur * 4;
  return sub.amountMinorEur;
}

/**
 * Returns active subscriptions renewing within the next `windowDays` (default 5 days).
 */
export function getUpcomingSubscriptionRenewals(
  subs: BudgetSubscription[],
  todayDateKey: string,
  windowDays = 5
): Array<{ subscription: BudgetSubscription; daysUntilRenewal: number; yearlyMinorEur: number }> {
  const [ty, tm, td] = todayDateKey.split('-').map(Number);
  const todayMs = Date.UTC(ty ?? 2027, (tm ?? 1) - 1, td ?? 1);

  const upcoming: Array<{ subscription: BudgetSubscription; daysUntilRenewal: number; yearlyMinorEur: number }> = [];

  for (const sub of subs) {
    if (!sub.active) continue;
    const [ry, rm, rd] = sub.renewalDateKey.split('-').map(Number);
    const renewMs = Date.UTC(ry ?? 2027, (rm ?? 1) - 1, rd ?? 1);
    const diffDays = Math.round((renewMs - todayMs) / 86_400_000);
    if (diffDays >= 0 && diffDays <= windowDays) {
      upcoming.push({
        subscription: sub,
        daysUntilRenewal: diffDays,
        yearlyMinorEur: getSubscriptionYearlyMinorEur(sub),
      });
    }
  }

  return upcoming.sort((a, b) => a.daysUntilRenewal - b.daysUntilRenewal);
}

/**
 * Projects finish month (YYYY-MM) for a savings or repayment goal at current monthly pace.
 */
export function projectGoalFinish(
  goal: BudgetGoal,
  currentMonthKey: string
): { remainingMinorEur: number; monthsNeeded: number | null; projectedMonthKey: string | null } {
  const remaining = Math.max(0, goal.targetMinorEur - goal.currentMinorEur);
  if (remaining === 0) {
    return { remainingMinorEur: 0, monthsNeeded: 0, projectedMonthKey: currentMonthKey };
  }
  if (goal.monthlyPaceMinorEur <= 0) {
    return { remainingMinorEur: remaining, monthsNeeded: null, projectedMonthKey: null };
  }

  const monthsNeeded = Math.ceil(remaining / goal.monthlyPaceMinorEur);
  const [y, m] = currentMonthKey.split('-').map(Number);
  const totalMonths = (y ?? 2027) * 12 + ((m ?? 1) - 1) + monthsNeeded;
  const projYear = Math.floor(totalMonths / 12);
  const projMonth = (totalMonths % 12) + 1;
  const projectedMonthKey = `${projYear}-${String(projMonth).padStart(2, '0')}`;

  return { remainingMinorEur: remaining, monthsNeeded, projectedMonthKey };
}

/**
 * Stable deterministic dedupe hash for CSV bank statement rows (never stores card/account numbers).
 */
export function computeBudgetDedupeHash(
  dateKey: string,
  amountMinorEur: number,
  description: string
): string {
  const normalized = `${dateKey}|${amountMinorEur}|${description.trim().toLowerCase().replace(/\s+/g, ' ')}`;
  let hash = 2166136261;
  for (let i = 0; i < normalized.length; i++) {
    hash ^= normalized.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `csv-${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

export interface CsvColumnMapping {
  dateColumn: number;
  descriptionColumn: number;
  amountColumn: number;
  categoryColumn?: number;
  defaultCategory?: string;
}

/**
 * Parses a CSV string into rows (handling quoted fields).
 */
export function parseCsvRows(rawCsv: string): string[][] {
  const lines = rawCsv.split(/\r?\n/).filter((l) => l.trim().length > 0);
  return lines.map((line) => {
    const cells: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ',' && !inQuotes) {
        cells.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    cells.push(current.trim());
    return cells;
  });
}

/**
 * Maps parsed CSV rows into BudgetEntry drafts with dedupe hashes.
 * Positive numbers -> income, negative numbers -> expense (stored as positive amountMinorEur).
 */
export function mapCsvToBudgetEntries(
  rows: string[][],
  mapping: CsvColumnMapping,
  options: { skipHeader?: boolean } = {}
): Array<Omit<BudgetEntry, 'id' | 'createdAt'>> {
  const startIdx = options.skipHeader ?? true ? 1 : 0;
  const entries: Array<Omit<BudgetEntry, 'id' | 'createdAt'>> = [];

  for (let i = startIdx; i < rows.length; i++) {
    const row = rows[i];
    if (!row) continue;
    const rawDate = (row[mapping.dateColumn] ?? '').trim();
    const rawDesc = (row[mapping.descriptionColumn] ?? '').trim();
    const rawAmt = (row[mapping.amountColumn] ?? '').trim();

    if (!rawDate || !rawAmt) continue;
    const minor = parseAmountToMinor(rawAmt);
    if (minor === null || minor === 0) continue;

    // Accept YYYY-MM-DD or DD/MM/YYYY
    let dateKey = rawDate;
    const dmy = rawDate.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (dmy) {
      dateKey = `${dmy[3]}-${String(Number(dmy[2])).padStart(2, '0')}-${String(Number(dmy[1])).padStart(2, '0')}`;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) continue;

    const kind: 'income' | 'expense' = minor > 0 ? 'income' : 'expense';
    const absMinor = Math.abs(minor);
    const category =
      (mapping.categoryColumn !== undefined ? row[mapping.categoryColumn]?.trim() : '') ||
      mapping.defaultCategory ||
      (kind === 'income' ? 'Income' : 'Imported');

    entries.push({
      monthKey: dateKey.slice(0, 7),
      dateKey,
      kind,
      category,
      description: rawDesc || 'Bank entry',
      amountMinorEur: absMinor,
      originalAmountMinor: absMinor,
      originalCurrency: 'EUR',
      fxRateToEur: 1,
      dedupeHash: computeBudgetDedupeHash(dateKey, minor, rawDesc),
      sourceClientInvoiceId: null,
    });
  }

  return entries;
}

/**
 * Computes Month Close summary (in, out, kept) and the biggest category change from last month.
 */
export function computeMonthClose(
  monthKey: string,
  prevMonthKey: string,
  entries: BudgetEntry[],
  nextMonthDecision = '',
  nowIso: string = new Date().toISOString()
): MonthCloseSummary {
  const current = entries.filter((e) => e.monthKey === monthKey);
  const previous = entries.filter((e) => e.monthKey === prevMonthKey);

  const inMinorEur = current
    .filter((e) => e.kind === 'income')
    .reduce((s, e) => s + e.amountMinorEur, 0);
  const outMinorEur = current
    .filter((e) => e.kind === 'expense')
    .reduce((s, e) => s + e.amountMinorEur, 0);
  const keptMinorEur = inMinorEur - outMinorEur;

  const curByCat = new Map<string, number>();
  for (const e of current) {
    if (e.kind === 'expense') {
      curByCat.set(e.category, (curByCat.get(e.category) ?? 0) + e.amountMinorEur);
    }
  }
  const prevByCat = new Map<string, number>();
  for (const e of previous) {
    if (e.kind === 'expense') {
      prevByCat.set(e.category, (prevByCat.get(e.category) ?? 0) + e.amountMinorEur);
    }
  }

  const allCats = new Set([...curByCat.keys(), ...prevByCat.keys()]);
  let biggestCat = '';
  let biggestDelta = 0;

  for (const cat of allCats) {
    const delta = (curByCat.get(cat) ?? 0) - (prevByCat.get(cat) ?? 0);
    if (Math.abs(delta) > Math.abs(biggestDelta)) {
      biggestDelta = delta;
      biggestCat = cat;
    }
  }

  const biggestChange = biggestCat
    ? `${biggestCat} ${biggestDelta >= 0 ? '+' : ''}${formatMinorUnits(biggestDelta, 'EUR')}`
    : 'No spending delta recorded';

  return {
    inMinorEur,
    outMinorEur,
    keptMinorEur,
    biggestChange,
    nextMonthDecision,
    closedAt: nowIso,
  };
}

/**
 * Pure idempotent sync helper: creates a BudgetEntry for a paid ClientInvoice
 * only if no existing entry references `sourceClientInvoiceId === invoice.id`.
 */
export function buildIdempotentClientPaymentEntry(
  invoice: ClientInvoice,
  meta: { clientName: string; projectTitle: string; paidDateKey: string },
  existingEntries: BudgetEntry[]
): Omit<BudgetEntry, 'id' | 'createdAt'> | null {
  if (!invoice.paid) return null;
  if (existingEntries.some((e) => e.sourceClientInvoiceId === invoice.id)) {
    return null;
  }
  const amountMinorEur = convertToEurMinor(
    invoice.amountMinor,
    invoice.currency,
    invoice.fxRateToEur
  );
  return {
    monthKey: meta.paidDateKey.slice(0, 7),
    dateKey: meta.paidDateKey,
    kind: 'income',
    category: 'Client income',
    description: `${meta.clientName} — ${meta.projectTitle} (${invoice.label})`,
    amountMinorEur,
    originalAmountMinor: invoice.amountMinor,
    originalCurrency: invoice.currency,
    fxRateToEur: invoice.fxRateToEur,
    dedupeHash: `client-invoice:${invoice.id}`,
    sourceClientInvoiceId: invoice.id,
  };
}
