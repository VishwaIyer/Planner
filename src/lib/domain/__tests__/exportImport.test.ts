import { describe, expect, it } from 'vitest';
import { createInitialSecondBrainState } from '@/lib/store/seedDefaults';
import {
  exportStateToJson,
  exportStateToMarkdown,
  importStateFromJson,
} from '../exportImport';

describe('exportImport', () => {
  it('round-trips full SecondBrainState through JSON with Zod validation', () => {
    const initial = createInitialSecondBrainState('2027-01-01T00:00:00Z');
    expect(initial.workoutTemplates).toHaveLength(0);
    expect(initial.budgetEntries).toHaveLength(0);

    const json = exportStateToJson(initial);
    const restored = importStateFromJson(json);
    expect(restored.ok).toBe(true);
    if (restored.ok) {
      expect(restored.state.goals).toHaveLength(6);
      expect(restored.state.agentRecipes.length).toBeGreaterThanOrEqual(12);
    }

    const bad = importStateFromJson('{"version": "broken"}');
    expect(bad.ok).toBe(false);
  });

  it('exports Markdown and respects includeBudget: false', () => {
    const state = createInitialSecondBrainState('2027-01-01T00:00:00Z');
    state.budgetEntries.push({
      id: 'b1',
      monthKey: '2027-01',
      dateKey: '2027-01-02',
      kind: 'expense',
      category: 'Food',
      description: 'Lunch',
      amountMinorEur: 1250,
      originalAmountMinor: 1250,
      originalCurrency: 'EUR',
      fxRateToEur: 1,
      dedupeHash: null,
      sourceClientInvoiceId: null,
      createdAt: '2027-01-02T12:00:00Z',
    });

    const mdRedacted = exportStateToMarkdown(state, { includeBudget: false });
    expect(mdRedacted).toContain('Goals (Priority Order)');
    expect(mdRedacted).not.toContain('EUR 12.50');

    const mdFull = exportStateToMarkdown(state, { includeBudget: true });
    expect(mdFull).toContain('EUR 12.50');
  });
});
