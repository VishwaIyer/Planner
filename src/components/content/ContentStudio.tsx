'use client';

import React, { useMemo, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import {
  Calendar as CalendarIcon,
  Columns3,
  ExternalLink,
  Link2,
  Plus,
  Scissors,
  Trash2,
  X,
  ChevronLeft,
  ChevronRight,
  Check,
} from 'lucide-react';
import { AccountCard } from '@/components/dashboard/ContentCards';
import { useSecondBrain, makeId } from '@/lib/store/useSecondBrain';
import type { ContentItem, ContentStage } from '@/lib/schemas';
import { getDublinParts } from '@/lib/domain/time';

const STAGES: { key: ContentStage; label: string }[] = [
  { key: 'idea', label: 'Idea' },
  { key: 'script', label: 'Script' },
  { key: 'shoot', label: 'Shoot' },
  { key: 'edit', label: 'Edit' },
  { key: 'scheduled', label: 'Scheduled' },
  { key: 'published', label: 'Published' },
];

const FORMATS: { value: ContentItem['format']; label: string }[] = [
  { value: 'long_video', label: 'Long video' },
  { value: 'short_reel', label: 'Short / Reel' },
  { value: 'post', label: 'Post' },
  { value: 'thread', label: 'Thread' },
  { value: 'article', label: 'Article' },
  { value: 'case_study', label: 'Case study' },
];

const PLATFORM_OPTIONS = ['YouTube', 'Instagram', 'LinkedIn', 'X', 'TikTok', 'Blog'];

const WEEKDAYS_MON = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function buildMonthGrid(year: number, month: number): Array<{ dateKey: string | null; day: number | null }> {
  const firstDayUtc = new Date(Date.UTC(year, month - 1, 1));
  const startOffset = (firstDayUtc.getUTCDay() + 6) % 7; // Monday = 0
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const cells: Array<{ dateKey: string | null; day: number | null }> = [];
  for (let i = 0; i < startOffset; i++) {
    cells.push({ dateKey: null, day: null });
  }
  for (let d = 1; d <= daysInMonth; d++) {
    const key = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    cells.push({ dateKey: key, day: d });
  }
  while (cells.length % 7 !== 0) {
    cells.push({ dateKey: null, day: null });
  }
  return cells;
}

function createDraftContent(stage: ContentStage = 'idea', publishDateKey: string | null = null): ContentItem {
  const now = new Date().toISOString();
  return {
    id: makeId('content'),
    title: '',
    pillar: 'tech',
    stage,
    hook: '',
    format: 'short_reel',
    platforms: ['Instagram'],
    script: '',
    shotList: '',
    driveUrl: '',
    publishDateKey,
    result: '',
    parentContentId: null,
    createdAt: now,
    updatedAt: now,
  };
}

export function ContentStudio() {
  const { state, actions } = useSecondBrain();
  const dublinToday = useMemo(() => getDublinParts(), []);

  const [view, setView] = useState<'pipeline' | 'calendar'>('pipeline');
  const [pillarFilter, setPillarFilter] = useState<'all' | 'tech' | 'lifestyle'>('all');
  const [calYear, setCalYear] = useState(dublinToday.year);
  const [calMonth, setCalMonth] = useState(dublinToday.month);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [draft, setDraft] = useState<ContentItem>(() => createDraftContent());
  const [isNew, setIsNew] = useState(true);
  const [cutCount, setCutCount] = useState(3);
  const [cutFeedback, setCutFeedback] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  const filteredItems = useMemo(() => {
    return state.contentItems.filter((item) => {
      if (pillarFilter !== 'all' && item.pillar !== pillarFilter) return false;
      return true;
    });
  }, [state.contentItems, pillarFilter]);

  const itemsByStage = useMemo(() => {
    const map: Record<ContentStage, ContentItem[]> = {
      idea: [],
      script: [],
      shoot: [],
      edit: [],
      scheduled: [],
      published: [],
    };
    for (const item of filteredItems) {
      map[item.stage].push(item);
    }
    return map;
  }, [filteredItems]);

  const itemsByDate = useMemo(() => {
    const map = new Map<string, ContentItem[]>();
    for (const item of filteredItems) {
      if (!item.publishDateKey) continue;
      const list = map.get(item.publishDateKey) ?? [];
      list.push(item);
      map.set(item.publishDateKey, list);
    }
    return map;
  }, [filteredItems]);

  const calendarCells = useMemo(() => buildMonthGrid(calYear, calMonth), [calYear, calMonth]);
  const monthLabel = useMemo(() => {
    return new Intl.DateTimeFormat('en-IE', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
      new Date(Date.UTC(calYear, calMonth - 1, 1))
    );
  }, [calYear, calMonth]);

  const drawerBacklinks = useMemo(() => {
    if (isNew) return [];
    return state.backlinks.filter(
      (b) =>
        (b.fromType === 'content' && b.fromId === draft.id) ||
        (b.toType === 'content' && b.toId === draft.id)
    );
  }, [state.backlinks, draft.id, isNew]);

  function openNew(stage: ContentStage = 'idea', publishDateKey: string | null = null) {
    setDraft(createDraftContent(stage, publishDateKey));
    setIsNew(true);
    setCutFeedback(null);
    setValidationError(null);
    setDrawerOpen(true);
  }

  function openExisting(item: ContentItem) {
    setDraft({ ...item });
    setIsNew(false);
    setCutFeedback(null);
    setValidationError(null);
    setDrawerOpen(true);
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.title.trim()) {
      setValidationError('Give this piece a working title before saving.');
      return;
    }
    const now = new Date().toISOString();
    actions.upsertContentItem({
      ...draft,
      title: draft.title.trim(),
      publishDateKey: draft.publishDateKey || null,
      updatedAt: now,
    });
    setDrawerOpen(false);
  }

  function handleMakeCuts(item: ContentItem) {
    // Save first if editing inside drawer
    if (drawerOpen && !isNew) {
      actions.upsertContentItem({
        ...item,
        title: item.title.trim() || item.title,
        updatedAt: new Date().toISOString(),
      });
    }
    const created = actions.makeContentCuts(item.id, cutCount);
    setCutFeedback(`Created ${created.length} short-form cut tasks in the Task Pool.`);
  }

  function togglePlatform(platform: string) {
    setDraft((prev) => {
      const exists = prev.platforms.includes(platform);
      return {
        ...prev,
        platforms: exists
          ? prev.platforms.filter((p) => p !== platform)
          : [...prev.platforms, platform],
      };
    });
  }

  function stepStage(item: ContentItem, direction: -1 | 1) {
    const idx = STAGES.findIndex((s) => s.key === item.stage);
    const nextIdx = idx + direction;
    if (nextIdx < 0 || nextIdx >= STAGES.length) return;
    const nextStage = STAGES[nextIdx];
    if (!nextStage) return;
    actions.upsertContentItem({
      ...item,
      stage: nextStage.key,
      updatedAt: new Date().toISOString(),
    });
  }

  function shiftMonth(delta: number) {
    const d = new Date(Date.UTC(calYear, calMonth - 1 + delta, 1));
    setCalYear(d.getUTCFullYear());
    setCalMonth(d.getUTCMonth() + 1);
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-8 sm:py-12">
      {/* Header */}
      <header className="flex flex-col gap-6 pb-8 hairline-b sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-title-wide text-3xl sm:text-4xl text-text">Content studio</h1>
          <p className="mt-2 max-w-xl text-sm text-muted">
            Tech and lifestyle pipeline from Idea to Published. Turn any long piece into short-form cuts in one click.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Pillar filter */}
          <div className="inline-flex border border-[var(--hairline)] bg-surface" role="group" aria-label="Filter by pillar">
            {(['all', 'tech', 'lifestyle'] as const).map((pillar) => {
              const active = pillarFilter === pillar;
              return (
                <button
                  key={pillar}
                  type="button"
                  onClick={() => setPillarFilter(pillar)}
                  className={`min-h-[44px] px-3.5 text-sm capitalize transition-colors ${
                    active ? 'bg-raised text-ember' : 'text-muted hover:text-text'
                  }`}
                >
                  {pillar}
                </button>
              );
            })}
          </div>

          {/* View toggle */}
          <div className="inline-flex border border-[var(--hairline)] bg-surface" role="group" aria-label="Switch view">
            <button
              type="button"
              onClick={() => setView('pipeline')}
              className={`inline-flex min-h-[44px] items-center gap-2 px-3.5 text-sm transition-colors ${
                view === 'pipeline' ? 'bg-raised text-text' : 'text-muted hover:text-text'
              }`}
            >
              <Columns3 className="h-4 w-4" aria-hidden="true" />
              Pipeline
            </button>
            <button
              type="button"
              onClick={() => setView('calendar')}
              className={`inline-flex min-h-[44px] items-center gap-2 px-3.5 text-sm transition-colors ${
                view === 'calendar' ? 'bg-raised text-text' : 'text-muted hover:text-text'
              }`}
            >
              <CalendarIcon className="h-4 w-4" aria-hidden="true" />
              Calendar
            </button>
          </div>

          <button
            type="button"
            onClick={() => openNew('idea')}
            className="inline-flex min-h-[44px] items-center gap-2 bg-ember px-4 text-sm font-medium text-ink transition-opacity hover:opacity-90"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            New piece
          </button>
        </div>
      </header>

      <div className="mt-8 grid grid-cols-1 gap-4 xl:grid-cols-3">
        <AccountCard account="vagabond" onContentPage />
        <AccountCard account="chess" onContentPage />
        <AccountCard account="vishi" onContentPage />
      </div>

      {/* Empty state */}
      {state.contentItems.length === 0 ? (
        <section className="py-16">
          <h2 className="font-title-display text-xl text-text">Your studio is empty</h2>
          <p className="mt-2 max-w-md text-sm text-muted">
            Capture tech explainers, MSc AI projects, or Cork lifestyle pieces here. Finished course tasks, implemented papers, and won clients can also send ideas straight into this pipeline.
          </p>
          <button
            type="button"
            onClick={() => openNew('idea')}
            className="mt-6 inline-flex min-h-[44px] items-center gap-2 border border-ember px-4 text-sm text-ember transition-colors hover:bg-ember hover:text-ink"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add your first idea
          </button>
        </section>
      ) : view === 'pipeline' ? (
        /* Pipeline View */
        <section className="mt-8 overflow-x-auto pb-6" aria-label="Content pipeline">
          <div className="grid min-w-[960px] grid-cols-6 gap-6">
            {STAGES.map((stage) => {
              const items = itemsByStage[stage.key];
              return (
                <div key={stage.key} className="flex flex-col">
                  <div className="flex items-baseline justify-between pb-3 hairline-b">
                    <h2 className="text-sm font-medium text-text">{stage.label}</h2>
                    <div className="flex items-center gap-2">
                      <span className="font-num text-xs text-muted">{items.length}</span>
                      <button
                        type="button"
                        onClick={() => openNew(stage.key)}
                        aria-label={`Add piece to ${stage.label}`}
                        className="inline-flex h-8 w-8 items-center justify-center text-muted hover:text-text"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-col divide-y divide-[var(--hairline)]">
                    {items.length === 0 ? (
                      <p className="py-6 text-xs text-muted/90">Nothing in {stage.label.toLowerCase()}.</p>
                    ) : (
                      items.map((item) => {
                        const stageIdx = STAGES.findIndex((s) => s.key === item.stage);
                        return (
                          <article key={item.id} className="group py-3.5">
                            <button
                              type="button"
                              onClick={() => openExisting(item)}
                              className="w-full text-left focus-visible:outline-ember"
                            >
                              <div className="flex items-center justify-between gap-2 text-xs text-muted">
                                <span className="capitalize">{item.pillar}</span>
                                {item.publishDateKey && (
                                  <span
                                    className={`font-num ${
                                      item.publishDateKey === dublinToday.dateKey ? 'text-ember' : ''
                                    }`}
                                  >
                                    {item.publishDateKey}
                                  </span>
                                )}
                              </div>
                              <h3 className="mt-1 text-sm font-medium text-text group-hover:text-ember transition-colors">
                                {item.title}
                              </h3>
                              {item.hook && (
                                <p className="mt-1 line-clamp-2 text-xs text-muted">{item.hook}</p>
                              )}
                              <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted/90">
                                <span>{FORMATS.find((f) => f.value === item.format)?.label ?? item.format}</span>
                                {item.platforms.length > 0 && (
                                  <span>· {item.platforms.join(', ')}</span>
                                )}
                              </div>
                            </button>

                            <div className="mt-2.5 flex items-center justify-between gap-1">
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={stageIdx <= 0}
                                  onClick={() => stepStage(item, -1)}
                                  aria-label={`Move ${item.title} to previous stage`}
                                  className="inline-flex h-8 w-8 items-center justify-center text-muted hover:text-text disabled:opacity-25"
                                >
                                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  disabled={stageIdx >= STAGES.length - 1}
                                  onClick={() => stepStage(item, 1)}
                                  aria-label={`Move ${item.title} to next stage`}
                                  className="inline-flex h-8 w-8 items-center justify-center text-muted hover:text-text disabled:opacity-25"
                                >
                                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                                </button>
                              </div>

                              {item.format === 'long_video' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const created = actions.makeContentCuts(item.id, 3);
                                    setCutFeedback(`Created ${created.length} cut tasks for "${item.title}".`);
                                  }}
                                  className="inline-flex min-h-[32px] items-center gap-1 px-2 text-xs text-muted hover:text-ember transition-colors"
                                  title="Turn long piece into 3 short-form cut tasks"
                                >
                                  <Scissors className="h-3.5 w-3.5" aria-hidden="true" />
                                  Make cuts
                                </button>
                              )}
                            </div>
                          </article>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          {cutFeedback && (
            <div className="mt-4 flex items-center justify-between border border-ember-dim bg-surface px-4 py-3 text-sm text-text">
              <span>{cutFeedback}</span>
              <button
                type="button"
                onClick={() => setCutFeedback(null)}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-muted hover:text-text"
                aria-label="Dismiss notification"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}
        </section>
      ) : (
        /* Calendar View */
        <section className="mt-8" aria-label="Publishing calendar">
          <div className="flex items-center justify-between pb-4">
            <h2 className="font-title-display text-xl text-text">{monthLabel}</h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => shiftMonth(-1)}
                aria-label="Previous month"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center border border-[var(--hairline)] bg-surface text-muted hover:text-text"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setCalYear(dublinToday.year);
                  setCalMonth(dublinToday.month);
                }}
                className="min-h-[44px] border border-[var(--hairline)] bg-surface px-3 text-xs text-muted hover:text-text"
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => shiftMonth(1)}
                aria-label="Next month"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center border border-[var(--hairline)] bg-surface text-muted hover:text-text"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 border-t border-l border-[var(--hairline)]">
            {WEEKDAYS_MON.map((day) => (
              <div
                key={day}
                className="border-r border-b border-[var(--hairline)] bg-surface px-2 py-2 text-xs text-muted"
              >
                {day}
              </div>
            ))}
            {calendarCells.map((cell, idx) => {
              const dayItems = cell.dateKey ? (itemsByDate.get(cell.dateKey) ?? []) : [];
              const isToday = cell.dateKey === dublinToday.dateKey;
              return (
                <div
                  key={idx}
                  className={`min-h-[112px] border-r border-b border-[var(--hairline)] p-2 ${
                    cell.dateKey ? 'bg-ink' : 'bg-surface/40'
                  }`}
                >
                  {cell.dateKey && (
                    <>
                      <div className="flex items-center justify-between">
                        <span
                          className={`font-num text-xs ${
                            isToday ? 'font-semibold text-ember' : 'text-muted'
                          }`}
                        >
                          {cell.day}
                        </span>
                        <button
                          type="button"
                          onClick={() => openNew('scheduled', cell.dateKey)}
                          aria-label={`Schedule piece for ${cell.dateKey}`}
                          className="inline-flex h-6 w-6 items-center justify-center text-muted/90 hover:text-text"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                      <div className="mt-1.5 flex flex-col gap-1">
                        {dayItems.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => openExisting(item)}
                            className="w-full truncate border-l-2 border-ember-dim bg-surface px-2 py-1 text-left text-xs text-text hover:border-ember"
                          >
                            {item.title}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Editor Drawer */}
      <Dialog.Root open={drawerOpen} onOpenChange={setDrawerOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-black/70" />
          <Dialog.Content className="fixed inset-y-0 right-0 z-50 flex w-full max-w-xl flex-col bg-surface hairline-l focus:outline-none">
            <div className="flex items-center justify-between px-6 py-4 hairline-b">
              <Dialog.Title className="font-title-display text-lg text-text">
                {isNew ? 'New content piece' : 'Edit content piece'}
              </Dialog.Title>
              <Dialog.Close asChild>
                <button
                  type="button"
                  aria-label="Close editor"
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-muted hover:text-text"
                >
                  <X className="h-5 w-5" />
                </button>
              </Dialog.Close>
            </div>

            <form onSubmit={handleSave} className="flex flex-1 flex-col overflow-y-auto px-6 py-6 gap-5">
              {validationError && (
                <p className="border border-ember px-3 py-2 text-sm text-ember" role="alert">
                  {validationError}
                </p>
              )}

              <div>
                <label htmlFor="content-title" className="block text-xs text-muted">
                  Title
                </label>
                <input
                  id="content-title"
                  type="text"
                  value={draft.title}
                  onChange={(e) => {
                    setDraft({ ...draft, title: e.target.value });
                    if (validationError) setValidationError(null);
                  }}
                  placeholder="How I built an offline-first Second Brain in 2027"
                  className="mt-1.5 min-h-[44px] w-full border border-[var(--hairline)] bg-ink px-3 text-sm text-text placeholder:text-muted/90"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="content-pillar" className="block text-xs text-muted">
                    Pillar
                  </label>
                  <select
                    id="content-pillar"
                    value={draft.pillar}
                    onChange={(e) => setDraft({ ...draft, pillar: e.target.value as 'tech' | 'lifestyle' })}
                    className="mt-1.5 min-h-[44px] w-full border border-[var(--hairline)] bg-ink px-3 text-sm text-text"
                  >
                    <option value="tech">Tech</option>
                    <option value="lifestyle">Lifestyle</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="content-stage" className="block text-xs text-muted">
                    Stage
                  </label>
                  <select
                    id="content-stage"
                    value={draft.stage}
                    onChange={(e) => setDraft({ ...draft, stage: e.target.value as ContentStage })}
                    className="mt-1.5 min-h-[44px] w-full border border-[var(--hairline)] bg-ink px-3 text-sm text-text"
                  >
                    {STAGES.map((s) => (
                      <option key={s.key} value={s.key}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="content-format" className="block text-xs text-muted">
                    Format
                  </label>
                  <select
                    id="content-format"
                    value={draft.format}
                    onChange={(e) =>
                      setDraft({ ...draft, format: e.target.value as ContentItem['format'] })
                    }
                    className="mt-1.5 min-h-[44px] w-full border border-[var(--hairline)] bg-ink px-3 text-sm text-text"
                  >
                    {FORMATS.map((f) => (
                      <option key={f.value} value={f.value}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <span className="block text-xs text-muted">Platforms</span>
                <div className="mt-2 flex flex-wrap gap-2">
                  {PLATFORM_OPTIONS.map((p) => {
                    const selected = draft.platforms.includes(p);
                    return (
                      <button
                        key={p}
                        type="button"
                        onClick={() => togglePlatform(p)}
                        className={`inline-flex min-h-[44px] items-center gap-1.5 border px-3 text-xs transition-colors ${
                          selected
                            ? 'border-ember bg-raised text-text'
                            : 'border-[var(--hairline)] bg-ink text-muted hover:text-text'
                        }`}
                      >
                        {selected && <Check className="h-3.5 w-3.5 text-ember" aria-hidden="true" />}
                        {p}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label htmlFor="content-hook" className="block text-xs text-muted">
                  Hook
                </label>
                <input
                  id="content-hook"
                  type="text"
                  value={draft.hook}
                  onChange={(e) => setDraft({ ...draft, hook: e.target.value })}
                  placeholder="First 3 seconds or opening line"
                  className="mt-1.5 min-h-[44px] w-full border border-[var(--hairline)] bg-ink px-3 text-sm text-text placeholder:text-muted/90"
                />
              </div>

              <div>
                <label htmlFor="content-script" className="block text-xs text-muted">
                  Script
                </label>
                <textarea
                  id="content-script"
                  rows={5}
                  value={draft.script}
                  onChange={(e) => setDraft({ ...draft, script: e.target.value })}
                  placeholder="Outline, beats, or full spoken script..."
                  className="mt-1.5 w-full border border-[var(--hairline)] bg-ink p-3 text-sm text-text placeholder:text-muted/90"
                />
              </div>

              <div>
                <label htmlFor="content-shotlist" className="block text-xs text-muted">
                  Shot list
                </label>
                <textarea
                  id="content-shotlist"
                  rows={3}
                  value={draft.shotList}
                  onChange={(e) => setDraft({ ...draft, shotList: e.target.value })}
                  placeholder="A-roll desk, B-roll screen capture, Cork walk..."
                  className="mt-1.5 w-full border border-[var(--hairline)] bg-ink p-3 text-sm text-text placeholder:text-muted/90"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="content-drive" className="block text-xs text-muted">
                    Google Drive link
                  </label>
                  <div className="mt-1.5 flex items-center gap-2">
                    <input
                      id="content-drive"
                      type="url"
                      value={draft.driveUrl}
                      onChange={(e) => setDraft({ ...draft, driveUrl: e.target.value })}
                      placeholder="https://drive.google.com/..."
                      className="min-h-[44px] w-full border border-[var(--hairline)] bg-ink px-3 text-sm text-text placeholder:text-muted/90"
                    />
                    {draft.driveUrl && (
                      <a
                        href={draft.driveUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="Open Drive link"
                        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center border border-[var(--hairline)] text-muted hover:text-text"
                      >
                        <ExternalLink className="h-4 w-4" />
                      </a>
                    )}
                  </div>
                </div>

                <div>
                  <label htmlFor="content-publish-date" className="block text-xs text-muted">
                    Publish date
                  </label>
                  <input
                    id="content-publish-date"
                    type="date"
                    value={draft.publishDateKey ?? ''}
                    onChange={(e) => setDraft({ ...draft, publishDateKey: e.target.value || null })}
                    className="mt-1.5 min-h-[44px] w-full border border-[var(--hairline)] bg-ink px-3 font-num text-sm text-text"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="content-result" className="block text-xs text-muted">
                  Result / retrospective
                </label>
                <input
                  id="content-result"
                  type="text"
                  value={draft.result}
                  onChange={(e) => setDraft({ ...draft, result: e.target.value })}
                  placeholder="Views, saves, inbound DMs, what worked"
                  className="mt-1.5 min-h-[44px] w-full border border-[var(--hairline)] bg-ink px-3 text-sm text-text placeholder:text-muted/90"
                />
              </div>

              {/* Make cuts section for saved pieces */}
              {!isNew && (
                <div className="pt-4 hairline-t">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-medium text-text">Make short-form cuts</p>
                      <p className="text-xs text-muted">
                        Generates child edit tasks in your Task Pool linked back to this piece.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        aria-label="Number of cuts"
                        value={cutCount}
                        onChange={(e) => setCutCount(Number(e.target.value))}
                        className="min-h-[44px] border border-[var(--hairline)] bg-ink px-2 font-num text-sm text-text"
                      >
                        <option value={2}>2 cuts</option>
                        <option value={3}>3 cuts</option>
                        <option value={5}>5 cuts</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => handleMakeCuts(draft)}
                        className="inline-flex min-h-[44px] items-center gap-2 border border-ember px-3.5 text-sm text-ember hover:bg-ember hover:text-ink transition-colors"
                      >
                        <Scissors className="h-4 w-4" aria-hidden="true" />
                        Make cuts
                      </button>
                    </div>
                  </div>
                  {cutFeedback && <p className="mt-2 text-xs text-ember">{cutFeedback}</p>}
                </div>
              )}

              {/* Backlinks */}
              {drawerBacklinks.length > 0 && (
                <div className="pt-4 hairline-t">
                  <p className="flex items-center gap-1.5 text-xs text-muted">
                    <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Backlinks ({drawerBacklinks.length})
                  </p>
                  <ul className="mt-2 divide-y divide-[var(--hairline)]">
                    {drawerBacklinks.map((bl) => {
                      const isSource = bl.fromType === 'content' && bl.fromId === draft.id;
                      return (
                        <li key={bl.id} className="flex items-center justify-between py-2 text-xs">
                          <span className="text-text">{isSource ? bl.toTitle : bl.fromTitle}</span>
                          <span className="text-muted">{bl.relation.replace(/_/g, ' ')}</span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              {/* Footer actions */}
              <div className="mt-auto flex items-center justify-between gap-3 pt-6 hairline-t">
                {!isNew ? (
                  <button
                    type="button"
                    onClick={() => {
                      actions.deleteContentItem(draft.id);
                      setDrawerOpen(false);
                    }}
                    className="inline-flex min-h-[44px] items-center gap-1.5 px-3 text-sm text-muted hover:text-ember"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    Delete
                  </button>
                ) : (
                  <span />
                )}
                <div className="flex items-center gap-2">
                  <Dialog.Close asChild>
                    <button
                      type="button"
                      className="min-h-[44px] border border-[var(--hairline)] px-4 text-sm text-muted hover:text-text"
                    >
                      Cancel
                    </button>
                  </Dialog.Close>
                  <button
                    type="submit"
                    className="min-h-[44px] bg-ember px-5 text-sm font-medium text-ink hover:opacity-90"
                  >
                    Save piece
                  </button>
                </div>
              </div>
            </form>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
