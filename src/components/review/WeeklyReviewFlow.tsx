'use client';

import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { useMemo, useState } from 'react';
import { getPlannedDays, getUnfinishedEarlier } from '@/lib/domain/dayPlan';
import { isOpen } from '@/lib/domain/tasks';
import { computeEstimateInsights } from '@/lib/domain/estimates';
import { computeLifeScore, getMondayWeekStartKey } from '@/lib/domain/lifeScore';
import { formatMinutesCompact, getDublinParts } from '@/lib/domain/time';
import { useSecondBrain } from '@/lib/store/useSecondBrain';

function formatMinorEur(minor: number, hidden: boolean): string {
  if (hidden) return '••••';
  const sign = minor < 0 ? '-' : '';
  return `${sign}€${(Math.abs(minor) / 100).toFixed(2)}`;
}

export function WeeklyReviewFlow() {
  const { state, actions } = useSecondBrain();
  const now = useMemo(() => new Date(), []);
  const dublin = useMemo(() => getDublinParts(now), [now]);
  const weekStartKey = useMemo(() => getMondayWeekStartKey(now), [now]);
  const isFirstWeekOfMonth = dublin.day <= 7;

  const [includeMonthClose, setIncludeMonthClose] = useState(isFirstWeekOfMonth);
  const [step, setStep] = useState(0);
  const [wins, setWins] = useState('');
  const [slipped, setSlipped] = useState('');
  const [priorities, setPriorities] = useState<[string, string, string]>(['', '', '']);
  const [addPrioritiesToTasks, setAddPrioritiesToTasks] = useState(true);
  const [monthBiggestChange, setMonthBiggestChange] = useState('');
  const [monthDecision, setMonthDecision] = useState('');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const lifeScore = useMemo(
    () =>
      computeLifeScore({
        goals: state.goals,
        tasks: state.tasks,
        timeLogs: state.timeLogs,
        now,
      }),
    [state.goals, state.tasks, state.timeLogs, now],
  );

  const estimateInsights = useMemo(
    () =>
      computeEstimateInsights(state.tasks, state.goals).filter(
        (i) => i.suggestion !== null,
      ),
    [state.tasks, state.goals],
  );

  const completedThisWeek = useMemo(() => {
    return state.tasks.filter((t) => {
      if (t.status !== 'done' || !t.completedAt) return false;
      const key = getDublinParts(new Date(t.completedAt)).dateKey;
      return key >= weekStartKey && key <= dublin.dateKey;
    });
  }, [state.tasks, weekStartKey, dublin.dateKey]);

  const slippedTasks = useMemo(() => {
    const plannedAhead = new Set(
      [...getPlannedDays(state.dailyPlans)]
        .filter(([, days]) => (days[days.length - 1] ?? '') > dublin.dateKey)
        .map(([id]) => id),
    );
    const missed = new Set(
      getUnfinishedEarlier(state, new Map(state.tasks.map((t) => [t.id, t])), dublin.dateKey).map((m) => m.task.id),
    );
    return state.tasks.filter(
      (t) =>
        isOpen(t) &&
        !plannedAhead.has(t.id) &&
        (missed.has(t.id) || t.rolloverCount > 0 || t.status === 'today' || t.status === 'week'),
    );
  }, [state, dublin.dateKey]);

  const { plannedMinutesWeek, actualMinutesWeek } = useMemo(() => {
    let planned = 0;
    for (const [dateKey, plan] of Object.entries(state.dailyPlans)) {
      if (dateKey >= weekStartKey && dateKey <= dublin.dateKey) {
        planned += plan.blocks.reduce((sum, b) => sum + b.durationMinutes, 0);
      }
    }
    const actual = state.timeLogs
      .filter((l) => l.dateKey >= weekStartKey && l.dateKey <= dublin.dateKey)
      .reduce((sum, l) => sum + l.durationMinutes, 0);
    return { plannedMinutesWeek: planned, actualMinutesWeek: actual };
  }, [state.dailyPlans, state.timeLogs, weekStartKey, dublin.dateKey]);

  // Month close numbers (current month key)
  const monthKey = dublin.dateKey.slice(0, 7);
  const monthTotals = useMemo(() => {
    const entries = state.budgetEntries.filter((e) => e.monthKey === monthKey);
    const inMinor = entries
      .filter((e) => e.kind === 'income')
      .reduce((s, e) => s + e.amountMinorEur, 0);
    const outMinor = entries
      .filter((e) => e.kind === 'expense')
      .reduce((s, e) => s + e.amountMinorEur, 0);
    const keptMinor = inMinor - outMinor;
    return { inMinor, outMinor, keptMinor, count: entries.length };
  }, [state.budgetEntries, monthKey]);

  const steps = useMemo(() => {
    const base = [
      { id: 'done', title: 'What got done this week?' },
      { id: 'slipped', title: 'What slipped — and why?' },
      { id: 'hours', title: 'Planned against actual hours' },
      { id: 'life', title: 'Life score & neglected goal' },
      { id: 'next', title: 'Three priorities for next week' },
    ];
    if (includeMonthClose) {
      base.push({ id: 'month', title: 'Month close' });
    }
    return base;
  }, [includeMonthClose]);

  const currentStep = steps[Math.min(step, steps.length - 1)]!;
  const isLastStep = step >= steps.length - 1;

  const handleSaveReview = () => {
    const cleanPriorities = priorities.map((p) => p.trim()).filter(Boolean);

    actions.upsertWeeklyReview({
      id: `review-${weekStartKey}`,
      weekStartKey,
      wins: wins.trim(),
      slipped: slipped.trim(),
      neglectedGoalId: lifeScore.neglectedGoal?.goalId ?? null,
      nextWeekPriorities: cleanPriorities,
      plannedMinutes: plannedMinutesWeek,
      actualMinutes: actualMinutesWeek,
      monthCloseDecision: monthDecision.trim(),
      completedAt: new Date().toISOString(),
    });

    if (addPrioritiesToTasks) {
      for (const title of cleanPriorities) {
        actions.addTask({
          title,
          status: 'week',
          estimateMinutes: 60,
          energy: 'deep',
        });
      }
    }

    if (includeMonthClose && monthDecision.trim()) {
      actions.closeBudgetMonth(monthKey, {
        inMinorEur: monthTotals.inMinor,
        outMinorEur: monthTotals.outMinor,
        keptMinorEur: monthTotals.keptMinor,
        biggestChange: monthBiggestChange.trim(),
        nextMonthDecision: monthDecision.trim(),
        closedAt: new Date().toISOString(),
      });
    }

    setSavedNotice(
      `Weekly review saved for week of ${weekStartKey}.${addPrioritiesToTasks && cleanPriorities.length > 0 ? ` Added ${cleanPriorities.length} priorities to This week.` : ''}`,
    );
  };

  return (
    <div className="mx-auto w-full max-w-3xl px-5 pb-16 pt-6 sm:px-8 lg:px-12 lg:pt-12">
      <header className="flex flex-wrap items-baseline justify-between gap-4">
        <div>
          <p className="font-num text-xs text-muted">
            Week of {weekStartKey} · Step {step + 1} / {steps.length}
          </p>
          <h1 className="font-title-wide mt-2 text-3xl text-text sm:text-4xl">
            Weekly review
          </h1>
        </div>

        <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 text-xs text-muted">
          <input
            type="checkbox"
            checked={includeMonthClose}
            onChange={(e) => {
              setIncludeMonthClose(e.target.checked);
              if (!e.target.checked && step >= 5) setStep(4);
            }}
            className="h-4 w-4 accent-ember"
          />
          <span>Include Month Close</span>
        </label>
      </header>

      {/* Progress hairline */}
      <div className="mt-6 flex gap-1.5" aria-hidden="true">
        {steps.map((s, idx) => (
          <div
            key={s.id}
            className={`h-[2px] flex-1 transition-colors ${
              idx <= step ? 'bg-ember' : 'bg-[rgba(243,236,228,0.12)]'
            }`}
          />
        ))}
      </div>

      {/* One-question-per-screen body */}
      <section aria-live="polite" className="mt-10 min-h-[340px]">
        <h2 className="font-title-display text-2xl text-text">
          {currentStep.title}
        </h2>

        {currentStep.id === 'done' && (
          <div className="mt-6 space-y-6">
            <div>
              <p className="text-xs text-muted font-num">
                {completedThisWeek.length} tasks marked done since Monday
              </p>
              {completedThisWeek.length > 0 ? (
                <ul className="mt-3 divide-y divide-[rgba(243,236,228,0.08)] hairline-t hairline-b">
                  {completedThisWeek.map((t) => (
                    <li
                      key={t.id}
                      className="flex items-baseline justify-between gap-3 py-2.5 text-sm"
                    >
                      <span className="text-text">{t.title}</span>
                      <span className="shrink-0 font-num text-xs text-muted">
                        {t.actualMinutes > 0 ? `${t.actualMinutes}m` : `${t.estimateMinutes}m`}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sm text-muted">
                  No tasks were checked off yet this week — capture your wins below anyway.
                </p>
              )}
            </div>

            <div>
              <label htmlFor="review-wins" className="block text-xs text-muted">
                What stood out or moved the needle?
              </label>
              <textarea
                id="review-wins"
                rows={4}
                value={wins}
                onChange={(e) => setWins(e.target.value)}
                placeholder="Shipped a feature, solved a tough DSA pattern, had a strong call..."
                className="mt-2 w-full rounded-md border border-[rgba(255,214,160,0.21)] bg-surface p-3.5 text-sm text-text placeholder:text-muted/90 focus:border-ember focus:outline-none"
              />
            </div>
          </div>
        )}

        {currentStep.id === 'slipped' && (
          <div className="mt-6 space-y-6">
            <div>
              <p className="text-xs text-muted font-num">
                {slippedTasks.length} open or rolled-over items
              </p>
              {slippedTasks.length > 0 ? (
                <ul className="mt-3 divide-y divide-[rgba(243,236,228,0.08)] hairline-t hairline-b">
                  {slippedTasks.slice(0, 8).map((t) => (
                    <li
                      key={t.id}
                      className="flex items-baseline justify-between gap-3 py-2.5 text-sm"
                    >
                      <span className="text-text">{t.title}</span>
                      <span className="shrink-0 font-num text-xs text-muted">
                        {t.rolloverCount > 0 ? `${t.rolloverCount}x rollover` : t.status}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sm text-muted">
                  Nothing slipped in your active queue.
                </p>
              )}
            </div>

            <div>
              <label htmlFor="review-slipped" className="block text-xs text-muted">
                What got in the way? Keep it factual.
              </label>
              <textarea
                id="review-slipped"
                rows={4}
                value={slipped}
                onChange={(e) => setSlipped(e.target.value)}
                placeholder="Overestimated energy after lectures, scope was too vague..."
                className="mt-2 w-full rounded-md border border-[rgba(255,214,160,0.21)] bg-surface p-3.5 text-sm text-text placeholder:text-muted/90 focus:border-ember focus:outline-none"
              />
            </div>
          </div>
        )}

        {currentStep.id === 'hours' && (
          <div className="mt-6 space-y-8">
            <div className="grid grid-cols-1 gap-6 hairline-t hairline-b py-6 sm:grid-cols-2">
              <div>
                <p className="text-xs text-muted">Planned this week</p>
                <p className="font-title-display font-num mt-1 text-4xl text-text">
                  {formatMinutesCompact(plannedMinutesWeek)}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted">Actual logged focus</p>
                <p className="font-title-display font-num mt-1 text-4xl text-ember">
                  {formatMinutesCompact(actualMinutesWeek)}
                </p>
              </div>
            </div>

            <div>
              <h3 className="text-xs font-medium text-muted">Honest estimates</h3>
              {estimateInsights.length === 0 ? (
                <p className="mt-2 text-sm text-muted">
                  Log actual focus time on 5 completed tasks in any goal to unlock estimate calibration.
                </p>
              ) : (
                <ul className="mt-3 space-y-2 text-sm text-text/90">
                  {estimateInsights.map((ins) => (
                    <li key={ins.goalId}>{ins.suggestion}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}

        {currentStep.id === 'life' && (
          <div className="mt-6 space-y-8">
            {/* Simple balance chart */}
            <div className="space-y-4">
              {lifeScore.scores.map((s) => {
                const pct = Math.min(100, Math.round(s.ratio * 100));
                const isNeglected = lifeScore.neglectedGoal?.goalId === s.goalId;
                return (
                  <div key={s.goalId} className="space-y-1.5">
                    <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                      <span className={isNeglected ? 'text-ember' : 'text-text'}>
                        #{s.priority} {s.shortTag}
                        {isNeglected && ' · Needs attention'}
                      </span>
                      <span className="font-num text-muted">
                        {s.doneHours}h / {s.intendedHours}h ·{' '}
                        {s.daysSinceLastTouched === null
                          ? 'untouched'
                          : s.daysSinceLastTouched === 0
                            ? 'today'
                            : `${s.daysSinceLastTouched}d ago`}
                      </span>
                    </div>
                    <div
                      className="h-1.5 w-full overflow-hidden bg-[rgba(243,236,228,0.1)]"
                      aria-hidden="true"
                    >
                      <div
                        className={`h-full transition-[width] duration-300 ${
                          isNeglected ? 'bg-ember' : 'bg-text/75'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Non-shaming fact + one next step */}
            <div className="hairline-t pt-5">
              <p className="text-sm text-text">{lifeScore.factualSummary}</p>
              <p className="mt-1.5 text-sm text-ember">{lifeScore.suggestedNextStep}</p>
            </div>
          </div>
        )}

        {currentStep.id === 'next' && (
          <div className="mt-6 space-y-4">
            <p className="text-sm text-muted">
              Name the three outcomes that would make next week a clear win.
            </p>
            {[0, 1, 2].map((idx) => (
              <div key={idx}>
                <label
                  htmlFor={`priority-${idx}`}
                  className="block font-num text-xs text-muted"
                >
                  Priority 0{idx + 1}
                </label>
                <input
                  id={`priority-${idx}`}
                  value={priorities[idx]}
                  onChange={(e) => {
                    const next: [string, string, string] = [...priorities] as [
                      string,
                      string,
                      string,
                    ];
                    next[idx] = e.target.value;
                    setPriorities(next);
                  }}
                  placeholder={`Priority #${idx + 1} for next week`}
                  className="mt-1.5 min-h-[44px] w-full rounded-md border border-[rgba(255,214,160,0.21)] bg-surface px-3.5 text-sm text-text placeholder:text-muted/90 focus:border-ember focus:outline-none"
                />
              </div>
            ))}

            <label className="mt-2 inline-flex min-h-[44px] cursor-pointer items-center gap-2 text-xs text-muted">
              <input
                type="checkbox"
                checked={addPrioritiesToTasks}
                onChange={(e) => setAddPrioritiesToTasks(e.target.checked)}
                className="h-4 w-4 accent-ember"
              />
              <span>Also create these as tasks in &ldquo;This week&rdquo;</span>
            </label>
          </div>
        )}

        {currentStep.id === 'month' && (
          <div className="mt-6 space-y-6">
            <p className="text-xs text-muted font-num">Month close · {monthKey}</p>
            <div className="grid grid-cols-3 gap-4 hairline-t hairline-b py-5 font-num">
              <div>
                <p className="text-xs text-muted">In</p>
                <p className="mt-1 text-xl text-text">
                  {formatMinorEur(monthTotals.inMinor, state.settings.hideBudgetAmounts)}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted">Out</p>
                <p className="mt-1 text-xl text-text">
                  {formatMinorEur(monthTotals.outMinor, state.settings.hideBudgetAmounts)}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted">Kept</p>
                <p className="mt-1 text-xl text-ember">
                  {formatMinorEur(monthTotals.keptMinor, state.settings.hideBudgetAmounts)}
                </p>
              </div>
            </div>

            <div>
              <label htmlFor="month-change" className="block text-xs text-muted">
                Biggest change from last month
              </label>
              <input
                id="month-change"
                value={monthBiggestChange}
                onChange={(e) => setMonthBiggestChange(e.target.value)}
                placeholder="e.g. Lower eating-out spend, or first consulting invoice paid"
                className="mt-1.5 min-h-[44px] w-full rounded-md border border-[rgba(255,214,160,0.21)] bg-surface px-3.5 text-sm text-text placeholder:text-muted/90 focus:border-ember focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="month-decision" className="block text-xs text-muted">
                One decision for next month
              </label>
              <input
                id="month-decision"
                value={monthDecision}
                onChange={(e) => setMonthDecision(e.target.value)}
                placeholder="e.g. Cancel unused subscription, move €300 to savings on day 1"
                className="mt-1.5 min-h-[44px] w-full rounded-md border border-[rgba(255,214,160,0.21)] bg-surface px-3.5 text-sm text-text placeholder:text-muted/90 focus:border-ember focus:outline-none"
              />
            </div>
          </div>
        )}
      </section>

      {savedNotice && (
        <p className="mt-4 text-sm text-ember" role="status">
          {savedNotice}
        </p>
      )}

      {/* Step navigation */}
      <div className="mt-10 flex items-center justify-between hairline-t pt-6">
        <button
          type="button"
          disabled={step === 0}
          onClick={() => setStep((s) => Math.max(0, s - 1))}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-[rgba(255,214,160,0.21)] px-4 text-sm text-text transition-colors hover:bg-surface disabled:opacity-35"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={1.5} />
          <span>Back</span>
        </button>

        {isLastStep ? (
          <button
            type="button"
            onClick={handleSaveReview}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-md bg-ember px-5 text-sm font-medium text-ink hover:opacity-90"
          >
            <Check className="h-4 w-4" strokeWidth={2} />
            <span>Complete review</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setStep((s) => Math.min(steps.length - 1, s + 1))}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-md bg-ember px-5 text-sm font-medium text-ink hover:opacity-90"
          >
            <span>Next</span>
            <ArrowRight className="h-4 w-4" strokeWidth={1.8} />
          </button>
        )}
      </div>

      {/* Past reviews */}
      {state.weeklyReviews.length > 0 && (
        <section aria-labelledby="past-reviews-heading" className="mt-14 hairline-t pt-8">
          <h2 id="past-reviews-heading" className="text-xs font-medium text-muted">
            Past reviews ({state.weeklyReviews.length})
          </h2>
          <ul className="mt-4 divide-y divide-[rgba(243,236,228,0.08)]">
            {state.weeklyReviews.map((rev) => (
              <li key={rev.id} className="py-4">
                <div className="flex items-baseline justify-between gap-3 font-num text-xs text-muted">
                  <span className="text-text">Week of {rev.weekStartKey}</span>
                  <span>
                    {formatMinutesCompact(rev.actualMinutes)} actual /{' '}
                    {formatMinutesCompact(rev.plannedMinutes)} planned
                  </span>
                </div>
                {rev.nextWeekPriorities.length > 0 && (
                  <p className="mt-1.5 text-xs text-muted">
                    Priorities: {rev.nextWeekPriorities.join(' · ')}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
