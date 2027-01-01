import { describe, expect, it } from 'vitest';
import { DEFAULT_GOALS } from '@/lib/store/seedDefaults';
import { parseQuickAdd, parseQuickBudgetEntry, parseQuickTask } from '../quickAdd';
import type { BudgetEntry } from '@/lib/schemas';

describe('quickAdd parser', () => {
  it('parses one-line task with duration, goal hashtag, and weekday', () => {
    // 2027-01-04 is Monday in Europe/Dublin
    const mon = new Date('2027-01-04T10:00:00Z');
    const result = parseQuickTask('Edit reel for client 45m #video fri', DEFAULT_GOALS, mon);

    expect(result.kind).toBe('task');
    expect(result.title).toBe('Edit reel for client');
    expect(result.estimateMinutes).toBe(45);
    expect(result.goalId).toBe('goal-video');
    expect(result.tags).toEqual(['video']);
    expect(result.dueDateKey).toBe('2027-01-08'); // Friday
    expect(result.energy).toBe('deep');
  });

  it('supports hour durations and light energy flag', () => {
    const mon = new Date('2027-01-04T10:00:00Z');
    const result = parseQuickTask('Clean inbox 1.5h @light tomorrow', DEFAULT_GOALS, mon);
    expect(result.estimateMinutes).toBe(90);
    expect(result.energy).toBe('light');
    expect(result.dueDateKey).toBe('2027-01-05');
  });

  it('parses fast budget entry "12.50 lunch" into integer minor units and guesses category', () => {
    const pastEntries: BudgetEntry[] = [
      {
        id: 'b1',
        monthKey: '2027-01',
        dateKey: '2027-01-02',
        kind: 'expense',
        category: 'Campus Dining',
        description: 'UCC lunch bowl',
        amountMinorEur: 950,
        originalAmountMinor: 950,
        originalCurrency: 'EUR',
        fxRateToEur: 1,
        dedupeHash: null,
        sourceClientInvoiceId: null,
        createdAt: '2027-01-02T12:00:00Z',
      },
    ];

    const res = parseQuickAdd('12.50 lunch', { pastBudgetEntries: pastEntries });
    expect(res.kind).toBe('budget');
    if (res.kind === 'budget') {
      expect(res.amountMinor).toBe(1250);
      expect(res.currency).toBe('EUR');
      expect(res.description).toBe('lunch');
      expect(res.suggestedCategory).toBe('Campus Dining');
    }
  });

  it('parses INR currency fast budget entry', () => {
    const res = parseQuickBudgetEntry('₹450 coffee with friend');
    expect(res).not.toBeNull();
    expect(res?.currency).toBe('INR');
    expect(res?.amountMinor).toBe(45000);
    expect(res?.suggestedCategory).toBe('Food & Groceries');
  });
});
