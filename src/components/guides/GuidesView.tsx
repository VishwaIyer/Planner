'use client';

import React, { useMemo, useState } from 'react';
import { ExternalLink, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { libraryUrl } from '@/lib/domain/library';
import type { Guide } from '@/lib/schemas';
import { makeId, useSecondBrain } from '@/lib/store/useSecondBrain';
import { DUBLIN_TZ } from '@/lib/domain/time';

function formatDublinTimestamp(iso: string | null): string {
  if (!iso) return 'Never opened';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Never opened';
  return new Intl.DateTimeFormat('en-IE', {
    timeZone: DUBLIN_TZ,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}

export function GuidesView() {
  const { state, actions } = useSecondBrain();
  const [query, setQuery] = useState('');
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);

  const [name, setName] = useState('');
  const [topic, setTopic] = useState('');
  const [tagsRaw, setTagsRaw] = useState('');
  const [driveUrl, setDriveUrl] = useState('');
  const [summary, setSummary] = useState('');

  const allTags = useMemo(() => {
    const uses = new Map<string, number>();
    for (const g of state.guides) {
      for (const t of g.tags) {
        if (t.trim()) uses.set(t.trim(), (uses.get(t.trim()) ?? 0) + 1);
      }
    }
    // With many tags, only the ones that group guides are worth a button. Search finds the rest.
    return [...uses.keys()]
      .filter((t) => uses.size <= 8 || (uses.get(t) ?? 0) > 1)
      .sort((a, b) => a.localeCompare(b));
  }, [state.guides]);

  const filteredGuides = useMemo(() => {
    const q = query.trim().toLowerCase();
    return state.guides
      .filter((g) => {
        if (selectedTag && !g.tags.includes(selectedTag)) return false;
        if (!q) return true;
        return (
          g.name.toLowerCase().includes(q) ||
          g.topic.toLowerCase().includes(q) ||
          g.summary.toLowerCase().includes(q) ||
          g.tags.some((t) => t.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        const aTime = a.lastOpenedAt ? new Date(a.lastOpenedAt).getTime() : 0;
        const bTime = b.lastOpenedAt ? new Date(b.lastOpenedAt).getTime() : 0;
        if (bTime !== aTime) return bTime - aTime;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
  }, [state.guides, query, selectedTag]);

  function openNewForm() {
    setEditingId(null);
    setName('');
    setTopic('');
    setTagsRaw('');
    setDriveUrl('');
    setSummary('');
    setShowForm(true);
  }

  function openEditForm(guide: Guide) {
    setEditingId(guide.id);
    setName(guide.name);
    setTopic(guide.topic);
    setTagsRaw(guide.tags.join(', '));
    setDriveUrl(guide.driveUrl);
    setSummary(guide.summary);
    setShowForm(true);
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    const existing = editingId ? state.guides.find((g) => g.id === editingId) : null;
    const tags = tagsRaw
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    actions.upsertGuide({
      id: existing?.id ?? makeId('guide'),
      name: name.trim(),
      topic: topic.trim(),
      tags,
      driveUrl: driveUrl.trim(),
      file: existing?.file ?? '',
      summary: summary.trim(),
      lastOpenedAt: existing?.lastOpenedAt ?? null,
      createdAt: existing?.createdAt ?? new Date().toISOString(),
    });
    setShowForm(false);
    setEditingId(null);
  }

  return (
    <div className="mx-auto w-full max-w-5xl px-5 py-8 lg:px-10 lg:py-12">
      <header className="flex flex-col gap-5 pb-8 hairline-b md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="font-title-wide text-[clamp(2rem,4vw,3.1rem)] leading-[1.06] text-text">
            Guides
          </h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted">
            Your reference documents, from this laptop’s library folder or Google Drive. Search, then open.
          </p>
        </div>

        <button
          type="button"
          onClick={openNewForm}
          className="inline-flex min-h-[44px] items-center gap-2 self-start bg-ember px-4 text-sm font-medium text-ink transition-opacity hover:opacity-90 md:self-auto"
        >
          <Plus className="h-4 w-4" />
          Add guide
        </button>
      </header>

      {/* Add / Edit Guide Form */}
      {showForm && (
        <form
          onSubmit={handleSave}
          className="mt-6 space-y-4 border-b border-[var(--hairline)] bg-surface p-6"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-title-display text-lg text-text">
              {editingId ? 'Edit guide' : 'Add guide'}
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
              <span className="text-muted">Guide name</span>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Spring Boot Production Checklist"
                className="min-h-[44px] w-full border border-[var(--hairline-strong)] bg-ink px-3 text-text placeholder:text-muted/90"
              />
            </label>
            <label className="block space-y-1.5 text-sm">
              <span className="text-muted">Topic</span>
              <input
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="e.g. Backend, PyTorch, System Design"
                className="min-h-[44px] w-full border border-[var(--hairline-strong)] bg-ink px-3 text-text placeholder:text-muted/90"
              />
            </label>
            <label className="block space-y-1.5 text-sm">
              <span className="text-muted">Tags (comma-separated)</span>
              <input
                type="text"
                value={tagsRaw}
                onChange={(e) => setTagsRaw(e.target.value)}
                placeholder="java, rag, deployment"
                className="min-h-[44px] w-full border border-[var(--hairline-strong)] bg-ink px-3 text-text placeholder:text-muted/90"
              />
            </label>
            <label className="block space-y-1.5 text-sm">
              <span className="text-muted">Google Drive link</span>
              <input
                type="url"
                value={driveUrl}
                onChange={(e) => setDriveUrl(e.target.value)}
                placeholder="https://drive.google.com/..."
                className="min-h-[44px] w-full border border-[var(--hairline-strong)] bg-ink px-3 text-text placeholder:text-muted/90"
              />
            </label>
          </div>
          <label className="block space-y-1.5 text-sm">
            <span className="text-muted">Summary / when to open</span>
            <textarea
              rows={2}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Short description for fast recall during search"
              className="w-full border border-[var(--hairline-strong)] bg-ink p-3 text-text placeholder:text-muted/90"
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
              {editingId ? 'Update guide' : 'Save guide'}
            </button>
          </div>
        </form>
      )}

      {/* Search & Tag Filter */}
      {state.guides.length > 0 && (
        <div className="mt-6 space-y-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search guides by name, topic, tag, or summary..."
              aria-label="Search guides"
              className="min-h-[44px] w-full border border-[var(--hairline-strong)] bg-surface pl-10 pr-4 text-sm text-text placeholder:text-muted/90"
            />
          </div>

          {allTags.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedTag(null)}
                className={`min-h-[44px] border-b px-2 text-xs transition-colors ${
                  selectedTag === null
                    ? 'border-ember text-text'
                    : 'border-transparent text-muted hover:text-text'
                }`}
              >
                All ({state.guides.length})
              </button>
              {allTags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setSelectedTag((cur) => (cur === tag ? null : tag))}
                  className={`min-h-[44px] border-b px-2 text-xs transition-colors ${
                    selectedTag === tag
                      ? 'border-ember text-text'
                      : 'border-transparent text-muted hover:text-text'
                  }`}
                >
                  #{tag}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Empty State or Library List */}
      {state.guides.length === 0 ? (
        <section className="mx-auto flex max-w-2xl flex-col py-20">
          <h2 className="font-title-display text-2xl text-text">Your guide library is empty</h2>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            Store your reference manuals, architecture notes, and Drive documents here for instant keyboard search.
          </p>
          <div className="mt-7">
            <button
              type="button"
              onClick={openNewForm}
              className="inline-flex min-h-[44px] items-center border-b border-ember pb-1 text-sm text-text hover:text-ember"
            >
              Add your first guide
            </button>
          </div>
        </section>
      ) : filteredGuides.length === 0 ? (
        <div className="py-16 text-sm text-muted">
          No guides match &ldquo;{query}&rdquo;.{' '}
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setSelectedTag(null);
            }}
            className="text-ember underline underline-offset-4"
          >
            Clear filter
          </button>
        </div>
      ) : (
        <ul className="mt-6 hairline-t">
          {filteredGuides.map((guide) => (
            <li
              key={guide.id}
              className="flex flex-col gap-4 py-5 hairline-b md:flex-row md:items-center md:justify-between"
            >
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <h3 className="font-title-display text-lg text-text">{guide.name}</h3>
                  {guide.topic && <span className="text-xs text-muted">{guide.topic}</span>}
                </div>
                {guide.summary && (
                  <p className="max-w-2xl text-sm text-muted">{guide.summary}</p>
                )}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
                  <span className="font-num">
                    Last opened: {formatDublinTimestamp(guide.lastOpenedAt)}
                  </span>
                  {guide.tags.length > 0 && (
                    <span className="flex flex-wrap gap-2">
                      {guide.tags.map((t) => (
                        <span key={t} className="text-text/70">
                          #{t}
                        </span>
                      ))}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                {libraryUrl(guide.file) && (
                  <a
                    href={libraryUrl(guide.file)!}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => actions.touchGuideOpened(guide.id)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 border border-[var(--hairline-strong)] px-3.5 text-sm text-text transition-colors hover:border-ember hover:text-ember"
                  >
                    Open
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                )}
                {guide.driveUrl ? (
                  <a
                    href={guide.driveUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => actions.touchGuideOpened(guide.id)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 border border-[var(--hairline-strong)] px-3.5 text-sm text-text transition-colors hover:border-ember hover:text-ember"
                  >
                    Open in Drive
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                ) : libraryUrl(guide.file) ? null : (
                  <button
                    type="button"
                    onClick={() => actions.touchGuideOpened(guide.id)}
                    className="inline-flex min-h-[44px] items-center border border-[var(--hairline)] px-3.5 text-xs text-muted hover:text-text"
                  >
                    Mark opened
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => openEditForm(guide)}
                  aria-label={`Edit ${guide.name}`}
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-muted hover:text-text"
                >
                  <Pencil className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => actions.deleteGuide(guide.id)}
                  aria-label={`Delete ${guide.name}`}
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
  );
}
