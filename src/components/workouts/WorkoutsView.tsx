'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Download,
  FileJson,
  Pencil,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { z } from 'zod';
import {
  WorkoutTemplateSchema,
  type ExercisePrescription,
  type WorkoutSessionType,
  type WorkoutTemplate,
} from '@/lib/schemas';
import { makeId, useSecondBrain } from '@/lib/store/useSecondBrain';

const WEEKDAYS = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
] as const;

const SESSION_TYPES: Array<{ value: WorkoutSessionType; label: string }> = [
  { value: 'strength', label: 'Strength' },
  { value: 'run', label: 'Run' },
  { value: 'intervals', label: 'Intervals' },
  { value: 'conditioning', label: 'Conditioning' },
  { value: 'mobility', label: 'Mobility' },
  { value: 'rest', label: 'Rest' },
];

const FlexibleWorkoutImportSchema = z.array(
  z.object({
    id: z.string().min(1).optional(),
    name: z.string().min(1),
    weekday: z.number().int().min(0).max(6),
    sessionType: z.enum([
      'strength',
      'run',
      'intervals',
      'conditioning',
      'mobility',
      'rest',
    ]),
    targetMinutes: z.number().int().min(0).max(300).default(60),
    intensity: z.enum(['easy', 'moderate', 'hard']).default('moderate'),
    isHardLeg: z.boolean().default(false),
    isHardRun: z.boolean().default(false),
    exercises: z
      .array(
        z.object({
          id: z.string().min(1).optional(),
          name: z.string().min(1),
          sets: z.number().int().min(1).default(3),
          reps: z.string().default('8-10'),
          targetLoadKg: z.number().min(0).nullable().default(null),
          notes: z.string().default(''),
        })
      )
      .default([]),
    notes: z.string().default(''),
  })
);

/** Sessions you add yourself, shown below the Gym page's heading or inside one of its tabs. */
export function WorkoutsView({ embedded }: { embedded: 'below' | 'inside' }) {
  const { state, actions } = useSecondBrain();
  const [showForm, setShowForm] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Session form state
  const [name, setName] = useState('');
  const [weekday, setWeekday] = useState<number>(0);
  const [sessionType, setSessionType] = useState<WorkoutSessionType>('strength');
  const [targetMinutes, setTargetMinutes] = useState('60');
  const [intensity, setIntensity] = useState<'easy' | 'moderate' | 'hard'>('moderate');
  const [isHardLeg, setIsHardLeg] = useState(false);
  const [isHardRun, setIsHardRun] = useState(false);
  const [notes, setNotes] = useState('');
  const [exercises, setExercises] = useState<ExercisePrescription[]>([]);

  // Import state
  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState<string | null>(null);

  const byWeekday = useMemo(() => {
    const groups: WorkoutTemplate[][] = [[], [], [], [], [], [], []];
    for (const tpl of state.workoutTemplates) {
      if (tpl.weekday >= 0 && tpl.weekday <= 6) {
        groups[tpl.weekday]!.push(tpl);
      }
    }
    return groups;
  }, [state.workoutTemplates]);

  // Detect back-to-back hard leg & hard run in the weekly template (including Sun -> Mon)
  const templateConflicts = useMemo(() => {
    const warnings: string[] = [];
    for (let day = 0; day < 7; day++) {
      const nextDay = (day + 1) % 7;
      const curHasLeg = byWeekday[day]!.some((t) => t.isHardLeg);
      const curHasRun = byWeekday[day]!.some((t) => t.isHardRun);
      const nextHasLeg = byWeekday[nextDay]!.some((t) => t.isHardLeg);
      const nextHasRun = byWeekday[nextDay]!.some((t) => t.isHardRun);
      if ((curHasLeg && nextHasRun) || (curHasRun && nextHasLeg)) {
        warnings.push(`${WEEKDAYS[day]} & ${WEEKDAYS[nextDay]}`);
      }
    }
    return warnings;
  }, [byWeekday]);

  function flash(msg: string) {
    setNotice(msg);
    setTimeout(() => setNotice((cur) => (cur === msg ? null : cur)), 3500);
  }

  function openNewForm(defaultWeekday = 0) {
    setEditingId(null);
    setName('');
    setWeekday(defaultWeekday);
    setSessionType('strength');
    setTargetMinutes('60');
    setIntensity('moderate');
    setIsHardLeg(false);
    setIsHardRun(false);
    setNotes('');
    setExercises([]);
    setShowForm(true);
    setShowImport(false);
  }

  function openEditForm(tpl: WorkoutTemplate) {
    setEditingId(tpl.id);
    setName(tpl.name);
    setWeekday(tpl.weekday);
    setSessionType(tpl.sessionType);
    setTargetMinutes(String(tpl.targetMinutes));
    setIntensity(tpl.intensity);
    setIsHardLeg(tpl.isHardLeg);
    setIsHardRun(tpl.isHardRun);
    setNotes(tpl.notes);
    setExercises(tpl.exercises);
    setShowForm(true);
    setShowImport(false);
  }

  function addExerciseRow() {
    setExercises((prev) => [
      ...prev,
      { id: makeId('ex'), name: '', sets: 3, reps: '8-10', targetLoadKg: null, notes: '' },
    ]);
  }

  function handleSaveSession(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    const cleanExercises = exercises
      .filter((ex) => ex.name.trim())
      .map((ex) => ({ ...ex, name: ex.name.trim() }));

    const tpl: WorkoutTemplate = {
      id: editingId ?? makeId('wkt'),
      name: name.trim(),
      weekday,
      sessionType,
      targetMinutes: Math.max(0, Math.min(300, parseInt(targetMinutes, 10) || 0)),
      intensity,
      isHardLeg,
      isHardRun,
      exercises: cleanExercises,
      notes: notes.trim(),
    };

    actions.upsertWorkoutTemplate(tpl);
    setShowForm(false);
    setEditingId(null);
    flash(`Saved "${tpl.name}" on ${WEEKDAYS[tpl.weekday]}.`);
  }

  function handleImportJson(e: React.FormEvent) {
    e.preventDefault();
    setImportError(null);
    try {
      const raw = JSON.parse(importText);
      const parsed = FlexibleWorkoutImportSchema.safeParse(raw);
      if (!parsed.success) {
        setImportError(
          parsed.error.issues
            .slice(0, 3)
            .map((i) => `${i.path.join('.') || 'root'}: ${i.message}`)
            .join('; ')
        );
        return;
      }
      const normalized: WorkoutTemplate[] = parsed.data.map((item) =>
        WorkoutTemplateSchema.parse({
          ...item,
          id: item.id ?? makeId('wkt'),
          exercises: item.exercises.map((ex) => ({
            ...ex,
            id: ex.id ?? makeId('ex'),
          })),
        })
      );
      actions.importWorkoutTemplates(normalized);
      setImportText('');
      setShowImport(false);
      flash(`Imported ${normalized.length} workout session${normalized.length === 1 ? '' : 's'}.`);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Invalid JSON');
    }
  }

  function handleExportJson() {
    const payload = JSON.stringify(state.workoutTemplates, null, 2);
    const blob = new Blob([payload], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'workout-routine-template.json';
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImportText(reader.result);
      }
    };
    reader.readAsText(file);
  }

  return (
    <div className={embedded === 'inside' ? '' : 'mx-auto w-full max-w-5xl px-5 py-8 lg:px-10 lg:py-12'}>
      <header className="flex flex-col gap-5 pb-8 hairline-b md:flex-row md:items-end md:justify-between">
        <div>
          <h2 className="font-title-display text-xl text-text">Your own sessions</h2>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted">
            Your hybrid athlete weekly template — strength, runs, intervals, conditioning, mobility, and rest.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {state.workoutTemplates.length > 0 && (
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex min-h-[44px] items-center gap-2 border border-[var(--hairline-strong)] bg-surface px-4 text-sm text-text hover:border-text/40"
            >
              <Download className="h-4 w-4 text-muted" />
              Export JSON
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setShowImport((v) => !v);
              setShowForm(false);
            }}
            className="inline-flex min-h-[44px] items-center gap-2 border border-[var(--hairline-strong)] bg-surface px-4 text-sm text-text hover:border-ember hover:text-ember"
          >
            <FileJson className="h-4 w-4 text-muted" />
            Import JSON template
          </button>
          <button
            type="button"
            onClick={() => openNewForm(0)}
            className="inline-flex min-h-[44px] items-center gap-2 bg-ember px-4 text-sm font-medium text-ink"
          >
            <Plus className="h-4 w-4" />
            Add session
          </button>
        </div>
      </header>

      {notice && (
        <div
          role="status"
          className="mt-5 flex items-center justify-between border-l-2 border-ember bg-surface px-4 py-3 text-sm text-text"
        >
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Dismiss notice"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-muted hover:text-text"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {templateConflicts.length > 0 && (
        <div
          role="alert"
          className="mt-5 flex items-start gap-3 border-l-2 border-ember bg-surface p-4 text-sm text-ember"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            Back-to-back hard leg work and hard running scheduled on{' '}
            <span className="font-medium text-text">{templateConflicts.join(', ')}</span>. Consider separating them by a recovery or upper-body day.
          </p>
        </div>
      )}

      {/* JSON Import Panel */}
      {showImport && (
        <form
          onSubmit={handleImportJson}
          className="mt-6 space-y-4 border-b border-[var(--hairline)] bg-surface p-6"
        >
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-title-display text-lg text-text">Import JSON template</h2>
              <p className="mt-1 text-xs text-muted">
                Provide a JSON array of sessions with weekday (0 = Monday … 6 = Sunday) and sessionType (strength, run, intervals, conditioning, mobility, rest).
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowImport(false)}
              aria-label="Close importer"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-muted hover:text-text"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 border border-[var(--hairline-strong)] bg-ink px-4 text-sm text-text hover:border-text/40">
              <Upload className="h-4 w-4 text-muted" />
              Upload .json file
              <input
                type="file"
                accept=".json,application/json"
                onChange={handleFileUpload}
                className="sr-only"
              />
            </label>
          </div>

          <textarea
            rows={7}
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            placeholder={`[\n  {\n    "name": "Session name",\n    "weekday": 0,\n    "sessionType": "strength",\n    "targetMinutes": 60,\n    "intensity": "moderate",\n    "isHardLeg": false,\n    "isHardRun": false,\n    "exercises": []\n  }\n]`}
            className="w-full border border-[var(--hairline-strong)] bg-ink p-3 font-mono text-xs text-text placeholder:text-muted/90"
          />

          {importError && (
            <p className="border-l-2 border-ember pl-3 text-sm text-ember">{importError}</p>
          )}

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setShowImport(false)}
              className="min-h-[44px] px-4 text-sm text-muted hover:text-text"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!importText.trim()}
              className="min-h-[44px] bg-ember px-5 text-sm font-medium text-ink disabled:opacity-50"
            >
              Import sessions
            </button>
          </div>
        </form>
      )}

      {/* Add / Edit Session Form */}
      {showForm && (
        <form
          onSubmit={handleSaveSession}
          className="mt-6 space-y-5 border-b border-[var(--hairline)] bg-surface p-6"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-title-display text-lg text-text">
              {editingId ? 'Edit session' : 'Add weekly session'}
            </h2>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              aria-label="Close form"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-muted hover:text-text"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <label className="block space-y-1.5 text-sm">
              <span className="text-muted">Session name</span>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Lower Strength, Tempo Run, Mobility"
                className="min-h-[44px] w-full border border-[var(--hairline-strong)] bg-ink px-3 text-text"
              />
            </label>

            <label className="block space-y-1.5 text-sm">
              <span className="text-muted">Weekday (Monday start)</span>
              <select
                value={weekday}
                onChange={(e) => setWeekday(Number(e.target.value))}
                className="min-h-[44px] w-full border border-[var(--hairline-strong)] bg-ink px-3 text-text"
              >
                {WEEKDAYS.map((day, idx) => (
                  <option key={day} value={idx}>
                    {day}
                  </option>
                ))}
              </select>
            </label>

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

            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1.5 text-sm">
                <span className="text-muted">Target minutes</span>
                <input
                  type="number"
                  min={0}
                  max={300}
                  value={targetMinutes}
                  onChange={(e) => setTargetMinutes(e.target.value)}
                  className="font-num min-h-[44px] w-full border border-[var(--hairline-strong)] bg-ink px-3 text-text"
                />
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

          {/* Exercise prescriptions */}
          <div className="space-y-3 pt-2 hairline-t">
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted">Exercises / structure (optional)</span>
              <button
                type="button"
                onClick={addExerciseRow}
                className="inline-flex min-h-[44px] items-center gap-1 text-xs text-ember hover:underline"
              >
                <Plus className="h-3.5 w-3.5" />
                Add exercise
              </button>
            </div>
            {exercises.map((ex, idx) => (
              <div key={ex.id} className="grid gap-2 sm:grid-cols-12">
                <input
                  type="text"
                  value={ex.name}
                  onChange={(e) =>
                    setExercises((prev) =>
                      prev.map((row, i) =>
                        i === idx ? { ...row, name: e.target.value } : row
                      )
                    )
                  }
                  placeholder="Exercise name"
                  className="min-h-[44px] border border-[var(--hairline-strong)] bg-ink px-3 text-sm text-text sm:col-span-5"
                />
                <input
                  type="number"
                  min={1}
                  value={ex.sets}
                  onChange={(e) =>
                    setExercises((prev) =>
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
                  type="text"
                  value={ex.reps}
                  onChange={(e) =>
                    setExercises((prev) =>
                      prev.map((row, i) =>
                        i === idx ? { ...row, reps: e.target.value } : row
                      )
                    )
                  }
                  aria-label="Reps"
                  placeholder="Reps (e.g. 5)"
                  className="font-num min-h-[44px] border border-[var(--hairline-strong)] bg-ink px-3 text-sm text-text sm:col-span-2"
                />
                <input
                  type="number"
                  min={0}
                  step="0.5"
                  value={ex.targetLoadKg ?? ''}
                  onChange={(e) =>
                    setExercises((prev) =>
                      prev.map((row, i) =>
                        i === idx
                          ? {
                              ...row,
                              targetLoadKg: e.target.value ? Number(e.target.value) : null,
                            }
                          : row
                      )
                    )
                  }
                  aria-label="Target kg"
                  placeholder="kg"
                  className="font-num min-h-[44px] border border-[var(--hairline-strong)] bg-ink px-3 text-sm text-text sm:col-span-2"
                />
                <button
                  type="button"
                  onClick={() =>
                    setExercises((prev) => prev.filter((_, i) => i !== idx))
                  }
                  aria-label="Remove exercise"
                  className="inline-flex min-h-[44px] items-center justify-center text-muted hover:text-ember sm:col-span-1"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>

          <label className="block space-y-1.5 text-sm">
            <span className="text-muted">Notes</span>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Warmup, target heart-rate zone, or progression notes"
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
              Save session
            </button>
          </div>
        </form>
      )}

      {/* Honest Empty State — NEVER invent a programme */}
      {state.workoutTemplates.length === 0 ? (
        <section className="mx-auto flex max-w-2xl flex-col py-20">
          <h2 className="font-title-display text-2xl text-text">
            No workout routine defined yet
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            Your hybrid athlete weekly template (strength, run, intervals, conditioning, mobility, rest) starts empty on purpose. Add sessions yourself or import a JSON template when your programme is ready.
          </p>
          <div className="mt-7 flex flex-wrap gap-6">
            <button
              type="button"
              onClick={() => openNewForm(0)}
              className="inline-flex min-h-[44px] items-center border-b border-ember pb-1 text-sm text-text hover:text-ember"
            >
              Add session
            </button>
            <button
              type="button"
              onClick={() => setShowImport(true)}
              className="inline-flex min-h-[44px] items-center border-b border-[var(--hairline-strong)] pb-1 text-sm text-muted hover:text-text"
            >
              Import JSON template
            </button>
          </div>
        </section>
      ) : (
        <div className="mt-8 divide-y divide-[var(--hairline)] hairline-t hairline-b">
          {WEEKDAYS.map((dayName, dayIdx) => {
            const sessions = byWeekday[dayIdx]!;
            return (
              <section
                key={dayName}
                className="grid gap-4 py-5 md:grid-cols-12 md:items-start"
              >
                <div className="flex items-center justify-between md:col-span-3 md:block">
                  <h2 className="font-title-display text-base text-text">{dayName}</h2>
                  <button
                    type="button"
                    onClick={() => openNewForm(dayIdx)}
                    className="inline-flex min-h-[44px] items-center gap-1 text-xs text-muted hover:text-ember"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add
                  </button>
                </div>

                <div className="md:col-span-9">
                  {sessions.length === 0 ? (
                    <p className="py-2 text-xs text-muted">Unscheduled</p>
                  ) : (
                    <ul className="space-y-4">
                      {sessions.map((tpl) => (
                        <li
                          key={tpl.id}
                          className="flex flex-col gap-3 border-l-2 border-[var(--hairline-strong)] pl-4 sm:flex-row sm:items-start sm:justify-between"
                        >
                          <div className="space-y-1.5">
                            <div className="flex flex-wrap items-baseline gap-2.5">
                              <h3 className="text-base text-text">{tpl.name}</h3>
                              <span className="text-xs text-muted">{tpl.sessionType}</span>
                              <span className="font-num text-xs text-muted">
                                {tpl.targetMinutes}m · {tpl.intensity}
                              </span>
                              {tpl.isHardLeg && (
                                <span className="text-xs text-ember">Hard leg</span>
                              )}
                              {tpl.isHardRun && (
                                <span className="text-xs text-ember">Hard run</span>
                              )}
                            </div>

                            {tpl.exercises.length > 0 && (
                              <ul className="space-y-1 text-xs text-muted">
                                {tpl.exercises.map((ex) => (
                                  <li key={ex.id} className="font-num">
                                    {ex.name} — {ex.sets} × {ex.reps}
                                    {ex.targetLoadKg !== null ? ` @ ${ex.targetLoadKg} kg` : ''}
                                  </li>
                                ))}
                              </ul>
                            )}

                            {tpl.notes && (
                              <p className="text-xs text-muted">{tpl.notes}</p>
                            )}
                          </div>

                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditForm(tpl)}
                              aria-label={`Edit ${tpl.name}`}
                              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-muted hover:text-text"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => actions.deleteWorkoutTemplate(tpl.id)}
                              aria-label={`Delete ${tpl.name}`}
                              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-muted hover:text-ember"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
