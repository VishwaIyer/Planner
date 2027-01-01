'use client';

import {
  ArrowDown,
  ArrowUp,
  Bot,
  Download,
  ExternalLink,
  Moon,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { triggerMidnightCutPreview } from '@/components/shell/MidnightCutOverlay';
import { getDublinParts } from '@/lib/domain/time';
import type { PlannerWeights, Settings, WeekdayCapacities } from '@/lib/schemas';
import { makeId, useSecondBrain } from '@/lib/store/useSecondBrain';
import { ConnectionsSection, DashboardSettings } from './DashboardSettings';
import { LaptopFileSection } from './LaptopFileSection';

type TodayLayout = Settings['todayLayout'];

const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const TODAY_LAYOUTS: Array<{ value: TodayLayout; label: string }> = [
  { value: 'dashboard', label: 'Dashboard' },
  { value: 'split', label: 'Director’s Desk' },
  { value: 'stage', label: 'Title Card' },
];

const WEIGHT_FIELDS: Array<{ key: keyof PlannerWeights; label: string }> = [
  { key: 'goalPriority', label: 'Goal priority' },
  { key: 'dueUrgency', label: 'Due-date urgency' },
  { key: 'goalNeglect', label: 'Goal neglect this week' },
  { key: 'courseOrder', label: 'Course order' },
  { key: 'rolloverBoost', label: 'Rollover boost' },
];

function downloadTextFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function SettingsView() {
  const { state, actions } = useSecondBrain();
  const [includeBudgetInMd, setIncludeBudgetInMd] = useState(false);
  const [restoreText, setRestoreText] = useState('');
  const [restoreStatus, setRestoreStatus] = useState<string | null>(null);
  const [newFpTitle, setNewFpTitle] = useState('');
  const [newFpDate, setNewFpDate] = useState('');
  const [newFpDisplay, setNewFpDisplay] = useState('');

  const sortedGoals = [...state.goals].sort((a, b) => a.priority - b.priority);

  const moveGoal = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= sortedGoals.length) return;
    const ids = sortedGoals.map((g) => g.id);
    const [moved] = ids.splice(index, 1);
    if (!moved) return;
    ids.splice(target, 0, moved);
    actions.reorderGoals(ids);
  };

  const updateCapacityHours = (dayIndex: number, hours: number) => {
    const clampedMins = Math.max(0, Math.min(960, Math.round(hours * 60)));
    const next = [...state.settings.weekdayCapacitiesMinutes] as WeekdayCapacities;
    next[dayIndex] = clampedMins;
    actions.updateSettings({ weekdayCapacitiesMinutes: next });
  };

  const updateWeight = (key: keyof PlannerWeights, value: number) => {
    actions.updateSettings({
      plannerWeights: {
        ...state.settings.plannerWeights,
        [key]: value,
      },
    });
  };

  const handleExportJson = () => {
    const dateKey = getDublinParts(new Date()).dateKey;
    downloadTextFile(
      `second-brain-2027-${dateKey}.json`,
      actions.exportJson(),
      'application/json',
    );
  };

  const handleExportMarkdown = () => {
    const dateKey = getDublinParts(new Date()).dateKey;
    downloadTextFile(
      `second-brain-2027-${dateKey}.md`,
      actions.exportMarkdown({ includeBudget: includeBudgetInMd }),
      'text/markdown',
    );
  };

  const handleRestoreJson = (raw: string) => {
    if (!raw.trim()) return;
    const res = actions.restoreJson(raw);
    if (res.ok) {
      setRestoreStatus('Restored state from JSON successfully.');
      setRestoreText('');
    } else {
      setRestoreStatus(`Restore failed: ${res.error}`);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        handleRestoreJson(reader.result);
      }
    };
    reader.readAsText(file);
  };

  const handleAddFixedPoint = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFpTitle.trim()) return;
    actions.upsertFixedPoint({
      id: makeId('fp'),
      title: newFpTitle.trim(),
      dateKey: /^\d{4}-\d{2}-\d{2}$/.test(newFpDate) ? newFpDate : null,
      displayDate: newFpDisplay.trim() || newFpDate || 'TBD 2027',
      category: 'milestone',
      notes: '',
    });
    setNewFpTitle('');
    setNewFpDate('');
    setNewFpDisplay('');
  };

  return (
    <div className="mx-auto w-full max-w-4xl px-5 pb-16 pt-6 sm:px-8 lg:px-12 lg:pt-10">
      <header>
        <h1 className="font-title-display text-3xl text-text sm:text-4xl">Settings</h1>
        <p className="mt-1.5 text-sm text-muted">
          Goal priority, weekday capacity, auto-planner weights, layout, and full data backup.
        </p>
      </header>

      {/* 1. Today Layout & Midnight Cut */}
      <section aria-labelledby="settings-today-heading" className="mt-10 hairline-t pt-6">
        <h2 id="settings-today-heading" className="font-title-display text-lg text-text">
          Today &amp; Midnight Cut
        </h2>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm text-text">Today screen layout</p>
            <p className="text-xs text-muted">
              The live dashboard, the two-column Director&apos;s Desk, or the centered Title Card.
            </p>
          </div>
          <div
            role="group"
            aria-label="Today layout preference"
            className="inline-flex rounded-md bg-surface p-1"
          >
            {TODAY_LAYOUTS.map(({ value, label }) => (
              <button
                key={value}
                type="button"
                onClick={() => actions.updateSettings({ todayLayout: value })}
                aria-pressed={state.settings.todayLayout === value}
                className={`min-h-[44px] rounded px-3.5 text-xs transition-colors ${
                  state.settings.todayLayout === value
                    ? 'bg-raised text-text'
                    : 'text-muted hover:text-text'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {state.settings.todayLayout === 'dashboard' && <DashboardSettings />}

        <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
          <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-3 text-sm text-text">
            <input
              type="checkbox"
              checked={state.settings.midnightCutEnabled}
              onChange={(e) =>
                actions.updateSettings({ midnightCutEnabled: e.target.checked })
              }
              className="h-4 w-4 accent-ember"
            />
            <span>Play Midnight Cut at Europe/Dublin midnight (≤ 3s, skippable)</span>
          </label>

          <button
            type="button"
            onClick={triggerMidnightCutPreview}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-[rgba(255,214,160,0.24)] px-4 text-xs text-text transition-colors hover:border-ember"
          >
            <Moon className="h-3.5 w-3.5 text-ember" strokeWidth={1.5} />
            <span>Preview Midnight Cut</span>
          </button>
        </div>
      </section>

      <ConnectionsSection />

      {/* 2. 2027 Goals Priority Order */}
      <section aria-labelledby="settings-goals-heading" className="mt-10 hairline-t pt-6">
        <h2 id="settings-goals-heading" className="font-title-display text-lg text-text">
          2027 goals (in priority order)
        </h2>
        <p className="mt-1 text-xs text-muted">
          The auto-planner and Life Score follow this order.
        </p>

        <ol className="mt-4 divide-y divide-[rgba(243,236,228,0.08)]">
          {sortedGoals.map((goal, idx) => (
            <li
              key={goal.id}
              className="flex flex-wrap items-center justify-between gap-3 py-3.5"
            >
              <div className="flex min-w-0 flex-1 items-baseline gap-3">
                <span className="font-num text-xs text-ember">
                  {String(idx + 1).padStart(2, '0')}
                </span>
                <div className="min-w-0">
                  <p className="text-sm text-text">{goal.title}</p>
                  <p className="text-xs text-muted">
                    #{goal.shortTag} · {goal.evidence}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <label className="flex items-center gap-1.5 font-num text-xs text-muted">
                  <span>Target</span>
                  <input
                    type="number"
                    min={0}
                    max={40}
                    value={goal.weeklyTargetHours}
                    onChange={(e) =>
                      actions.upsertGoal({
                        ...goal,
                        weeklyTargetHours: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    aria-label={`Weekly target hours for ${goal.shortTag}`}
                    className="min-h-[40px] w-16 rounded border border-[rgba(255,214,160,0.21)] bg-surface px-2 text-center text-text focus:border-ember focus:outline-none"
                  />
                  <span>h/wk</span>
                </label>

                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => moveGoal(idx, -1)}
                  aria-label={`Move ${goal.shortTag} up`}
                  className="flex h-10 w-10 items-center justify-center rounded border border-[rgba(255,214,160,0.18)] text-muted hover:text-text disabled:opacity-30"
                >
                  <ArrowUp className="h-3.5 w-3.5" strokeWidth={1.5} />
                </button>
                <button
                  type="button"
                  disabled={idx === sortedGoals.length - 1}
                  onClick={() => moveGoal(idx, 1)}
                  aria-label={`Move ${goal.shortTag} down`}
                  className="flex h-10 w-10 items-center justify-center rounded border border-[rgba(255,214,160,0.18)] text-muted hover:text-text disabled:opacity-30"
                >
                  <ArrowDown className="h-3.5 w-3.5" strokeWidth={1.5} />
                </button>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* 3. Weekday Capacity */}
      <section aria-labelledby="settings-capacity-heading" className="mt-10 hairline-t pt-6">
        <h2 id="settings-capacity-heading" className="font-title-display text-lg text-text">
          Focused capacity per weekday (hours)
        </h2>
        <p className="mt-1 text-xs text-muted">
          Default: 6h weekdays, 8h Saturday &amp; Sunday. The auto-planner never exceeds 85% of this.
        </p>

        <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-7">
          {WEEKDAY_LABELS.map((label, idx) => {
            const mins = state.settings.weekdayCapacitiesMinutes[idx] ?? 360;
            const hrs = Number((mins / 60).toFixed(1));
            return (
              <div key={label} className="space-y-1.5">
                <label
                  htmlFor={`cap-${label}`}
                  className="block font-num text-xs text-muted"
                >
                  {label}
                </label>
                <input
                  id={`cap-${label}`}
                  type="number"
                  min={0}
                  max={16}
                  step={0.5}
                  value={hrs}
                  onChange={(e) =>
                    updateCapacityHours(idx, Number(e.target.value) || 0)
                  }
                  className="min-h-[44px] w-full rounded-md border border-[rgba(255,214,160,0.21)] bg-surface px-2.5 text-center font-num text-sm text-text focus:border-ember focus:outline-none"
                />
              </div>
            );
          })}
        </div>
      </section>

      {/* 4. Auto-Planner Weights */}
      <section aria-labelledby="settings-weights-heading" className="mt-10 hairline-t pt-6">
        <h2 id="settings-weights-heading" className="font-title-display text-lg text-text">
          Auto-planner weights
        </h2>
        <div className="mt-4 space-y-4">
          {WEIGHT_FIELDS.map(({ key, label }) => {
            const value = state.settings.plannerWeights[key];
            return (
              <div
                key={key}
                className="flex flex-wrap items-center justify-between gap-3"
              >
                <label htmlFor={`weight-${key}`} className="text-sm text-text">
                  {label}
                </label>
                <div className="flex items-center gap-3">
                  <input
                    id={`weight-${key}`}
                    type="range"
                    min={0}
                    max={10}
                    step={0.5}
                    value={value}
                    onChange={(e) => updateWeight(key, Number(e.target.value))}
                    className="w-40 accent-ember"
                  />
                  <span className="w-8 text-right font-num text-xs text-muted">
                    {value.toFixed(1)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 5. Chess Usernames & Agent Registry Link */}
      <section aria-labelledby="settings-integrations-heading" className="mt-10 hairline-t pt-6">
        <h2
          id="settings-integrations-heading"
          className="font-title-display text-lg text-text"
        >
          Chess &amp; Agents
        </h2>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="lichess-user" className="block text-xs text-muted">
              Lichess username
            </label>
            <input
              id="lichess-user"
              value={state.settings.lichessUsername}
              onChange={(e) =>
                actions.updateSettings({ lichessUsername: e.target.value })
              }
              placeholder="Optional"
              className="mt-1.5 min-h-[44px] w-full rounded-md border border-[rgba(255,214,160,0.21)] bg-surface px-3.5 text-sm text-text focus:border-ember focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="chesscom-user" className="block text-xs text-muted">
              Chess.com username
            </label>
            <input
              id="chesscom-user"
              value={state.settings.chessComUsername}
              onChange={(e) =>
                actions.updateSettings({ chessComUsername: e.target.value })
              }
              placeholder="Optional"
              className="mt-1.5 min-h-[44px] w-full rounded-md border border-[rgba(255,214,160,0.21)] bg-surface px-3.5 text-sm text-text focus:border-ember focus:outline-none"
            />
          </div>
        </div>

        <div className="mt-5">
          <Link
            href="/agents"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-[rgba(255,214,160,0.21)] px-4 text-sm text-text transition-colors hover:border-ember"
          >
            <Bot className="h-4 w-4 text-ember" strokeWidth={1.5} />
            <span>Open Agent Registry ({state.agents.length} agents)</span>
            <ExternalLink className="h-3.5 w-3.5 text-muted" strokeWidth={1.5} />
          </Link>
        </div>
      </section>

      {/* 6. Fixed Points */}
      <section aria-labelledby="settings-fp-heading" className="mt-10 hairline-t pt-6">
        <h2 id="settings-fp-heading" className="font-title-display text-lg text-text">
          Fixed points in 2027
        </h2>
        <ul className="mt-4 divide-y divide-[rgba(243,236,228,0.08)]">
          {state.fixedPoints.map((fp) => (
            <li
              key={fp.id}
              className="flex items-center justify-between gap-3 py-3 text-sm"
            >
              <div>
                <span className="text-text">{fp.title}</span>
                <span className="ml-2 font-num text-xs text-muted">
                  {fp.displayDate}
                </span>
              </div>
              <button
                type="button"
                onClick={() => actions.deleteFixedPoint(fp.id)}
                aria-label={`Delete fixed point ${fp.title}`}
                className="flex h-10 w-10 items-center justify-center rounded text-muted hover:bg-surface hover:text-text"
              >
                <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
              </button>
            </li>
          ))}
        </ul>

        <form
          onSubmit={handleAddFixedPoint}
          className="mt-4 grid grid-cols-1 gap-2 lg:grid-cols-[1fr_auto_auto_auto]"
        >
          <input
            value={newFpTitle}
            onChange={(e) => setNewFpTitle(e.target.value)}
            placeholder="Add fixed point..."
            aria-label="New fixed point title"
            className="min-h-[44px] rounded-md border border-[rgba(255,214,160,0.21)] bg-surface px-3 text-sm text-text placeholder:text-muted/90 focus:border-ember focus:outline-none"
          />
          <input
            type="date"
            value={newFpDate}
            onChange={(e) => setNewFpDate(e.target.value)}
            aria-label="Fixed point date"
            className="min-h-[44px] rounded-md border border-[rgba(255,214,160,0.21)] bg-surface px-3 font-num text-xs text-text focus:border-ember focus:outline-none"
          />
          <input
            value={newFpDisplay}
            onChange={(e) => setNewFpDisplay(e.target.value)}
            placeholder="Display label (opt)"
            aria-label="Fixed point display date"
            className="min-h-[44px] rounded-md border border-[rgba(255,214,160,0.21)] bg-surface px-3 text-xs text-text placeholder:text-muted/90 focus:border-ember focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-md border border-[rgba(255,214,160,0.24)] px-4 text-xs text-text hover:border-ember"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={1.6} />
            <span>Add</span>
          </button>
        </form>
      </section>

      <LaptopFileSection />

      {/* 7. Export & Restore */}
      <section aria-labelledby="settings-backup-heading" className="mt-10 hairline-t pt-6">
        <h2 id="settings-backup-heading" className="font-title-display text-lg text-text">
          Export &amp; restore
        </h2>
        <p className="mt-1 text-xs text-muted">
          Your entire workspace can be exported to JSON or Markdown and restored from JSON at any time.
        </p>

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-md bg-ember px-4 text-sm font-medium text-ink hover:opacity-90"
          >
            <Download className="h-4 w-4" strokeWidth={1.8} />
            <span>Export JSON</span>
          </button>

          <button
            type="button"
            onClick={handleExportMarkdown}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-[rgba(255,214,160,0.24)] px-4 text-sm text-text hover:border-ember"
          >
            <Download className="h-4 w-4" strokeWidth={1.5} />
            <span>Export Markdown</span>
          </button>

          <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 text-xs text-muted">
            <input
              type="checkbox"
              checked={includeBudgetInMd}
              onChange={(e) => setIncludeBudgetInMd(e.target.checked)}
              className="h-4 w-4 accent-ember"
            />
            <span>Include budget data in Markdown</span>
          </label>
        </div>

        <div className="mt-6 space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-md border border-[rgba(255,214,160,0.24)] px-4 text-xs text-text hover:border-ember">
              <Upload className="h-3.5 w-3.5" strokeWidth={1.5} />
              <span>Restore from JSON file</span>
              <input
                type="file"
                accept="application/json,.json"
                onChange={handleFileUpload}
                className="sr-only"
              />
            </label>
          </div>

          <textarea
            rows={3}
            value={restoreText}
            onChange={(e) => setRestoreText(e.target.value)}
            placeholder="Or paste exported JSON here to restore..."
            aria-label="Paste JSON snapshot to restore"
            className="w-full rounded-md border border-[rgba(255,214,160,0.21)] bg-surface p-3 font-num text-xs text-text placeholder:text-muted/90 focus:border-ember focus:outline-none"
          />
          {restoreText.trim().length > 0 && (
            <button
              type="button"
              onClick={() => handleRestoreJson(restoreText)}
              className="min-h-[44px] rounded-md border border-ember px-4 text-xs text-ember hover:bg-surface"
            >
              Restore pasted JSON
            </button>
          )}
          {restoreStatus && (
            <p className="text-xs text-ember" role="status">
              {restoreStatus}
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
