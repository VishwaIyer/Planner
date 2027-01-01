import { describe, expect, it } from 'vitest';
import type { BudgetEntry, BudgetGoal, BudgetMonth, BudgetSubscription, ClientInvoice } from '@/lib/schemas';
import {
  buildIdempotentClientPaymentEntry,
  computeMonthClose,
  computeSafeToSpend,
  convertToEurMinor,
  copyBudgetMonthPlan,
  formatMinorUnits,
  getSubscriptionYearlyMinorEur,
  getUpcomingSubscriptionRenewals,
  mapCsvToBudgetEntries,
  parseAmountToMinor,
  parseCsvRows,
  projectGoalFinish,
} from '../budget';

describe('budget engine (strict integer minor units)', () => {
  it('parses and formats minor units cleanly without float drift', () => {
    expect(parseAmountToMinor('12.50')).toBe(1250);
    expect(parseAmountToMinor('-49.99')).toBe(-4999);
    expect(parseAmountToMinor('€1,200.05')).toBe(120005);
    expect(formatMinorUnits(1250, 'EUR')).toBe('€12.50');
    expect(formatMinorUnits(1250, 'EUR', true)).toBe('€••••');
  });

  it('converts INR minor units to EUR integer cents', () => {
    // 9000 INR = 900000 paise at 90 INR/EUR => 100 EUR = 10000 cents
    expect(convertToEurMinor(900000, 'INR', 90)).toBe(10000);
    expect(convertToEurMinor(5000, 'EUR', 90)).toBe(5000);
  });

  it('computes safe-to-spend accurately and copies month plans', () => {
    const month: BudgetMonth = {
      monthKey: '2027-01',
      incomePlannedMinorEur: 300000, // €3000
      categories: [
        { id: 'c1', name: 'Rent', group: 'fixed', plannedMinorEur: 120000 },
        { id: 'c2', name: 'Emergency Fund', group: 'savings', plannedMinorEur: 50000 },
        { id: 'c3', name: 'Food', group: 'flexible', plannedMinorEur: 40000 },
      ],
      closed: false,
      closeSummary: null,
    };

    const entries: BudgetEntry[] = [
      {
        id: 'e1',
        monthKey: '2027-01',
        dateKey: '2027-01-03',
        kind: 'expense',
        category: 'Food',
        description: 'Tesco',
        amountMinorEur: 15000,
        originalAmountMinor: 15000,
        originalCurrency: 'EUR',
        fxRateToEur: 1,
        dedupeHash: null,
        sourceClientInvoiceId: null,
        createdAt: '2027-01-03T12:00:00Z',
      },
    ];

    const report = computeSafeToSpend(month, entries, '2027-01');
    // 3000 - 1200 (fixed) - 500 (savings) - 150 (flex spent) = 1150 EUR = 115000 cents
    expect(report.safeToSpendMinorEur).toBe(115000);

    const feb = copyBudgetMonthPlan(month, '2027-02');
    expect(feb.monthKey).toBe('2027-02');
    expect(feb.categories).toHaveLength(3);
    expect(feb.closed).toBe(false);
  });

  it('flags subscriptions renewing within 5 days and calculates yearly cost', () => {
    const subs: BudgetSubscription[] = [
      {
        id: 's1',
        name: 'Claude Pro',
        amountMinorEur: 2000,
        billingCycle: 'monthly',
        renewalDateKey: '2027-01-14',
        lastUsedDateKey: '2027-01-10',
        active: true,
        notes: '',
      },
      {
        id: 's2',
        name: 'Domain',
        amountMinorEur: 1400,
        billingCycle: 'yearly',
        renewalDateKey: '2027-02-20',
        lastUsedDateKey: null,
        active: true,
        notes: '',
      },
    ];

    expect(getSubscriptionYearlyMinorEur(subs[0]!)).toBe(24000);
    const upcoming = getUpcomingSubscriptionRenewals(subs, '2027-01-10', 5);
    expect(upcoming).toHaveLength(1);
    expect(upcoming[0]?.daysUntilRenewal).toBe(4);
    expect(upcoming[0]?.yearlyMinorEur).toBe(24000);
  });

  it('projects savings/repayment goal finish date at current pace', () => {
    const goal: BudgetGoal = {
      id: 'g1',
      name: 'Runway Buffer',
      kind: 'savings',
      targetMinorEur: 500000,
      currentMinorEur: 200000,
      monthlyPaceMinorEur: 100000,
      notes: '',
    };
    const proj = projectGoalFinish(goal, '2027-01');
    expect(proj.remainingMinorEur).toBe(300000);
    expect(proj.monthsNeeded).toBe(3);
    expect(proj.projectedMonthKey).toBe('2027-04');
  });

  it('parses CSV rows with column mapping and deterministic dedupe hashes', () => {
    const csv = `Date,Description,Amount\n15/01/2027,"Coffee Shop",-4.50\n2027-01-16,Consulting Payment,1200.00`;
    const rows = parseCsvRows(csv);
    const entries = mapCsvToBudgetEntries(rows, {
      dateColumn: 0,
      descriptionColumn: 1,
      amountColumn: 2,
    });
    expect(entries).toHaveLength(2);
    expect(entries[0]?.kind).toBe('expense');
    expect(entries[0]?.amountMinorEur).toBe(450);
    expect(entries[0]?.dateKey).toBe('2027-01-15');
    expect(entries[1]?.kind).toBe('income');
    expect(entries[1]?.amountMinorEur).toBe(120000);
    expect(entries[0]?.dedupeHash).toMatch(/^csv-/);
  });

  it('computes month close delta and syncs paid client invoice idempotently', () => {
    const entries: BudgetEntry[] = [
      {
        id: 'e1',
        monthKey: '2027-01',
        dateKey: '2027-01-10',
        kind: 'expense',
        category: 'Food',
        description: 'Groceries',
        amountMinorEur: 20000,
        originalAmountMinor: 20000,
        originalCurrency: 'EUR',
        fxRateToEur: 1,
        dedupeHash: null,
        sourceClientInvoiceId: null,
        createdAt: '2027-01-10T10:00:00Z',
      },
      {
        id: 'e2',
        monthKey: '2027-02',
        dateKey: '2027-02-05',
        kind: 'income',
        category: 'Client income',
        description: 'AI pilot',
        amountMinorEur: 150000,
        originalAmountMinor: 150000,
        originalCurrency: 'EUR',
        fxRateToEur: 1,
        dedupeHash: null,
        sourceClientInvoiceId: 'inv-1',
        createdAt: '2027-02-05T10:00:00Z',
      },
      {
        id: 'e3',
        monthKey: '2027-02',
        dateKey: '2027-02-12',
        kind: 'expense',
        category: 'Food',
        description: 'Groceries',
        amountMinorEur: 32000,
        originalAmountMinor: 32000,
        originalCurrency: 'EUR',
        fxRateToEur: 1,
        dedupeHash: null,
        sourceClientInvoiceId: null,
        createdAt: '2027-02-12T10:00:00Z',
      },
    ];

    const close = computeMonthClose('2027-02', '2027-01', entries, 'Cap dining at €250');
    expect(close.inMinorEur).toBe(150000);
    expect(close.outMinorEur).toBe(32000);
    expect(close.keptMinorEur).toBe(118000);
    expect(close.biggestChange).toContain('Food +€120.00');

    const paidInvoice: ClientInvoice = {
      id: 'inv-1',
      label: 'Pilot',
      amountMinor: 150000,
      currency: 'EUR',
      fxRateToEur: 1,
      paid: true,
      paidDateKey: '2027-02-05',
      syncedBudgetEntryId: 'e2',
    };
    // Already synced -> returns null (never double-counted)
    expect(
      buildIdempotentClientPaymentEntry(
        paidInvoice,
        { clientName: 'Acme Cork', projectTitle: 'RAG Bot', paidDateKey: '2027-02-05' },
        entries
      )
    ).toBeNull();
  });
});
