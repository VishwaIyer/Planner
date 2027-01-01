'use client';

import { Flag, Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { formatMinutesCompact, getDublinParts } from '@/lib/domain/time';
import type { FixedPoint, QuarterGoal } from '@/lib/schemas';
import { makeId, useSecondBrain } from '@/lib/store/useSecondBrain';

interface ReelDay {
  dayIndex: number; // 1..365
  dateKey: string;
  month: number; // 1..12
  day: number;
  label: string;
  isPast: boolean;
  isToday: boolean;
  completionPct: number; // 0..100
  plannedBlocks: number;
  completedBlocks: number;
  focusedMinutes: number;
  reflection: string;
  fixedPoint: FixedPoint | null;
}

const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const DAYS_IN_2027_MONTHS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export function ReelExperience() {
  const { state, actions } = useSecondBrain();
  const todayKey = useMemo(() => getDublinParts(new Date()).dateKey, []);

  // Build all 365 frames of 2027
  const days = useMemo<ReelDay[]>(() => {
    const focusByDay = new Map<string, number>();
    for (const log of state.timeLogs) {
      focusByDay.set(log.dateKey, (focusByDay.get(log.dateKey) ?? 0) + log.durationMinutes);
    }

    const fpByDate = new Map<string, FixedPoint>();
    for (const fp of state.fixedPoints) {
      if (fp.dateKey) {
        fpByDate.set(fp.dateKey, fp);
      } else if (fp.displayDate.toLowerCase().includes('february')) {
        // Place TBD February hackathon cleanly at Feb 15 on the 2027 strip
        fpByDate.set('2027-02-15', fp);
      }
    }

    const result: ReelDay[] = [];
    let dayIndex = 0;

    for (let m = 1; m <= 12; m++) {
      const count = DAYS_IN_2027_MONTHS[m - 1] ?? 30;
      for (let d = 1; d <= count; d++) {
        dayIndex += 1;
        const dateKey = `2027-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        const plan = state.dailyPlans[dateKey];
        const focusedMinutes = focusByDay.get(dateKey) ?? 0;

        let completionPct = 0;
        let plannedBlocks = 0;
        let completedBlocks = 0;
        if (plan && plan.blocks.length > 0) {
          plannedBlocks = plan.blocks.length;
          completedBlocks = plan.completedBlockIds.length;
          completionPct = Math.round((completedBlocks / plannedBlocks) * 100);
        } else if (focusedMinutes > 0) {
          completionPct = Math.min(100, Math.round((focusedMinutes / 360) * 100));
        }

        const isToday = dateKey === todayKey;
        const isPast = dateKey < todayKey;

        result.push({
          dayIndex,
          dateKey,
          month: m,
          day: d,
          label: `${d} ${MONTH_NAMES[m - 1]} 2027`,
          isPast,
          isToday,
          completionPct,
          plannedBlocks,
          completedBlocks,
          focusedMinutes,
          reflection: plan?.reflection ?? '',
          fixedPoint: fpByDate.get(dateKey) ?? null,
        });
      }
    }

    return result;
  }, [state.dailyPlans, state.timeLogs, state.fixedPoints, todayKey]);

  const initialSelectedKey = useMemo(() => {
    if (todayKey.startsWith('2027-')) return todayKey;
    return '2027-01-01';
  }, [todayKey]);

  const [selectedDateKey, setSelectedDateKey] = useState<string>(initialSelectedKey);
  const selectedDay = useMemo(
    () => days.find((d) => d.dateKey === selectedDateKey) ?? days[0],
    [days, selectedDateKey],
  );

  // Quarter & Month Goals state
  const [quarterFilter, setQuarterFilter] = useState<'ALL' | 'Q1' | 'Q2' | 'Q3' | 'Q4'>('ALL');
  const [newTitle, setNewTitle] = useState('');
  const [newQuarter, setNewQuarter] = useState<QuarterGoal['quarter']>('Q1');
  const [newMonthKey, setNewMonthKey] = useState('');
  const [newGoalId, setNewGoalId] = useState('');

  const filteredGoals = useMemo(() => {
    return state.quarterGoals.filter(
      (qg) => quarterFilter === 'ALL' || qg.quarter === quarterFilter,
    );
  }, [state.quarterGoals, quarterFilter]);

  const handleAddQuarterGoal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    actions.upsertQuarterGoal({
      id: makeId('qg'),
      quarter: newQuarter,
      monthKey: /^\d{4}-\d{2}$/.test(newMonthKey) ? newMonthKey : null,
      goalId: newGoalId || null,
      title: newTitle.trim(),
      progress: 0,
      status: 'active',
    });
    setNewTitle('');
    setNewMonthKey('');
  };

  const daysLit = useMemo(
    () => days.filter((d) => d.completionPct > 0 || d.focusedMinutes > 0).length,
    [days],
  );

  const frameColor = (d: ReelDay): string => {
    if (d.isToday) return '#FF7A1A';
    if (d.completionPct > 0) {
      const alpha = 0.25 + (d.completionPct / 100) * 0.72;
      return `rgba(243, 236, 228, ${alpha.toFixed(2)})`;
    }
    if (d.isPast) return 'rgba(243, 236, 228, 0.16)';
    return 'rgba(243, 236, 228, 0.06)';
  };

  return (
    <div className="mx-auto w-full max-w-6xl px-5 pb-16 pt-6 sm:px-8 lg:px-12 lg:pt-10">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-title-wide text-3xl text-text sm:text-4xl">The Reel</h1>
          <p className="mt-1.5 text-sm text-muted">
            All 365 frames of 2027. Brightness shows how much of each day&apos;s plan got done.
          </p>
        </div>
        <div className="font-num text-xs text-muted">
          <span className="text-text">{daysLit}</span> / 365 frames lit
        </div>
      </header>

      {/* Panoramic 365-frame Reel (Desktop md+) */}
      <section aria-label="365-day year filmstrip" className="mt-10 hidden xl:block">
        <div className="flex h-32 items-end gap-[1px] py-2">
          {days.map((d) => {
            const isSelected = d.dateKey === selectedDateKey;
            return (
              <button
                key={d.dateKey}
                type="button"
                onMouseEnter={() => setSelectedDateKey(d.dateKey)}
                onFocus={() => setSelectedDateKey(d.dateKey)}
                onClick={() => setSelectedDateKey(d.dateKey)}
                aria-label={`${d.label}, Day ${d.dayIndex} of 365, ${d.completionPct}% done${d.fixedPoint ? `, ${d.fixedPoint.title}` : ''}`}
                className={`relative h-full min-w-[2px] flex-1 transition-transform duration-150 focus:outline-none ${
                  d.isToday ? 'reel-today-glow z-10' : ''
                } ${isSelected ? 'scale-y-105' : ''}`}
                style={{
                  backgroundColor: frameColor(d),
                }}
              >
                {d.fixedPoint && (
                  <span
                    aria-hidden="true"
                    className="absolute -top-2.5 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-ember"
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Month axis */}
        <div className="mt-2 grid grid-cols-12 text-[11px] font-num text-muted/90">
          {MONTH_NAMES.map((m) => (
            <span key={m}>{m}</span>
          ))}
        </div>
      </section>

      {/* Mobile Month-grouped 365-frame Reel (< xl, zero horizontal overflow) */}
      <section aria-label="2027 monthly filmstrips" className="mt-8 space-y-3 xl:hidden">
        {MONTH_NAMES.map((monthName, idx) => {
          const monthDays = days.filter((d) => d.month === idx + 1);
          return (
            <div key={monthName} className="flex items-center gap-3">
              <span className="w-8 shrink-0 font-num text-[11px] text-muted">
                {monthName}
              </span>
              <div className="flex h-8 flex-1 items-center gap-[2px]">
                {monthDays.map((d) => (
                  <button
                    key={d.dateKey}
                    type="button"
                    onClick={() => setSelectedDateKey(d.dateKey)}
                    aria-label={`${d.label}, ${d.completionPct}% done`}
                    className={`relative h-full flex-1 rounded-[1px] ${
                      d.isToday ? 'reel-today-glow z-10' : ''
                    } ${d.dateKey === selectedDateKey ? 'ring-1 ring-text' : ''}`}
                    style={{ backgroundColor: frameColor(d) }}
                  >
                    {d.fixedPoint && (
                      <span
                        aria-hidden="true"
                        className="absolute -top-1.5 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-ember"
                      />
                    )}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </section>

      {/* Fixed points strip */}
      <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 hairline-t pt-4 text-xs">
        <span className="inline-flex items-center gap-1.5 text-muted">
          <Flag className="h-3.5 w-3.5 text-ember" strokeWidth={1.5} />
          Fixed points:
        </span>
        {state.fixedPoints.map((fp) => (
          <button
            key={fp.id}
            type="button"
            onClick={() =>
              setSelectedDateKey(
                fp.dateKey ??
                  (fp.displayDate.toLowerCase().includes('february')
                    ? '2027-02-15'
                    : '2027-01-01'),
              )
            }
            className="min-h-[36px] text-left text-text/90 transition-colors hover:text-ember"
          >
            <span>{fp.title}</span>
            <span className="ml-1.5 font-num text-muted">({fp.displayDate})</span>
          </button>
        ))}
      </div>

      {/* Day Inspector */}
      {selectedDay && (
        <section
          aria-label="Selected day details"
          className="mt-8 hairline-t hairline-b py-6"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-4">
            <div>
              <p className="font-num text-xs text-muted">
                Day {selectedDay.dayIndex} / 365
                {selectedDay.isToday && (
                  <span className="ml-2 text-ember">· Today</span>
                )}
              </p>
              <h2 className="font-title-display mt-1 text-2xl text-text">
                {selectedDay.label}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-6 font-num text-sm">
              <div>
                <span className="text-muted">Plan completion </span>
                <span className="text-text">{selectedDay.completionPct}%</span>
              </div>
              <div>
                <span className="text-muted">Blocks </span>
                <span className="text-text">
                  {selectedDay.completedBlocks}/{selectedDay.plannedBlocks}
                </span>
              </div>
              <div>
                <span className="text-muted">Focused </span>
                <span className="text-text">
                  {formatMinutesCompact(selectedDay.focusedMinutes)}
                </span>
              </div>
            </div>
          </div>

          {selectedDay.fixedPoint && (
            <p className="mt-3 text-sm text-ember">
              Fixed point: {selectedDay.fixedPoint.title} ({selectedDay.fixedPoint.displayDate})
              {selectedDay.fixedPoint.notes ? ` — ${selectedDay.fixedPoint.notes}` : ''}
            </p>
          )}

          {selectedDay.reflection && (
            <p className="mt-3 max-w-2xl text-sm text-muted">
              {selectedDay.reflection}
            </p>
          )}
        </section>
      )}

      {/* Month & Quarter Goals */}
      <section aria-labelledby="quarter-goals-heading" className="mt-12">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2
            id="quarter-goals-heading"
            className="font-title-display text-xl text-text"
          >
            Quarter &amp; month goals
          </h2>

          <div
            role="group"
            aria-label="Filter by quarter"
            className="inline-flex rounded-md bg-surface p-1"
          >
            {(['ALL', 'Q1', 'Q2', 'Q3', 'Q4'] as const).map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => setQuarterFilter(q)}
                aria-pressed={quarterFilter === q}
                className={`min-h-[36px] rounded px-3 font-num text-xs transition-colors ${
                  quarterFilter === q
                    ? 'bg-raised text-text'
                    : 'text-muted hover:text-text'
                }`}
              >
                {q === 'ALL' ? 'All' : q}
              </button>
            ))}
          </div>
        </div>

        {/* Add form */}
        <form
          onSubmit={handleAddQuarterGoal}
          className="mt-5 grid grid-cols-1 gap-2.5 lg:grid-cols-[1fr_auto_auto_auto_auto]"
        >
          <input
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Add a quarter or month outcome..."
            aria-label="Quarter or month goal title"
            className="min-h-[44px] rounded-md border border-[rgba(255,214,160,0.21)] bg-surface px-3.5 text-sm text-text placeholder:text-muted/90 focus:border-ember focus:outline-none"
          />
          <select
            value={newQuarter}
            onChange={(e) =>
              setNewQuarter(e.target.value as QuarterGoal['quarter'])
            }
            aria-label="Quarter"
            className="min-h-[44px] rounded-md border border-[rgba(255,214,160,0.21)] bg-surface px-3 font-num text-xs text-text focus:border-ember focus:outline-none"
          >
            <option value="Q1">Q1</option>
            <option value="Q2">Q2</option>
            <option value="Q3">Q3</option>
            <option value="Q4">Q4</option>
          </select>
          <input
            value={newMonthKey}
            onChange={(e) => setNewMonthKey(e.target.value)}
            placeholder="2027-03 (opt)"
            aria-label="Optional month (YYYY-MM)"
            className="min-h-[44px] w-full rounded-md border border-[rgba(255,214,160,0.21)] bg-surface px-3 font-num text-xs text-text placeholder:text-muted/90 focus:border-ember focus:outline-none lg:w-32"
          />
          <select
            value={newGoalId}
            onChange={(e) => setNewGoalId(e.target.value)}
            aria-label="Link to 2027 goal"
            className="min-h-[44px] rounded-md border border-[rgba(255,214,160,0.21)] bg-surface px-3 text-xs text-text focus:border-ember focus:outline-none"
          >
            <option value="">Any goal</option>
            {state.goals.map((g) => (
              <option key={g.id} value={g.id}>
                #{g.shortTag}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-md bg-ember px-4 text-sm font-medium text-ink hover:opacity-90"
          >
            <Plus className="h-4 w-4" strokeWidth={2} />
            <span>Add</span>
          </button>
        </form>

        {filteredGoals.length === 0 ? (
          <p className="mt-8 text-sm text-muted">
            No quarter or month goals set yet. Add one above to anchor your year around key milestones.
          </p>
        ) : (
          <ul className="mt-6 divide-y divide-[rgba(243,236,228,0.08)] hairline-t">
            {filteredGoals.map((qg) => {
              const goal = state.goals.find((g) => g.id === qg.goalId);
              return (
                <li
                  key={qg.id}
                  className="flex flex-wrap items-center justify-between gap-4 py-4"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-2">
                      <span className="font-num text-xs text-ember">{qg.quarter}</span>
                      {qg.monthKey && (
                        <span className="font-num text-xs text-muted">{qg.monthKey}</span>
                      )}
                      {goal && (
                        <span className="text-xs text-muted">#{goal.shortTag}</span>
                      )}
                    </div>
                    <p
                      className={`mt-1 text-sm ${
                        qg.status === 'done'
                          ? 'text-muted line-through'
                          : 'text-text'
                      }`}
                    >
                      {qg.title}
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <label className="flex items-center gap-2 text-xs text-muted font-num">
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={5}
                        value={qg.progress}
                        onChange={(e) => {
                          const progress = Number(e.target.value);
                          actions.upsertQuarterGoal({
                            ...qg,
                            progress,
                            status: progress >= 100 ? 'done' : 'active',
                          });
                        }}
                        aria-label={`Progress for ${qg.title}`}
                        className="w-24 accent-ember"
                      />
                      <span className="w-9 text-right text-text">{qg.progress}%</span>
                    </label>

                    <button
                      type="button"
                      onClick={() => actions.deleteQuarterGoal(qg.id)}
                      aria-label={`Delete ${qg.title}`}
                      className="flex h-10 w-10 items-center justify-center rounded text-muted hover:bg-surface hover:text-text"
                    >
                      <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
