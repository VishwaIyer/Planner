'use client';

import React, { useMemo, useState } from 'react';
import { AlertTriangle, Plus, Trash2, X } from 'lucide-react';
import type { FitnessLog, LiftLog, WorkoutSessionType } from '@/lib/schemas';
import { makeId, useSecondBrain } from '@/lib/store/useSecondBrain';
import { getDublinParts } from '@/lib/domain/time';

const SESSION_TYPES: Array<{ value: WorkoutSessionType; label: string }> = [
  { value: 'strength', label: 'Strength' },
  { value: 'run', label: 'Run' },
  { value: 'intervals', label: 'Intervals' },
  { value: 'conditioning', label: 'Conditioning' },
  { value: 'mobility', label: 'Mobility' },
  { value: 'rest', label: 'Rest' },
];

function formatPace(paceSecPerKm: number | null | undefined): string {
  if (!paceSecPerKm || !Number.isFinite(paceSecPerKm) || paceSecPerKm <= 0) return '—';
  const mins = Math.floor(paceSecPerKm / 60);
  const secs = Math.round(paceSecPerKm % 60);
  if (secs === 60) return `${mins + 1}:00 /km`;
  return `${mins}:${String(secs).padStart(2, '0')} /km`;
}

function formatRunTime(totalSeconds: number): string {
  if (totalSeconds <= 0) return '0:00';
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function dayDiff(dateKeyA: string, dateKeyB: string): number {
  const [ya, ma, da] = dateKeyA.split('-').map(Number) as [number, number, number];
  const [yb, mb, db] = dateKeyB.split('-').map(Number) as [number, number, number];
  const a = Date.UTC(ya, ma - 1, da);
  const b = Date.UTC(yb, mb - 1, db);
  return Math.round((b - a) / 86_400_000);
}

interface BackToBackWarning {
  dateA: string;
  titleA: string;
  dateB: string;
  titleB: string;
}

function detectBackToBackLegRunWarnings(logs: FitnessLog[]): BackToBackWarning[] {
  const byDate = new Map<string, FitnessLog[]>();
  for (const log of logs) {
    const arr = byDate.get(log.dateKey) ?? [];
    arr.push(log);
    byDate.set(log.dateKey, arr);
  }
  const sortedDates = Array.from(byDate.keys()).sort();
  const warnings: BackToBackWarning[] = [];

  for (let i = 0; i < sortedDates.length - 1; i++) {
    const d1 = sortedDates[i]!;
    const d2 = sortedDates[i + 1]!;
    if (dayDiff(d1, d2) !== 1) continue;

    const logs1 = byDate.get(d1) ?? [];
    const logs2 = byDate.get(d2) ?? [];

    const leg1 = logs1.find((l) => l.isHardLeg);
    const run1 = logs1.find((l) => l.isHardRun);
    const leg2 = logs2.find((l) => l.isHardLeg);
    const run2 = logs2.find((l) => l.isHardRun);

    if (leg1 && run2) {
      warnings.push({ dateA: d1, titleA: leg1.title, dateB: d2, titleB: run2.title });
    } else if (run1 && leg2) {
      warnings.push({ dateA: d1, titleA: run1.title, dateB: d2, titleB: leg2.title });
    }
  }
  return warnings.reverse();
}

export function FitnessView() {
  const { state, actions } = useSecondBrain();
  const todayKey = useMemo(() => getDublinParts().dateKey, []);

  const [showForm, setShowForm] = useState(false);
  const [dateKey, setDateKey] = useState(todayKey);
  const [templateId, setTemplateId] = useState<string>('');
  const [title, setTitle] = useState('');
  const [sessionType, setSessionType] = useState<WorkoutSessionType>('strength');
  const [durationMinutes, setDurationMinutes] = useState('50');
  const [intensity, setIntensity] = useState<'easy' | 'moderate' | 'hard'>('moderate');
  const [isHardLeg, setIsHardLeg] = useState(false);
  const [isHardRun, setIsHardRun] = useState(false);
  const [lifts, setLifts] = useState<LiftLog[]>([]);
  const [runDistanceKm, setRunDistanceKm] = useState('');
  const [runTimeMin, setRunTimeMin] = useState('');
  const [runTimeSec, setRunTimeSec] = useState('');
  const [sleepHours, setSleepHours] = useState('');
  const [feeling, setFeeling] = useState<number | null>(4);
  const [notes, setNotes] = useState('');

  const sortedLogs = useMemo(
    () =>
      [...state.fitnessLogs].sort((a, b) => {
        if (b.dateKey !== a.dateKey) return b.dateKey.localeCompare(a.dateKey);
        return b.createdAt.localeCompare(a.createdAt);
      }),
    [state.fitnessLogs]
  );

  const warnings = useMemo(
    () => detectBackToBackLegRunWarnings(state.fitnessLogs),
    [state.fitnessLogs]
  );

  // Live auto-calculated pace preview
  const liveRunSeconds = useMemo(() => {
    const m = Math.max(0, parseInt(runTimeMin, 10) || 0);
    const s = Math.max(0, parseInt(runTimeSec, 10) || 0);
    return m * 60 + s;
  }, [runTimeMin, runTimeSec]);

  const livePaceSecPerKm = useMemo(() => {
    const dist = parseFloat(runDistanceKm);
    if (!Number.isFinite(dist) || dist <= 0 || liveRunSeconds <= 0) return null;
    return liveRunSeconds / dist;
  }, [runDistanceKm, liveRunSeconds]);

  // Trend summaries (last 30 days / recent 14 logs)
  const trends = useMemo(() => {
    const recent = sortedLogs.slice(0, 14);
    const totalRunKm = sortedLogs.reduce((sum, l) => sum + (l.run?.distanceKm ?? 0), 0);
    const sleepEntries = sortedLogs.filter((l) => l.sleepHours !== null);
    const avgSleep =
      sleepEntries.length > 0
        ? sleepEntries.reduce((sum, l) => sum + (l.sleepHours ?? 0), 0) /
          sleepEntries.length
        : null;
    const feelingEntries = sortedLogs.filter((l) => l.feeling !== null);
    const avgFeeling =
      feelingEntries.length > 0
        ? feelingEntries.reduce((sum, l) => sum + (l.feeling ?? 0), 0) /
          feelingEntries.length
        : null;

    // Sparkline points (oldest -> newest)
    const chartLogs = [...recent].reverse();
    return {
      totalSessions: sortedLogs.length,
      totalRunKm,
      avgSleep,
      avgFeeling,
      chartLogs,
    };
  }, [sortedLogs]);

  function applyTemplate(tplId: string) {
    setTemplateId(tplId);
    const tpl = state.workoutTemplates.find((t) => t.id === tplId);
    if (!tpl) return;
    setTitle(tpl.name);
    setSessionType(tpl.sessionType);
    setDurationMinutes(String(tpl.targetMinutes));
    setIntensity(tpl.intensity);
    setIsHardLeg(tpl.isHardLeg);
    setIsHardRun(tpl.isHardRun);
    if (tpl.exercises.length > 0) {
      setLifts(
        tpl.exercises.map((ex) => ({
          id: makeId('lift'),
          exercise: ex.name,
          sets: ex.sets,
          reps: parseInt(ex.reps, 10) || 8,
          loadKg: ex.targetLoadKg ?? 0,
        }))
      );
    }
  }

  function addLiftRow() {
    setLifts((prev) => [
      ...prev,
      { id: makeId('lift'), exercise: '', sets: 3, reps: 8, loadKg: 60 },
    ]);
  }

  function handleLogSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;

    const cleanLifts = lifts
      .filter((l) => l.exercise.trim())
      .map((l) => ({ ...l, exercise: l.exercise.trim() }));

    const dist = parseFloat(runDistanceKm);
    const run =
      Number.isFinite(dist) && dist > 0
        ? {
            distanceKm: dist,
            durationSeconds: liveRunSeconds,
            paceSecPerKm: livePaceSecPerKm,
          }
        : null;

    const parsedSleep = sleepHours.trim() ? parseFloat(sleepHours) : null;

    actions.addFitnessLog({
      dateKey,
      templateId: templateId || null,
      sessionType,
      title: title.trim(),
      durationMinutes: Math.max(0, Math.min(480, parseInt(durationMinutes, 10) || 0)),
      intensity,
      isHardLeg,
      isHardRun,
      lifts: cleanLifts,
      run,
      sleepHours:
        parsedSleep !== null && Number.isFinite(parsedSleep) ? parsedSleep : null,
      feeling,
      notes: notes.trim(),
    });

    setTitle('');
    setTemplateId('');
    setLifts([]);
    setRunDistanceKm('');
    setRunTimeMin('');
    setRunTimeSec('');
    setSleepHours('');
    setNotes('');
    setIsHardLeg(false);
    setIsHardRun(false);
    setShowForm(false);
  }

  return (
    <div className="mx-auto w-full max-w-5xl px-5 py-8 lg:px-10 lg:py-12">
      <header className="flex flex-col gap-5 pb-8 hairline-b md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="font-title-wide text-[clamp(2rem,4vw,3.1rem)] leading-[1.06] text-text">
            Fitness Regime
          </h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted">
            Log completed sessions, lifts, runs with auto-calculated pace, sleep, and daily feeling.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex min-h-[44px] items-center gap-2 self-start bg-ember px-4 text-sm font-medium text-ink md:self-auto"
        >
          <Plus className="h-4 w-4" />
          Log session
        </button>
      </header>

      {/* Automatic Back-to-Back Hard Leg + Hard Run Ember Warning */}
      {warnings.length > 0 && (
        <section
          role="alert"
          className="mt-6 space-y-2 border-l-2 border-ember bg-surface p-5"
        >
          <div className="flex items-center gap-2 text-sm text-ember">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <h2 className="font-title-display text-base">
              Recovery warning: hard leg work &amp; hard running back-to-back
            </h2>
          </div>
          <ul className="space-y-1 text-xs text-muted">
            {warnings.slice(0, 3).map((w) => (
              <li key={`${w.dateA}-${w.dateB}`}>
                <span className="font-num text-text">{w.dateA}</span> ({w.titleA}) followed by{' '}
                <span className="font-num text-text">{w.dateB}</span> ({w.titleB}).
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Log Session Form */}
      {showForm && (
        <form
          onSubmit={handleLogSubmit}
          className="mt-6 space-y-5 border-b border-[var(--hairline)] bg-surface p-6"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-title-display text-lg text-text">Log completed session</h2>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              aria-label="Close form"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-muted hover:text-text"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {state.workoutTemplates.length > 0 && (
            <label className="block space-y-1.5 text-sm">
              <span className="text-muted">Pre-fill from Workout Routine (optional)</span>
              <select
                value={templateId}
                onChange={(e) => applyTemplate(e.target.value)}
                className="min-h-[44px] w-full border border-[var(--hairline-strong)] bg-ink px-3 text-text"
              >
                <option value="">Custom session</option>
                {state.workoutTemplates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.sessionType})
                  </option>
                ))}
              </select>
            </label>
          )}

          <div className="grid gap-4 md:grid-cols-2">
            <label className="block space-y-1.5 text-sm">
              <span className="text-muted">Session title</span>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Heavy Squats + Core, 10k Threshold Run"
                className="min-h-[44px] w-full border border-[var(--hairline-strong)] bg-ink px-3 text-text"
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1.5 text-sm">
                <span className="text-muted">Date</span>
                <input
                  type="date"
                  required
                  value={dateKey}
                  onChange={(e) => setDateKey(e.target.value)}
                  className="font-num min-h-[44px] w-full border border-[var(--hairline-strong)] bg-ink px-3 text-text"
                />
              </label>
              <label className="block space-y-1.5 text-sm">
                <span className="text-muted">Duration (min)</span>
                <input
                  type="number"
                  min={0}
                  max={480}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(e.target.value)}
                  className="font-num min-h-[44px] w-full border border-[var(--hairline-strong)] bg-ink px-3 text-text"
                />
              </label>
            </div>
            <label className="block space-y-1.5 text-sm">
              <span className="text-muted">Session type</span>
              <select
                value={sessionType}
                onChange={(e) => setSessionType(e.target.value as WorkoutSessionType)}
                className="min-h-[44px] w-full border border-[var(--hairline-strong)] bg-ink px-3 text-text"
              >
                {SESSION_TYPES.map((st) => (
                  <option key={st.value} value={st.value}>
                    {st.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1.5 text-sm">
              <span className="text-muted">Intensity</span>
              <select
                value={intensity}
                onChange={(e) =>
                  setIntensity(e.target.value as 'easy' | 'moderate' | 'hard')
                }
                className="min-h-[44px] w-full border border-[var(--hairline-strong)] bg-ink px-3 text-text"
              >
                <option value="easy">Easy</option>
                <option value="moderate">Moderate</option>
                <option value="hard">Hard</option>
              </select>
            </label>
          </div>

          <div className="flex flex-wrap gap-6 text-sm text-text">
            <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2.5">
              <input
                type="checkbox"
                checked={isHardLeg}
                onChange={(e) => setIsHardLeg(e.target.checked)}
                className="h-4 w-4 accent-ember"
              />
              <span>Hard leg work</span>
            </label>
            <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2.5">
              <input
                type="checkbox"
                checked={isHardRun}
                onChange={(e) => setIsHardRun(e.target.checked)}
                className="h-4 w-4 accent-ember"
              />
              <span>Hard running</span>
            </label>
          </div>

          {/* Lifts */}
          <div className="space-y-3 pt-3 hairline-t">
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted">Lifts (sets, reps, load kg)</span>
              <button
                type="button"
                onClick={addLiftRow}
                className="inline-flex min-h-[44px] items-center gap-1 text-xs text-ember hover:underline"
              >
                <Plus className="h-3.5 w-3.5" />
                Add lift
              </button>
            </div>
            {lifts.map((lift, idx) => (
              <div key={lift.id} className="grid gap-2 sm:grid-cols-12">
                <input
                  type="text"
                  value={lift.exercise}
                  onChange={(e) =>
                    setLifts((prev) =>
                      prev.map((row, i) =>
                        i === idx ? { ...row, exercise: e.target.value } : row
                      )
                    )
                  }
                  placeholder="Exercise (e.g. Back Squat)"
                  className="min-h-[44px] border border-[var(--hairline-strong)] bg-ink px-3 text-sm text-text sm:col-span-5"
                />
                <input
                  type="number"
                  min={1}
                  value={lift.sets}
                  onChange={(e) =>
                    setLifts((prev) =>
                      prev.map((row, i) =>
                        i === idx ? { ...row, sets: parseInt(e.target.value, 10) || 1 } : row
                      )
                    )
                  }
                  aria-label="Sets"
                  placeholder="Sets"
                  className="font-num min-h-[44px] border border-[var(--hairline-strong)] bg-ink px-3 text-sm text-text sm:col-span-2"
                />
                <input
                  type="number"
                  min={1}
                  value={lift.reps}
                  onChange={(e) =>
                    setLifts((prev) =>
                      prev.map((row, i) =>
                        i === idx ? { ...row, reps: parseInt(e.target.value, 10) || 1 } : row
                      )
                    )
                  }
                  aria-label="Reps"
                  placeholder="Reps"
                  className="font-num min-h-[44px] border border-[var(--hairline-strong)] bg-ink px-3 text-sm text-text sm:col-span-2"
                />
                <input
                  type="number"
                  min={0}
                  step="0.5"
                  value={lift.loadKg}
                  onChange={(e) =>
                    setLifts((prev) =>
                      prev.map((row, i) =>
                        i === idx ? { ...row, loadKg: parseFloat(e.target.value) || 0 } : row
                      )
                    )
                  }
                  aria-label="Load kg"
                  placeholder="kg"
                  className="font-num min-h-[44px] border border-[var(--hairline-strong)] bg-ink px-3 text-sm text-text sm:col-span-2"
                />
                <button
                  type="button"
                  onClick={() => setLifts((prev) => prev.filter((_, i) => i !== idx))}
                  aria-label="Remove lift"
                  className="inline-flex min-h-[44px] items-center justify-center text-muted hover:text-ember sm:col-span-1"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>

          {/* Run */}
          <div className="space-y-2 pt-3 hairline-t">
            <span className="text-xs text-muted">Run (optional — pace calculates automatically)</span>
            <div className="grid gap-3 sm:grid-cols-4">
              <label className="block space-y-1 text-xs">
                <span className="text-muted">Distance (km)</span>
                <input
                  type="number"
                  min={0}
                  step="0.1"
                  value={runDistanceKm}
                  onChange={(e) => setRunDistanceKm(e.target.value)}
                  placeholder="5.0"
                  className="font-num min-h-[44px] w-full border border-[var(--hairline-strong)] bg-ink px-3 text-sm text-text"
                />
              </label>
              <label className="block space-y-1 text-xs">
                <span className="text-muted">Minutes</span>
                <input
                  type="number"
                  min={0}
                  value={runTimeMin}
                  onChange={(e) => setRunTimeMin(e.target.value)}
                  placeholder="24"
                  className="font-num min-h-[44px] w-full border border-[var(--hairline-strong)] bg-ink px-3 text-sm text-text"
                />
              </label>
              <label className="block space-y-1 text-xs">
                <span className="text-muted">Seconds</span>
                <input
                  type="number"
                  min={0}
                  max={59}
                  value={runTimeSec}
                  onChange={(e) => setRunTimeSec(e.target.value)}
                  placeholder="30"
                  className="font-num min-h-[44px] w-full border border-[var(--hairline-strong)] bg-ink px-3 text-sm text-text"
                />
              </label>
              <div className="flex flex-col justify-end pb-2.5">
                <span className="text-xs text-muted">Auto pace</span>
                <span className="font-num mt-1 text-sm text-ember">
                  {formatPace(livePaceSecPerKm)}
                </span>
              </div>
            </div>
          </div>

          {/* Sleep & Feeling */}
          <div className="grid gap-4 pt-3 hairline-t sm:grid-cols-2">
            <label className="block space-y-1.5 text-sm">
              <span className="text-muted">Sleep hours (previous night)</span>
              <input
                type="number"
                min={0}
                max={24}
                step="0.25"
                value={sleepHours}
                onChange={(e) => setSleepHours(e.target.value)}
                placeholder="7.5"
                className="font-num min-h-[44px] w-full border border-[var(--hairline-strong)] bg-ink px-3 text-text"
              />
            </label>

            <div className="space-y-1.5 text-sm">
              <span className="block text-muted">How did you feel? (1–5)</span>
              <div className="flex gap-2">
                {[1, 2, 3, 4, 5].map((score) => (
                  <button
                    key={score}
                    type="button"
                    onClick={() => setFeeling(score)}
                    className={`font-num min-h-[44px] flex-1 border text-sm transition-colors ${
                      feeling === score
                        ? 'border-ember bg-ember/15 text-ember'
                        : 'border-[var(--hairline-strong)] text-muted hover:text-text'
                    }`}
                  >
                    {score}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <label className="block space-y-1.5 text-sm">
            <span className="text-muted">Notes</span>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Energy, soreness, PRs, or pacing observations"
              className="w-full border border-[var(--hairline-strong)] bg-ink p-3 text-text"
            />
          </label>

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="min-h-[44px] px-4 text-sm text-muted hover:text-text"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[44px] bg-ember px-5 text-sm font-medium text-ink"
            >
              Save log
            </button>
          </div>
        </form>
      )}

      {/* Empty State or Trends + Log History */}
      {sortedLogs.length === 0 ? (
        <section className="mx-auto flex max-w-2xl flex-col py-20">
          <h2 className="font-title-display text-2xl text-text">No sessions logged yet</h2>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            Record completed lifts, runs, sleep, and daily readiness here. As logs accumulate, trends appear automatically and back-to-back hard leg and running days are flagged.
          </p>
          <div className="mt-7">
            <button
              type="button"
              onClick={() => setShowForm(true)}
              className="inline-flex min-h-[44px] items-center border-b border-ember pb-1 text-sm text-text hover:text-ember"
            >
              Log your first session
            </button>
          </div>
        </section>
      ) : (
        <>
          {/* Clean Typographic Trend Summary (no identical stat cards) */}
          <section className="mt-8 grid gap-8 pb-8 hairline-b md:grid-cols-12">
            <div className="flex flex-wrap items-baseline gap-x-10 gap-y-5 md:col-span-7">
              <div>
                <p className="text-xs text-muted">Sessions logged</p>
                <p className="font-title-wide font-num mt-1 text-3xl text-text">
                  {trends.totalSessions}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted">Total distance</p>
                <p className="font-title-wide font-num mt-1 text-3xl text-text">
                  {trends.totalRunKm.toFixed(1)} km
                </p>
              </div>
              <div>
                <p className="text-xs text-muted">Avg sleep</p>
                <p className="font-title-wide font-num mt-1 text-3xl text-text">
                  {trends.avgSleep !== null ? `${trends.avgSleep.toFixed(1)}h` : '—'}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted">Avg feeling</p>
                <p className="font-title-wide font-num mt-1 text-3xl text-text">
                  {trends.avgFeeling !== null ? `${trends.avgFeeling.toFixed(1)}/5` : '—'}
                </p>
              </div>
            </div>

            {/* Minimal SVG Feeling & Sleep Trend Strip */}
            <div className="md:col-span-5">
              <p className="text-xs text-muted">
                Recent readiness (feeling 1–5 · last {trends.chartLogs.length} sessions)
              </p>
              <div className="mt-3 flex h-16 items-end gap-1.5 border-b border-[var(--hairline)] pb-1">
                {trends.chartLogs.map((log) => {
                  const pct = log.feeling ? (log.feeling / 5) * 100 : 12;
                  const isHard = log.isHardLeg || log.isHardRun;
                  return (
                    <div
                      key={log.id}
                      title={`${log.dateKey} — ${log.title} (${log.feeling ?? '—'}/5)`}
                      className="flex h-full flex-1 items-end"
                    >
                      <div
                        className={`w-full transition-all ${
                          isHard ? 'bg-ember' : 'bg-text/45'
                        }`}
                        style={{ height: `${pct}%` }}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Session History */}
          <ul className="mt-4 divide-y divide-[var(--hairline)]">
            {sortedLogs.map((log) => (
              <li
                key={log.id}
                className="flex flex-col gap-3 py-5 sm:flex-row sm:items-start sm:justify-between"
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <span className="font-num text-xs text-muted">{log.dateKey}</span>
                    <h3 className="font-title-display text-lg text-text">{log.title}</h3>
                    <span className="text-xs text-muted">
                      {log.sessionType} · {log.durationMinutes}m · {log.intensity}
                    </span>
                    {log.isHardLeg && <span className="text-xs text-ember">Hard leg</span>}
                    {log.isHardRun && <span className="text-xs text-ember">Hard run</span>}
                  </div>

                  {log.lifts.length > 0 && (
                    <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted">
                      {log.lifts.map((l) => (
                        <span key={l.id} className="font-num">
                          <span className="text-text">{l.exercise}</span> {l.sets}×{l.reps} @{' '}
                          {l.loadKg}kg
                        </span>
                      ))}
                    </div>
                  )}

                  {log.run && (
                    <p className="font-num text-xs text-text">
                      Run: {log.run.distanceKm.toFixed(2)} km in{' '}
                      {formatRunTime(log.run.durationSeconds)} ·{' '}
                      <span className="text-ember">{formatPace(log.run.paceSecPerKm)}</span>
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-4 text-xs text-muted">
                    {log.sleepHours !== null && (
                      <span className="font-num">Sleep: {log.sleepHours}h</span>
                    )}
                    {log.feeling !== null && (
                      <span className="font-num">Feeling: {log.feeling}/5</span>
                    )}
                    {log.notes && <span>{log.notes}</span>}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => actions.deleteFitnessLog(log.id)}
                  aria-label={`Delete ${log.title}`}
                  className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center self-start text-muted hover:text-ember"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
