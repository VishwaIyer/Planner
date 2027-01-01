'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { useSecondBrain, makeId } from '@/lib/store/useSecondBrain';
import type {
  BudgetCategory,
  BudgetCategoryGroup,
  BudgetGoal,
  BudgetMonth,
  BudgetSubscription,
} from '@/lib/schemas';
import { getDublinParts } from '@/lib/domain/time';
import { CsvImportModal } from './CsvImportModal';
import {
  computeBiggestChangeFromPrevMonth,
  computeMonthlyStats,
  convertToEurMinor,
  daysBetweenDateKeys,
  formatMinorCurrency,
  formatMonthLabel,
  getSubscriptionYearlyMinor,
  parseFastBudgetInput,
  parseMajorToMinor,
  projectGoalFinishDate,
  shiftMonthKey,
} from './budgetUtils';

type BudgetTab = 'plan' | 'subscriptions' | 'goals' | 'close';

const GROUPS: { key: BudgetCategoryGroup; label: string }[] = [
  { key: 'fixed', label: 'Fixed costs' },
  { key: 'flexible', label: 'Flexible categories' },
  { key: 'savings', label: 'Savings' },
];

export function BudgetWorkspace() {
  const { state, actions } = useSecondBrain();
  const dublinToday = useMemo(() => getDublinParts(), []);
  const currentMonthKeyDefault = dublinToday.dateKey.slice(0, 7);

  const [monthKey, setMonthKey] = useState(currentMonthKeyDefault);
  const [tab, setTab] = useState<BudgetTab>('plan');
  const [csvOpen, setCsvOpen] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const hideAmounts = state.settings.hideBudgetAmounts;
  const fxRate = state.settings.defaultEurInrRate;

  // Fast entry state ("12.50 lunch")
  const [fastInput, setFastInput] = useState('');
  const [fastKind, setFastKind] = useState<'expense' | 'income' | 'savings'>('expense');
  const [fastCurrency, setFastCurrency] = useState<'EUR' | 'INR'>('EUR');
  const [fastCategoryOverride, setFastCategoryOverride] = useState<string | null>(null);
  const [fxInput, setFxInput] = useState(String(fxRate));

  // Monthly plan inline editors
  const [incomeDraft, setIncomeDraft] = useState('');
  const [editingIncome, setEditingIncome] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatGroup, setNewCatGroup] = useState<BudgetCategoryGroup>('flexible');
  const [newCatPlanned, setNewCatPlanned] = useState('');

  // Subscription form
  const [subName, setSubName] = useState('');
  const [subAmount, setSubAmount] = useState('');
  const [subCycle, setSubCycle] = useState<BudgetSubscription['billingCycle']>('monthly');
  const [subRenewal, setSubRenewal] = useState(dublinToday.dateKey);
  const [subLastUsed, setSubLastUsed] = useState('');

  // Goal / repayment form
  const [goalName, setGoalName] = useState('');
  const [goalKind, setGoalKind] = useState<BudgetGoal['kind']>('savings');
  const [goalTarget, setGoalTarget] = useState('');
  const [goalCurrent, setGoalCurrent] = useState('');
  const [goalPace, setGoalPace] = useState('');

  // Month close form
  const [closeDecision, setCloseDecision] = useState('');

  const monthPlan: BudgetMonth | undefined = state.budgetMonths[monthKey];
  const prevMonthKey = useMemo(() => shiftMonthKey(monthKey, -1), [monthKey]);
  const prevMonthPlan: BudgetMonth | undefined = state.budgetMonths[prevMonthKey];

  const monthEntries = useMemo(
    () =>
      state.budgetEntries
        .filter((e) => e.monthKey === monthKey)
        .sort((a, b) => b.dateKey.localeCompare(a.dateKey)),
    [state.budgetEntries, monthKey]
  );

  const prevMonthEntries = useMemo(
    () => state.budgetEntries.filter((e) => e.monthKey === prevMonthKey),
    [state.budgetEntries, prevMonthKey]
  );

  const stats = useMemo(
    () => computeMonthlyStats(monthPlan, monthEntries),
    [monthPlan, monthEntries]
  );

  const parsedFast = useMemo(
    () =>
      parseFastBudgetInput(
        fastInput,
        state.budgetEntries,
        monthPlan?.categories ?? [],
        fastCurrency
      ),
    [fastInput, state.budgetEntries, monthPlan, fastCurrency]
  );

  const effectiveFastCategory =
    fastCategoryOverride ?? parsedFast?.guessedCategory ?? 'General';

  const knownCategories = useMemo(() => {
    const set = new Set<string>();
    for (const c of monthPlan?.categories ?? []) set.add(c.name);
    for (const e of state.budgetEntries) set.add(e.category);
    if (set.size === 0) {
      ['Food', 'Transport', 'Bills', 'General'].forEach((c) => set.add(c));
    }
    return Array.from(set);
  }, [monthPlan, state.budgetEntries]);

  // Subscriptions with 5-day renewal reminder
  const upcomingRenewals = useMemo(() => {
    return state.budgetSubscriptions.filter((sub) => {
      if (!sub.active) return false;
      const days = daysBetweenDateKeys(dublinToday.dateKey, sub.renewalDateKey);
      return days >= 0 && days <= 5;
    });
  }, [state.budgetSubscriptions, dublinToday.dateKey]);

  const totalYearlySubsMinor = useMemo(
    () =>
      state.budgetSubscriptions
        .filter((s) => s.active)
        .reduce((sum, s) => sum + getSubscriptionYearlyMinor(s), 0),
    [state.budgetSubscriptions]
  );

  const biggestChange = useMemo(
    () => computeBiggestChangeFromPrevMonth(monthEntries, prevMonthEntries, hideAmounts),
    [monthEntries, prevMonthEntries, hideAmounts]
  );

  function ensureMonthPlan(): BudgetMonth {
    return (
      monthPlan ?? {
        monthKey,
        incomePlannedMinorEur: 0,
        categories: [],
        closed: false,
        closeSummary: null,
      }
    );
  }

  function handleCopyLastMonth() {
    if (!prevMonthPlan) {
      setFeedback(`No plan found for ${formatMonthLabel(prevMonthKey)} to copy.`);
      return;
    }
    actions.upsertBudgetMonth({
      monthKey,
      incomePlannedMinorEur: prevMonthPlan.incomePlannedMinorEur,
      categories: prevMonthPlan.categories.map((c) => ({ ...c, id: makeId('bcat') })),
      closed: false,
      closeSummary: null,
    });
    setFeedback(`Copied plan from ${formatMonthLabel(prevMonthKey)}.`);
  }

  function handleSaveIncome(e: React.FormEvent) {
    e.preventDefault();
    const minor = Math.max(0, parseMajorToMinor(incomeDraft));
    const current = ensureMonthPlan();
    actions.upsertBudgetMonth({ ...current, incomePlannedMinorEur: minor });
    setEditingIncome(false);
  }

  function handleAddCategory(e: React.FormEvent) {
    e.preventDefault();
    if (!newCatName.trim()) return;
    const plannedMinorEur = Math.max(0, parseMajorToMinor(newCatPlanned));
    const current = ensureMonthPlan();
    const cat: BudgetCategory = {
      id: makeId('bcat'),
      name: newCatName.trim(),
      group: newCatGroup,
      plannedMinorEur,
    };
    actions.upsertBudgetMonth({
      ...current,
      categories: [...current.categories, cat],
    });
    setNewCatName('');
    setNewCatPlanned('');
  }

  function handleDeleteCategory(catId: string) {
    if (!monthPlan) return;
    actions.upsertBudgetMonth({
      ...monthPlan,
      categories: monthPlan.categories.filter((c) => c.id !== catId),
    });
  }

  function handleFastSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!parsedFast) return;

    const activeFx = Number.parseFloat(fxInput);
    const validFx = Number.isFinite(activeFx) && activeFx > 0 ? activeFx : fxRate;
    if (parsedFast.currency === 'INR' && validFx !== fxRate) {
      actions.updateSettings({ defaultEurInrRate: validFx });
    }

    const amountMinorEur = convertToEurMinor(
      parsedFast.amountMinor,
      parsedFast.currency,
      validFx
    );

    const entryDateKey =
      monthKey === currentMonthKeyDefault ? dublinToday.dateKey : `${monthKey}-01`;

    actions.addBudgetEntry({
      monthKey,
      dateKey: entryDateKey,
      kind: fastKind,
      category: effectiveFastCategory,
      description: parsedFast.description,
      amountMinorEur,
      originalAmountMinor: parsedFast.amountMinor,
      originalCurrency: parsedFast.currency,
      fxRateToEur: parsedFast.currency === 'EUR' ? 1 : validFx,
      dedupeHash: null,
      sourceClientInvoiceId: null,
    });

    setFastInput('');
    setFastCategoryOverride(null);
  }

  function handleAddSubscription(e: React.FormEvent) {
    e.preventDefault();
    if (!subName.trim()) return;
    const amountMinorEur = Math.max(0, parseMajorToMinor(subAmount));
    if (amountMinorEur <= 0) return;

    actions.upsertBudgetSubscription({
      id: makeId('bsub'),
      name: subName.trim(),
      amountMinorEur,
      billingCycle: subCycle,
      renewalDateKey: subRenewal || dublinToday.dateKey,
      lastUsedDateKey: subLastUsed || null,
      active: true,
      notes: '',
    });
    setSubName('');
    setSubAmount('');
    setSubLastUsed('');
  }

  function handleAddGoal(e: React.FormEvent) {
    e.preventDefault();
    if (!goalName.trim()) return;
    const targetMinorEur = Math.max(1, parseMajorToMinor(goalTarget));
    const currentMinorEur = Math.max(0, parseMajorToMinor(goalCurrent));
    const monthlyPaceMinorEur = Math.max(0, parseMajorToMinor(goalPace));

    actions.upsertBudgetGoal({
      id: makeId('bgoal'),
      name: goalName.trim(),
      kind: goalKind,
      targetMinorEur,
      currentMinorEur,
      monthlyPaceMinorEur,
      notes: '',
    });
    setGoalName('');
    setGoalTarget('');
    setGoalCurrent('');
    setGoalPace('');
  }

  function handleCloseMonth(e: React.FormEvent) {
    e.preventDefault();
    actions.closeBudgetMonth(monthKey, {
      inMinorEur: stats.actualIncomeMinor,
      outMinorEur: stats.actualExpenseMinor,
      keptMinorEur: stats.keptMinor,
      biggestChange,
      nextMonthDecision: closeDecision.trim(),
      closedAt: new Date().toISOString(),
    });
    setFeedback(`Closed ${formatMonthLabel(monthKey)}.`);
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-8 sm:py-12">
      {/* Top Bar */}
      <header className="flex flex-col gap-6 pb-8 hairline-b sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="font-title-wide text-3xl sm:text-4xl text-text">Budget</h1>
            <div className="inline-flex items-center border border-[var(--hairline)] bg-surface">
              <button
                type="button"
                onClick={() => setMonthKey((m) => shiftMonthKey(m, -1))}
                aria-label="Previous month"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-muted hover:text-text"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="px-3 font-num text-sm text-text">{formatMonthLabel(monthKey)}</span>
              <button
                type="button"
                onClick={() => setMonthKey((m) => shiftMonthKey(m, 1))}
                aria-label="Next month"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-muted hover:text-text"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
          <p className="mt-2 text-sm text-muted">
            EUR base with INR support. Integer minor units only — never stores account or card numbers.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => actions.updateSettings({ hideBudgetAmounts: !hideAmounts })}
            className={`inline-flex min-h-[44px] items-center gap-2 border px-3.5 text-sm transition-colors ${
              hideAmounts
                ? 'border-ember bg-raised text-ember'
                : 'border-[var(--hairline)] bg-surface text-muted hover:text-text'
            }`}
          >
            {hideAmounts ? (
              <Eye className="h-4 w-4" aria-hidden="true" />
            ) : (
              <EyeOff className="h-4 w-4" aria-hidden="true" />
            )}
            {hideAmounts ? 'Show amounts' : 'Hide amounts'}
          </button>

          <button
            type="button"
            onClick={handleCopyLastMonth}
            className="inline-flex min-h-[44px] items-center gap-2 border border-[var(--hairline)] bg-surface px-3.5 text-sm text-muted hover:text-text"
          >
            <Copy className="h-4 w-4" aria-hidden="true" />
            Copy last month&apos;s plan
          </button>

          <button
            type="button"
            onClick={() => setCsvOpen(true)}
            className="inline-flex min-h-[44px] items-center gap-2 border border-[var(--hairline)] bg-surface px-3.5 text-sm text-text hover:border-ember"
          >
            <Upload className="h-4 w-4" aria-hidden="true" />
            Import CSV
          </button>
        </div>
      </header>

      {feedback && (
        <div className="mt-6 flex items-center justify-between border border-ember-dim bg-surface px-4 py-3 text-sm text-text">
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="min-h-[44px] px-2 text-xs text-muted hover:text-text"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* The One Question First */}
      <section className="py-10 hairline-b" aria-label="Safe to spend this month">
        <p className="text-sm text-muted">How much can I still spend this month?</p>
        {stats.hasAnyData ? (
          <div className="mt-3 flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
            <p
              className={`font-title-wide font-num text-5xl sm:text-6xl ${
                stats.safeToSpendMinor < 0 ? 'text-ember' : 'text-text'
              }`}
            >
              {formatMinorCurrency(stats.safeToSpendMinor, 'EUR', hideAmounts)}
            </p>
            <div className="flex flex-wrap gap-x-8 gap-y-2 text-sm">
              <div>
                <span className="block text-xs text-muted">In (actual / planned)</span>
                <span className="font-num text-text">
                  {formatMinorCurrency(stats.actualIncomeMinor, 'EUR', hideAmounts)}
                  <span className="text-muted">
                    {' '}
                    / {formatMinorCurrency(stats.plannedIncomeMinor, 'EUR', hideAmounts)}
                  </span>
                </span>
              </div>
              <div>
                <span className="block text-xs text-muted">Spent</span>
                <span className="font-num text-text">
                  {formatMinorCurrency(stats.actualExpenseMinor, 'EUR', hideAmounts)}
                </span>
              </div>
              <div>
                <span className="block text-xs text-muted">Saved</span>
                <span className="font-num text-text">
                  {formatMinorCurrency(stats.actualSavingsMinor, 'EUR', hideAmounts)}
                </span>
              </div>
            </div>
          </div>
        ) : (
          <div className="mt-4">
            <p className="font-title-display text-2xl text-muted">
              No figures entered for {formatMonthLabel(monthKey)} yet.
            </p>
            <p className="mt-2 max-w-lg text-sm text-muted">
              Budget always starts empty. Set your expected monthly income below, log your first entry (e.g. &ldquo;12.50 lunch&rdquo;), or import a bank CSV.
            </p>
          </div>
        )}

        {/* 5-day renewal alert strip */}
        {upcomingRenewals.length > 0 && (
          <div className="mt-6 border-l-2 border-ember bg-surface px-4 py-3 text-sm">
            <span className="inline-flex items-center gap-2 font-medium text-ember">
              <AlertCircle className="h-4 w-4" aria-hidden="true" />
              Renewing within 5 days:
            </span>{' '}
            <span className="text-text">
              {upcomingRenewals
                .map(
                  (s) =>
                    `${s.name} (${formatMinorCurrency(s.amountMinorEur, 'EUR', hideAmounts)} on ${s.renewalDateKey})`
                )
                .join(' · ')}
            </span>
          </div>
        )}
      </section>

      {/* Fast Entry Bar ("12.50 lunch") */}
      <section className="py-6 hairline-b" aria-label="Fast entry">
        <form onSubmit={handleFastSubmit} className="flex flex-col gap-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <input
              type="text"
              value={fastInput}
              onChange={(e) => {
                setFastInput(e.target.value);
                setFastCategoryOverride(null);
              }}
              aria-label="Fast entry"
              placeholder='Fast entry: "12.50 lunch" or "850 inr chai"'
              className="min-h-[44px] flex-1 border border-[var(--hairline)] bg-surface px-4 text-sm text-text placeholder:text-muted/90"
            />
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Entry kind"
                value={fastKind}
                onChange={(e) => setFastKind(e.target.value as 'expense' | 'income' | 'savings')}
                className="min-h-[44px] border border-[var(--hairline)] bg-surface px-3 text-sm text-text"
              >
                <option value="expense">Expense</option>
                <option value="income">Income</option>
                <option value="savings">Savings</option>
              </select>
              <select
                aria-label="Currency"
                value={fastCurrency}
                onChange={(e) => setFastCurrency(e.target.value as 'EUR' | 'INR')}
                className="min-h-[44px] border border-[var(--hairline)] bg-surface px-3 text-sm text-text"
              >
                <option value="EUR">EUR</option>
                <option value="INR">INR</option>
              </select>
              {(fastCurrency === 'INR' || parsedFast?.currency === 'INR') && (
                <label className="inline-flex min-h-[44px] items-center gap-1.5 border border-[var(--hairline)] bg-surface px-3 text-xs text-muted">
                  <span>1 EUR =</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={fxInput}
                    onChange={(e) => setFxInput(e.target.value)}
                    aria-label="INR per 1 EUR exchange rate"
                    className="w-14 bg-transparent font-num text-sm text-text focus:outline-none"
                  />
                  <span>INR</span>
                </label>
              )}
              <button
                type="submit"
                disabled={!parsedFast}
                className="min-h-[44px] bg-ember px-5 text-sm font-medium text-ink disabled:opacity-35 hover:opacity-90"
              >
                Log
              </button>
            </div>
          </div>

          {parsedFast && (
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
              <span>
                Parsed:{' '}
                <strong className="font-num text-text">
                  {formatMinorCurrency(parsedFast.amountMinor, parsedFast.currency, hideAmounts)}
                </strong>{' '}
                for <strong className="text-text">{parsedFast.description}</strong> · Category:
              </span>
              {knownCategories.slice(0, 8).map((cat) => {
                const active = effectiveFastCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setFastCategoryOverride(cat)}
                    className={`min-h-[32px] border px-2.5 text-xs transition-colors ${
                      active
                        ? 'border-ember bg-raised text-ember'
                        : 'border-[var(--hairline)] bg-ink text-muted hover:text-text'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          )}
        </form>
      </section>

      {/* Section Tabs */}
      <nav className="mt-6 flex flex-wrap gap-2 hairline-b pb-4" aria-label="Budget sections">
        {(
          [
            ['plan', 'Monthly plan & ledger'],
            ['subscriptions', `Subscriptions (${state.budgetSubscriptions.length})`],
            ['goals', `Goals & repayments (${state.budgetGoals.length})`],
            ['close', monthPlan?.closed ? 'Month close (closed)' : 'Month close'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`min-h-[44px] border px-4 text-sm transition-colors ${
              tab === key
                ? 'border-ember bg-raised text-text'
                : 'border-[var(--hairline)] bg-surface text-muted hover:text-text'
            }`}
          >
            {label}
          </button>
        ))}
      </nav>

      {/* TAB 1: Monthly Plan & Entries */}
      {tab === 'plan' && (
        <div className="mt-8 grid grid-cols-1 gap-12 lg:grid-cols-12">
          {/* Left: Monthly Plan */}
          <section className="lg:col-span-6" aria-label="Monthly plan">
            <div className="flex items-baseline justify-between pb-4 hairline-b">
              <h2 className="font-title-display text-xl text-text">Monthly plan</h2>
              {!editingIncome ? (
                <button
                  type="button"
                  onClick={() => {
                    setIncomeDraft(
                      monthPlan?.incomePlannedMinorEur
                        ? `${Math.floor(monthPlan.incomePlannedMinorEur / 100)}.${String(
                            monthPlan.incomePlannedMinorEur % 100
                          ).padStart(2, '0')}`
                        : ''
                    );
                    setEditingIncome(true);
                  }}
                  className="min-h-[44px] text-xs text-muted hover:text-ember"
                >
                  Planned income:{' '}
                  <span className="font-num text-text">
                    {formatMinorCurrency(stats.plannedIncomeMinor, 'EUR', hideAmounts)}
                  </span>{' '}
                  (edit)
                </button>
              ) : (
                <form onSubmit={handleSaveIncome} className="flex items-center gap-2">
                  <input
                    type="text"
                    inputMode="decimal"
                    value={incomeDraft}
                    onChange={(e) => setIncomeDraft(e.target.value)}
                    placeholder="EUR"
                    aria-label="Planned monthly income in EUR"
                    className="min-h-[44px] w-28 border border-[var(--hairline)] bg-ink px-2.5 font-num text-sm text-text"
                  />
                  <button
                    type="submit"
                    className="min-h-[44px] bg-ember px-3 text-xs font-medium text-ink"
                  >
                    Save
                  </button>
                </form>
              )}
            </div>

            {GROUPS.map((group) => {
              const cats = (monthPlan?.categories ?? []).filter((c) => c.group === group.key);
              return (
                <div key={group.key} className="mt-6">
                  <h3 className="text-xs text-muted">{group.label}</h3>
                  {cats.length === 0 ? (
                    <p className="mt-2 py-2 text-xs text-muted/90">No {group.label.toLowerCase()} planned yet.</p>
                  ) : (
                    <div className="mt-2 divide-y divide-[var(--hairline)] hairline-t">
                      {cats.map((cat) => {
                        const spent = stats.spentByCategory.get(cat.name.toLowerCase()) ?? 0;
                        const left = cat.plannedMinorEur - spent;
                        const over = left < 0;
                        return (
                          <div
                            key={cat.id}
                            className="grid grid-cols-12 items-center gap-2 py-3 text-sm"
                          >
                            <span className="col-span-4 text-text">{cat.name}</span>
                            <span className="col-span-2 text-right font-num text-xs text-muted">
                              {formatMinorCurrency(cat.plannedMinorEur, 'EUR', hideAmounts)}
                            </span>
                            <span className="col-span-2 text-right font-num text-xs text-muted">
                              {formatMinorCurrency(spent, 'EUR', hideAmounts)}
                            </span>
                            <span
                              className={`col-span-3 text-right font-num text-xs ${
                                over ? 'font-medium text-ember' : 'text-text'
                              }`}
                            >
                              {formatMinorCurrency(left, 'EUR', hideAmounts)} left
                            </span>
                            <div className="col-span-1 flex justify-end">
                              <button
                                type="button"
                                onClick={() => handleDeleteCategory(cat.id)}
                                aria-label={`Remove ${cat.name}`}
                                className="inline-flex h-8 w-8 items-center justify-center text-muted hover:text-ember"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}

            {/* Add category */}
            <form onSubmit={handleAddCategory} className="mt-8 pt-5 hairline-t">
              <p className="text-xs text-muted">Add category to {formatMonthLabel(monthKey)}</p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  placeholder="Category (e.g. Groceries)"
                  className="min-h-[44px] flex-1 min-w-[140px] border border-[var(--hairline)] bg-surface px-3 text-sm text-text"
                />
                <select
                  aria-label="Category group"
                  value={newCatGroup}
                  onChange={(e) => setNewCatGroup(e.target.value as BudgetCategoryGroup)}
                  className="min-h-[44px] border border-[var(--hairline)] bg-surface px-2.5 text-sm text-text"
                >
                  <option value="fixed">Fixed</option>
                  <option value="flexible">Flexible</option>
                  <option value="savings">Savings</option>
                </select>
                <input
                  type="text"
                  inputMode="decimal"
                  value={newCatPlanned}
                  onChange={(e) => setNewCatPlanned(e.target.value)}
                  placeholder="Planned EUR"
                  className="min-h-[44px] w-28 border border-[var(--hairline)] bg-surface px-3 font-num text-sm text-text"
                />
                <button
                  type="submit"
                  className="inline-flex min-h-[44px] items-center gap-1.5 border border-[var(--hairline)] bg-raised px-3.5 text-sm text-text hover:border-ember"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Add
                </button>
              </div>
            </form>
          </section>

          {/* Right: Entries Ledger */}
          <section className="lg:col-span-6" aria-label="Monthly entries">
            <div className="flex items-baseline justify-between pb-4 hairline-b">
              <h2 className="font-title-display text-xl text-text">Entries</h2>
              <span className="font-num text-xs text-muted">{monthEntries.length} logged</span>
            </div>

            {monthEntries.length === 0 ? (
              <p className="py-10 text-sm text-muted">
                No entries recorded for {formatMonthLabel(monthKey)} yet. Use the fast entry bar above or import a CSV statement.
              </p>
            ) : (
              <ul className="divide-y divide-[var(--hairline)]">
                {monthEntries.map((entry) => (
                  <li key={entry.id} className="flex items-center justify-between gap-3 py-3.5">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm text-text">{entry.description || entry.category}</p>
                      <p className="mt-0.5 text-xs text-muted">
                        <span className="font-num">{entry.dateKey}</span> · {entry.category}
                        {entry.sourceClientInvoiceId && ' · From Clients'}
                        {entry.originalCurrency === 'INR' && (
                          <span className="font-num">
                            {' '}
                            · Orig {formatMinorCurrency(entry.originalAmountMinor, 'INR', hideAmounts)} @ {entry.fxRateToEur}
                          </span>
                        )}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span
                        className={`font-num text-sm ${
                          entry.kind === 'income' ? 'text-text' : 'text-muted'
                        }`}
                      >
                        {entry.kind === 'income' ? '+' : '-'}
                        {formatMinorCurrency(entry.amountMinorEur, 'EUR', hideAmounts)}
                      </span>
                      <button
                        type="button"
                        onClick={() => actions.deleteBudgetEntry(entry.id)}
                        aria-label={`Delete entry ${entry.description}`}
                        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-muted hover:text-ember"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: Subscriptions */}
      {tab === 'subscriptions' && (
        <section className="mt-8" aria-label="Subscriptions">
          <div className="flex flex-wrap items-baseline justify-between gap-4 pb-4 hairline-b">
            <div>
              <h2 className="font-title-display text-xl text-text">Recurring subscriptions</h2>
              <p className="mt-1 text-xs text-muted">
                Automatic reminder 5 days before renewal. Keep track of last used date to cut dead weight.
              </p>
            </div>
            <p className="font-num text-sm text-text">
              Yearly total: {formatMinorCurrency(totalYearlySubsMinor, 'EUR', hideAmounts)}
            </p>
          </div>

          {state.budgetSubscriptions.length === 0 ? (
            <p className="py-10 text-sm text-muted">
              No subscriptions tracked yet. Add recurring software, gym, or phone bills below.
            </p>
          ) : (
            <div className="divide-y divide-[var(--hairline)]">
              {state.budgetSubscriptions.map((sub) => {
                const daysUntil = daysBetweenDateKeys(dublinToday.dateKey, sub.renewalDateKey);
                const renewingSoon = sub.active && daysUntil >= 0 && daysUntil <= 5;
                const yearlyMinor = getSubscriptionYearlyMinor(sub);
                return (
                  <div
                    key={sub.id}
                    className={`flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between ${
                      renewingSoon ? 'border-l-2 border-ember pl-4' : ''
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-medium text-text">{sub.name}</h3>
                        {renewingSoon && (
                          <span className="text-xs text-ember">
                            Renews in {daysUntil === 0 ? 'today' : `${daysUntil}d`}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 font-num text-xs text-muted">
                        Renews {sub.renewalDateKey} · {sub.billingCycle} · Last used:{' '}
                        {sub.lastUsedDateKey ?? 'Not logged'}
                      </p>
                    </div>
                    <div className="flex items-center gap-4">
                      <div className="text-right font-num">
                        <p className="text-sm text-text">
                          {formatMinorCurrency(sub.amountMinorEur, 'EUR', hideAmounts)}
                        </p>
                        <p className="text-xs text-muted">
                          {formatMinorCurrency(yearlyMinor, 'EUR', hideAmounts)} / yr
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          actions.upsertBudgetSubscription({
                            ...sub,
                            lastUsedDateKey: dublinToday.dateKey,
                          })
                        }
                        className="min-h-[44px] border border-[var(--hairline)] px-3 text-xs text-muted hover:text-text"
                      >
                        Used today
                      </button>
                      <button
                        type="button"
                        onClick={() => actions.deleteBudgetSubscription(sub.id)}
                        aria-label={`Delete ${sub.name}`}
                        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-muted hover:text-ember"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <form onSubmit={handleAddSubscription} className="mt-8 grid grid-cols-1 gap-3 pt-6 hairline-t sm:grid-cols-6">
            <input
              type="text"
              value={subName}
              onChange={(e) => setSubName(e.target.value)}
              placeholder="Subscription name"
              className="min-h-[44px] border border-[var(--hairline)] bg-surface px-3 text-sm text-text sm:col-span-2"
            />
            <input
              type="text"
              inputMode="decimal"
              value={subAmount}
              onChange={(e) => setSubAmount(e.target.value)}
              placeholder="Cost EUR"
              className="min-h-[44px] border border-[var(--hairline)] bg-surface px-3 font-num text-sm text-text"
            />
            <select
              aria-label="Billing cycle"
              value={subCycle}
              onChange={(e) => setSubCycle(e.target.value as BudgetSubscription['billingCycle'])}
              className="min-h-[44px] border border-[var(--hairline)] bg-surface px-2.5 text-sm text-text"
            >
              <option value="monthly">Monthly</option>
              <option value="quarterly">Quarterly</option>
              <option value="yearly">Yearly</option>
            </select>
            <input
              type="date"
              aria-label="Renewal date"
              value={subRenewal}
              onChange={(e) => setSubRenewal(e.target.value)}
              className="min-h-[44px] border border-[var(--hairline)] bg-surface px-2.5 font-num text-sm text-text"
            />
            <button
              type="submit"
              className="min-h-[44px] bg-ember px-4 text-sm font-medium text-ink hover:opacity-90"
            >
              Add sub
            </button>
          </form>
        </section>
      )}

      {/* TAB 3: Goals & Repayments */}
      {tab === 'goals' && (
        <section className="mt-8" aria-label="Goals and repayments">
          <div className="pb-4 hairline-b">
            <h2 className="font-title-display text-xl text-text">Goals & repayments</h2>
            <p className="mt-1 text-xs text-muted">
              Track savings targets or education loan repayments with projected finish dates at your current monthly pace.
            </p>
          </div>

          {state.budgetGoals.length === 0 ? (
            <p className="py-10 text-sm text-muted">
              No savings goals or repayments added yet. Add one below to see its projected finish date.
            </p>
          ) : (
            <div className="divide-y divide-[var(--hairline)]">
              {state.budgetGoals.map((goal) => {
                const pct = Math.min(
                  100,
                  Math.round((goal.currentMinorEur / Math.max(1, goal.targetMinorEur)) * 100)
                );
                const finish = projectGoalFinishDate(goal, dublinToday.dateKey);
                return (
                  <div key={goal.id} className="py-5">
                    <div className="flex flex-wrap items-baseline justify-between gap-3">
                      <div>
                        <span className="text-xs capitalize text-muted">{goal.kind}</span>
                        <h3 className="text-base font-medium text-text">{goal.name}</h3>
                      </div>
                      <div className="flex items-center gap-4">
                        <div className="text-right font-num">
                          <p className="text-sm text-text">
                            {formatMinorCurrency(goal.currentMinorEur, 'EUR', hideAmounts)}{' '}
                            <span className="text-muted">
                              / {formatMinorCurrency(goal.targetMinorEur, 'EUR', hideAmounts)}
                            </span>
                          </p>
                          <p className="text-xs text-muted">
                            Pace {formatMinorCurrency(goal.monthlyPaceMinorEur, 'EUR', hideAmounts)}/mo ·{' '}
                            {finish ? `Projected: ${finish}` : 'Set monthly pace'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => actions.deleteBudgetGoal(goal.id)}
                          aria-label={`Delete goal ${goal.name}`}
                          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-muted hover:text-ember"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                    <div className="mt-3 h-1 w-full bg-surface">
                      <div className="h-full bg-ember" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <form onSubmit={handleAddGoal} className="mt-8 grid grid-cols-1 gap-3 pt-6 hairline-t sm:grid-cols-6">
            <input
              type="text"
              value={goalName}
              onChange={(e) => setGoalName(e.target.value)}
              placeholder="Goal or loan name"
              className="min-h-[44px] border border-[var(--hairline)] bg-surface px-3 text-sm text-text sm:col-span-2"
            />
            <select
              aria-label="Goal kind"
              value={goalKind}
              onChange={(e) => setGoalKind(e.target.value as BudgetGoal['kind'])}
              className="min-h-[44px] border border-[var(--hairline)] bg-surface px-2.5 text-sm text-text"
            >
              <option value="savings">Savings</option>
              <option value="repayment">Repayment</option>
            </select>
            <input
              type="text"
              inputMode="decimal"
              value={goalTarget}
              onChange={(e) => setGoalTarget(e.target.value)}
              placeholder="Target EUR"
              className="min-h-[44px] border border-[var(--hairline)] bg-surface px-3 font-num text-sm text-text"
            />
            <input
              type="text"
              inputMode="decimal"
              value={goalCurrent}
              onChange={(e) => setGoalCurrent(e.target.value)}
              placeholder="Saved/paid EUR"
              className="min-h-[44px] border border-[var(--hairline)] bg-surface px-3 font-num text-sm text-text"
            />
            <div className="flex gap-2">
              <input
                type="text"
                inputMode="decimal"
                value={goalPace}
                onChange={(e) => setGoalPace(e.target.value)}
                placeholder="EUR/mo"
                className="min-h-[44px] w-full border border-[var(--hairline)] bg-surface px-3 font-num text-sm text-text"
              />
              <button
                type="submit"
                className="min-h-[44px] bg-ember px-4 text-sm font-medium text-ink hover:opacity-90"
              >
                Add
              </button>
            </div>
          </form>
        </section>
      )}

      {/* TAB 4: Month Close */}
      {tab === 'close' && (
        <section className="mt-8 max-w-2xl" aria-label="Month close">
          <h2 className="font-title-display text-xl text-text">
            Month close — {formatMonthLabel(monthKey)}
          </h2>
          <p className="mt-1 text-sm text-muted">
            Three numbers, the biggest change from last month, and one decision for next month.
          </p>

          <div className="mt-8 grid grid-cols-3 gap-6 py-6 hairline-t hairline-b">
            <div>
              <span className="block text-xs text-muted">In</span>
              <span className="mt-1 block font-title-display font-num text-2xl text-text">
                {formatMinorCurrency(stats.actualIncomeMinor, 'EUR', hideAmounts)}
              </span>
            </div>
            <div>
              <span className="block text-xs text-muted">Out</span>
              <span className="mt-1 block font-title-display font-num text-2xl text-text">
                {formatMinorCurrency(stats.actualExpenseMinor, 'EUR', hideAmounts)}
              </span>
            </div>
            <div>
              <span className="block text-xs text-muted">Kept</span>
              <span
                className={`mt-1 block font-title-display font-num text-2xl ${
                  stats.keptMinor < 0 ? 'text-ember' : 'text-text'
                }`}
              >
                {formatMinorCurrency(stats.keptMinor, 'EUR', hideAmounts)}
              </span>
            </div>
          </div>

          <div className="mt-6">
            <p className="text-xs text-muted">Biggest change from {formatMonthLabel(prevMonthKey)}</p>
            <p className="mt-1 text-base text-text">{biggestChange}</p>
          </div>

          <form onSubmit={handleCloseMonth} className="mt-6 flex flex-col gap-4">
            <div>
              <label htmlFor="close-decision" className="block text-xs text-muted">
                One decision for next month
              </label>
              <textarea
                id="close-decision"
                rows={3}
                value={closeDecision || monthPlan?.closeSummary?.nextMonthDecision || ''}
                onChange={(e) => setCloseDecision(e.target.value)}
                placeholder="Example: Cook weekday dinners and pause unused cloud GPU instances."
                className="mt-1.5 w-full border border-[var(--hairline)] bg-surface p-3 text-sm text-text placeholder:text-muted/90"
              />
            </div>
            <div className="flex items-center gap-3">
              <button
                type="submit"
                className="inline-flex min-h-[44px] items-center gap-2 bg-ember px-5 text-sm font-medium text-ink hover:opacity-90"
              >
                <Check className="h-4 w-4" aria-hidden="true" />
                {monthPlan?.closed ? 'Update month close' : 'Close this month'}
              </button>
              {monthPlan?.closed && monthPlan.closeSummary && (
                <span className="text-xs text-muted">
                  Closed {monthPlan.closeSummary.closedAt.slice(0, 10)}
                </span>
              )}
            </div>
          </form>
        </section>
      )}

      {/* CSV Import Modal */}
      <CsvImportModal
        open={csvOpen}
        onOpenChange={setCsvOpen}
        existingEntries={state.budgetEntries}
        categories={monthPlan?.categories ?? []}
        defaultEurInrRate={fxRate}
        todayDateKey={dublinToday.dateKey}
        hideAmounts={hideAmounts}
        onImport={(entries) => actions.importBudgetEntries(entries)}
      />
    </div>
  );
}
