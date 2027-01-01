'use client';

import React, { useMemo, useState } from 'react';
import {
  Check,
  Clock,
  ExternalLink,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { Paper, PaperStage } from '@/lib/schemas';
import { makeId, useSecondBrain } from '@/lib/store/useSecondBrain';
import { getDublinParts } from '@/lib/domain/time';
import { PaperWriterTab } from './PaperWriterTab';

const READING_STAGES: Array<{ key: PaperStage; label: string }> = [
  { key: 'to_read', label: 'To read' },
  { key: 'skimming', label: 'Skimming' },
  { key: 'reading', label: 'Reading' },
  { key: 'understood', label: 'Understood' },
  { key: 'implemented', label: 'Implemented' },
];

const FIVE_LINE_FIELDS: Array<{
  key: keyof Paper['fiveLineNote'];
  label: string;
  placeholder: string;
}> = [
  {
    key: 'problem',
    label: '1. Problem',
    placeholder: 'What specific problem or gap does this paper tackle?',
  },
  {
    key: 'idea',
    label: '2. Core idea',
    placeholder: 'What is the key mechanism, architecture, or insight?',
  },
  {
    key: 'evidence',
    label: '3. Evidence',
    placeholder: 'What benchmarks, ablations, or results back it up?',
  },
  {
    key: 'weakness',
    label: '4. Weakness',
    placeholder: 'Where does it break, overfit, or rely on fragile assumptions?',
  },
  {
    key: 'howToUse',
    label: '5. How I could use it',
    placeholder: 'Where does this plug into my MSc, job portfolio, or consulting work?',
  },
];

function addDaysToDateKey(dateKey: string, days: number): string {
  const [y, m, d] = dateKey.split('-').map(Number) as [number, number, number];
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(
    dt.getUTCDate()
  ).padStart(2, '0')}`;
}

function buildRecallSchedule(baseDateKey: string) {
  return {
    day3: addDaysToDateKey(baseDateKey, 3),
    day14: addDaysToDateKey(baseDateKey, 14),
    day45: addDaysToDateKey(baseDateKey, 45),
  };
}

interface FetchedPaperMeta {
  title?: string;
  authors?: string[];
  abstract?: string;
  year?: number | null;
  venue?: string;
  arxivId?: string;
  doi?: string;
  url?: string;
}

export function PapersView() {
  const { state, actions } = useSecondBrain();
  const [activeTab, setActiveTab] = useState<'tracker' | 'writer'>('tracker');
  const [stageFilter, setStageFilter] = useState<PaperStage | 'all'>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  // Add paper / metadata fetch state
  const [lookupInput, setLookupInput] = useState('');
  const [fetching, setFetching] = useState(false);
  const [fetchHint, setFetchHint] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [authorsRaw, setAuthorsRaw] = useState('');
  const [yearRaw, setYearRaw] = useState('');
  const [venue, setVenue] = useState('');
  const [arxivId, setArxivId] = useState('');
  const [doi, setDoi] = useState('');
  const [url, setUrl] = useState('');
  const [abstract, setAbstract] = useState('');

  const todayKey = useMemo(() => getDublinParts().dateKey, []);

  const readingPapers = useMemo(
    () => state.papers.filter((p) => p.sourceType !== 'draft'),
    [state.papers]
  );

  const filteredPapers = useMemo(() => {
    if (stageFilter === 'all') return readingPapers;
    return readingPapers.filter((p) => p.stage === stageFilter);
  }, [readingPapers, stageFilter]);

  const activePaper = useMemo(() => {
    if (selectedId) {
      return readingPapers.find((p) => p.id === selectedId) ?? filteredPapers[0] ?? null;
    }
    return filteredPapers[0] ?? null;
  }, [readingPapers, filteredPapers, selectedId]);

  // 3/14/45-day recall queue: papers with an uncompleted recall date <= todayKey
  const recallQueue = useMemo(() => {
    const items: Array<{
      paper: Paper;
      slot: 'day3' | 'day14' | 'day45';
      label: string;
      dueDateKey: string;
    }> = [];
    for (const p of readingPapers) {
      const slots: Array<{ key: 'day3' | 'day14' | 'day45'; label: string }> = [
        { key: 'day3', label: 'Day 3' },
        { key: 'day14', label: 'Day 14' },
        { key: 'day45', label: 'Day 45' },
      ];
      for (const s of slots) {
        const due = p.recallSchedule[s.key];
        if (due && !p.recallCompleted[s.key] && due <= todayKey) {
          items.push({ paper: p, slot: s.key, label: s.label, dueDateKey: due });
        }
      }
    }
    return items.sort((a, b) => a.dueDateKey.localeCompare(b.dueDateKey));
  }, [readingPapers, todayKey]);

  function flash(msg: string) {
    setStatusNotice(msg);
    setTimeout(() => setStatusNotice((cur) => (cur === msg ? null : cur)), 3500);
  }

  async function handleFetchMetadata() {
    const q = lookupInput.trim();
    if (!q) return;
    setFetching(true);
    setFetchHint(null);
    try {
      let res = await fetch('/api/metadata/paper', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: q, input: q }),
      });
      if (res.status === 405) {
        res = await fetch(`/api/metadata/paper?q=${encodeURIComponent(q)}`);
      }
      if (!res.ok) {
        throw new Error(`Lookup returned ${res.status}`);
      }
      const raw = (await res.json()) as FetchedPaperMeta & { data?: FetchedPaperMeta };
      const data = raw.data ?? raw;
      if (data.title) setTitle(data.title);
      if (Array.isArray(data.authors) && data.authors.length > 0) {
        setAuthorsRaw(data.authors.join(', '));
      }
      if (data.year) setYearRaw(String(data.year));
      if (data.venue) setVenue(data.venue);
      if (data.arxivId) setArxivId(data.arxivId);
      if (data.doi) setDoi(data.doi);
      if (data.url) setUrl(data.url);
      if (data.abstract) setAbstract(data.abstract);
      setFetchHint('Metadata fetched. Review and save below.');
    } catch {
      // Graceful manual fallback: detect arXiv ID, DOI, or URL locally
      if (/^\d{4}\.\d{4,5}(v\d+)?$/i.test(q)) {
        setArxivId(q);
        setUrl(`https://arxiv.org/abs/${q}`);
      } else if (/^10\.\d{4,9}\//i.test(q)) {
        setDoi(q);
        setUrl(`https://doi.org/${q}`);
      } else if (/^https?:\/\//i.test(q)) {
        setUrl(q);
      }
      setFetchHint(
        'Could not reach metadata service — identifier pre-filled for manual entry.'
      );
    } finally {
      setFetching(false);
    }
  }

  function handleSavePaper(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    const now = new Date().toISOString();
    const paper: Paper = {
      id: makeId('paper'),
      title: title.trim(),
      authors: authorsRaw
        .split(',')
        .map((a) => a.trim())
        .filter(Boolean),
      year: yearRaw.trim() ? parseInt(yearRaw, 10) || null : null,
      venue: venue.trim(),
      sourceType: 'reading',
      arxivId: arxivId.trim(),
      doi: doi.trim(),
      url: url.trim(),
      abstract: abstract.trim(),
      stage: 'to_read',
      fiveLineNote: {
        problem: '',
        idea: '',
        evidence: '',
        weakness: '',
        howToUse: '',
      },
      recallSchedule: buildRecallSchedule(todayKey),
      recallCompleted: { day3: false, day14: false, day45: false },
      draftNotes: '',
      tags: [],
      createdAt: now,
      updatedAt: now,
    };
    actions.upsertPaper(paper);
    setSelectedId(paper.id);
    setShowAddForm(false);
    setLookupInput('');
    setTitle('');
    setAuthorsRaw('');
    setYearRaw('');
    setVenue('');
    setArxivId('');
    setDoi('');
    setUrl('');
    setAbstract('');
    setFetchHint(null);
    flash(`Added "${paper.title}" with 3/14/45-day recall scheduled.`);
  }

  function updateActivePaper(patch: Partial<Paper>) {
    if (!activePaper) return;
    const needsSchedule =
      !activePaper.recallSchedule.day3 &&
      (patch.stage === 'understood' ||
        patch.stage === 'implemented' ||
        Boolean(patch.fiveLineNote));
    actions.upsertPaper({
      ...activePaper,
      ...patch,
      recallSchedule: needsSchedule
        ? buildRecallSchedule(todayKey)
        : (patch.recallSchedule ?? activePaper.recallSchedule),
      updatedAt: new Date().toISOString(),
    });
  }

  function handleTurnPaperIntoContent(paper: Paper) {
    const now = new Date().toISOString();
    const contentId = makeId('content');
    const hook = paper.fiveLineNote.idea || paper.fiveLineNote.problem || paper.title;
    actions.upsertContentItem({
      id: contentId,
      title: `Paper breakdown: ${paper.title}`,
      pillar: 'tech',
      stage: 'idea',
      hook,
      format: 'short_reel',
      platforms: ['LinkedIn', 'YouTube'],
      script: [
        paper.fiveLineNote.problem && `Problem: ${paper.fiveLineNote.problem}`,
        paper.fiveLineNote.idea && `Idea: ${paper.fiveLineNote.idea}`,
        paper.fiveLineNote.evidence && `Evidence: ${paper.fiveLineNote.evidence}`,
        paper.fiveLineNote.howToUse && `Takeaway: ${paper.fiveLineNote.howToUse}`,
      ]
        .filter(Boolean)
        .join('\n\n'),
      shotList: '',
      driveUrl: paper.url,
      publishDateKey: null,
      result: '',
      parentContentId: null,
      createdAt: now,
      updatedAt: now,
    });
    actions.addBacklink({
      fromType: 'paper',
      fromId: paper.id,
      fromTitle: paper.title,
      toType: 'content',
      toId: contentId,
      toTitle: `Paper breakdown: ${paper.title}`,
      relation: 'turned_into_content',
    });
    flash(`Created content idea from "${paper.title}".`);
  }

  function handleAddPaperToProofMap(paper: Paper) {
    const proofId = makeId('proof');
    actions.upsertProofMapItem({
      id: proofId,
      skill: paper.title,
      category: 'AI Research & Implementation',
      evidenceTitle: `Implemented: ${paper.title}`,
      evidenceType: 'paper',
      evidenceUrl: paper.url,
      status: 'proven',
      notes: paper.fiveLineNote.howToUse || paper.fiveLineNote.idea,
    });
    actions.addBacklink({
      fromType: 'paper',
      fromId: paper.id,
      fromTitle: paper.title,
      toType: 'proof',
      toId: proofId,
      toTitle: `Implemented: ${paper.title}`,
      relation: 'added_to_proof_map',
    });
    flash(`Added "${paper.title}" to Career Proof Map.`);
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-8 lg:px-10 lg:py-12">
      {/* Header */}
      <header className="flex flex-col gap-5 pb-6 hairline-b md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="font-title-wide text-[clamp(2rem,4vw,3.1rem)] leading-[1.06] text-text">
            Research Papers
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
            Track papers from arXiv or DOI with five-line notes and 3/14/45-day recall, or draft your own papers.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex border-b border-[var(--hairline)]" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'tracker'}
              onClick={() => setActiveTab('tracker')}
              className={`min-h-[44px] border-b-2 px-4 text-sm transition-colors ${
                activeTab === 'tracker'
                  ? 'border-ember text-text'
                  : 'border-transparent text-muted hover:text-text'
              }`}
            >
              Reading Tracker
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'writer'}
              onClick={() => setActiveTab('writer')}
              className={`min-h-[44px] border-b-2 px-4 text-sm transition-colors ${
                activeTab === 'writer'
                  ? 'border-ember text-text'
                  : 'border-transparent text-muted hover:text-text'
              }`}
            >
              Paper Writer
            </button>
          </div>

          {activeTab === 'tracker' && (
            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="inline-flex min-h-[44px] items-center gap-2 bg-ember px-4 text-sm font-medium text-ink"
            >
              <Plus className="h-4 w-4" />
              Add paper
            </button>
          )}
        </div>
      </header>

      {statusNotice && (
        <div
          role="status"
          className="mt-5 flex items-center justify-between border-l-2 border-ember bg-surface px-4 py-3 text-sm text-text"
        >
          <span>{statusNotice}</span>
          <button
            type="button"
            onClick={() => setStatusNotice(null)}
            aria-label="Dismiss notice"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-muted hover:text-text"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {activeTab === 'writer' ? (
        <PaperWriterTab />
      ) : (
        <>
          {/* Add Paper Form */}
          {showAddForm && (
            <form
              onSubmit={handleSavePaper}
              className="mt-6 space-y-5 border-b border-[var(--hairline)] bg-surface p-6"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-title-display text-lg text-text">Add research paper</h2>
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  aria-label="Close form"
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-muted hover:text-text"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Metadata Lookup */}
              <div className="space-y-2">
                <label className="block text-xs text-muted" htmlFor="paper-lookup">
                  arXiv ID, DOI, or URL
                </label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    id="paper-lookup"
                    type="text"
                    value={lookupInput}
                    onChange={(e) => setLookupInput(e.target.value)}
                    placeholder="e.g. 2307.09288 or 10.1145/... or https://arxiv.org/abs/..."
                    className="min-h-[44px] flex-1 border border-[var(--hairline-strong)] bg-ink px-3 text-sm text-text placeholder:text-muted/90"
                  />
                  <button
                    type="button"
                    onClick={handleFetchMetadata}
                    disabled={fetching || !lookupInput.trim()}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 border border-[var(--hairline-strong)] bg-raised px-4 text-sm text-text hover:border-ember hover:text-ember disabled:opacity-50"
                  >
                    {fetching ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Search className="h-4 w-4" />
                    )}
                    Fetch metadata
                  </button>
                </div>
                {fetchHint && <p className="text-xs text-muted">{fetchHint}</p>}
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <label className="block space-y-1.5 text-sm md:col-span-2">
                  <span className="text-muted">Title</span>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Paper title"
                    className="min-h-[44px] w-full border border-[var(--hairline-strong)] bg-ink px-3 text-text"
                  />
                </label>
                <label className="block space-y-1.5 text-sm">
                  <span className="text-muted">Authors (comma-separated)</span>
                  <input
                    type="text"
                    value={authorsRaw}
                    onChange={(e) => setAuthorsRaw(e.target.value)}
                    placeholder="Vaswani et al."
                    className="min-h-[44px] w-full border border-[var(--hairline-strong)] bg-ink px-3 text-text"
                  />
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="block space-y-1.5 text-sm">
                    <span className="text-muted">Year</span>
                    <input
                      type="number"
                      value={yearRaw}
                      onChange={(e) => setYearRaw(e.target.value)}
                      placeholder="2026"
                      className="font-num min-h-[44px] w-full border border-[var(--hairline-strong)] bg-ink px-3 text-text"
                    />
                  </label>
                  <label className="block space-y-1.5 text-sm">
                    <span className="text-muted">Venue</span>
                    <input
                      type="text"
                      value={venue}
                      onChange={(e) => setVenue(e.target.value)}
                      placeholder="NeurIPS / arXiv"
                      className="min-h-[44px] w-full border border-[var(--hairline-strong)] bg-ink px-3 text-text"
                    />
                  </label>
                </div>
                <label className="block space-y-1.5 text-sm">
                  <span className="text-muted">URL</span>
                  <input
                    type="url"
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    placeholder="https://arxiv.org/abs/..."
                    className="min-h-[44px] w-full border border-[var(--hairline-strong)] bg-ink px-3 text-text"
                  />
                </label>
                <label className="block space-y-1.5 text-sm">
                  <span className="text-muted">arXiv ID / DOI</span>
                  <input
                    type="text"
                    value={arxivId || doi}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val.startsWith('10.')) {
                        setDoi(val);
                        setArxivId('');
                      } else {
                        setArxivId(val);
                      }
                    }}
                    placeholder="2307.09288"
                    className="min-h-[44px] w-full border border-[var(--hairline-strong)] bg-ink px-3 text-text"
                  />
                </label>
              </div>

              <label className="block space-y-1.5 text-sm">
                <span className="text-muted">Abstract</span>
                <textarea
                  rows={3}
                  value={abstract}
                  onChange={(e) => setAbstract(e.target.value)}
                  className="w-full border border-[var(--hairline-strong)] bg-ink p-3 text-text"
                />
              </label>

              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="min-h-[44px] px-4 text-sm text-muted hover:text-text"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] bg-ember px-5 text-sm font-medium text-ink"
                >
                  Save paper
                </button>
              </div>
            </form>
          )}

          {/* 3 / 14 / 45-Day Recall Queue */}
          {recallQueue.length > 0 && (
            <section className="mt-6 border-l-2 border-ember bg-surface p-5">
              <div className="flex items-center gap-2 text-sm text-ember">
                <Clock className="h-4 w-4" />
                <h2 className="font-title-display text-base">
                  Recall queue ({recallQueue.length} due)
                </h2>
              </div>
              <ul className="mt-3 divide-y divide-[var(--hairline)]">
                {recallQueue.map((item) => (
                  <li
                    key={`${item.paper.id}-${item.slot}`}
                    className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => setSelectedId(item.paper.id)}
                        className="text-left text-sm text-text hover:text-ember"
                      >
                        {item.paper.title}
                      </button>
                      <p className="font-num mt-0.5 text-xs text-muted">
                        {item.label} recall · due {item.dueDateKey}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        actions.markPaperRecallDone(item.paper.id, item.slot);
                        flash(`Marked ${item.label} recall complete for "${item.paper.title}".`);
                      }}
                      className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 border border-ember px-3.5 text-xs text-ember hover:bg-ember hover:text-ink"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Mark recalled
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Stage Filters */}
          {readingPapers.length > 0 && (
            <div className="mt-6 flex flex-wrap items-center gap-2 pb-3 hairline-b">
              <button
                type="button"
                onClick={() => setStageFilter('all')}
                className={`min-h-[44px] border-b px-2.5 text-xs transition-colors ${
                  stageFilter === 'all'
                    ? 'border-ember text-text'
                    : 'border-transparent text-muted hover:text-text'
                }`}
              >
                All ({readingPapers.length})
              </button>
              {READING_STAGES.map((st) => {
                const count = readingPapers.filter((p) => p.stage === st.key).length;
                return (
                  <button
                    key={st.key}
                    type="button"
                    onClick={() => setStageFilter(st.key)}
                    className={`min-h-[44px] border-b px-2.5 text-xs transition-colors ${
                      stageFilter === st.key
                        ? 'border-ember text-text'
                        : 'border-transparent text-muted hover:text-text'
                    }`}
                  >
                    {st.label} ({count})
                  </button>
                );
              })}
            </div>
          )}

          {/* Empty State or Split View */}
          {readingPapers.length === 0 ? (
            <section className="mx-auto flex max-w-2xl flex-col py-20">
              <h2 className="font-title-display text-2xl text-text">No papers tracked yet</h2>
              <p className="mt-3 text-sm leading-relaxed text-muted">
                Paste an arXiv ID, DOI, or paper URL to pull metadata, write a five-line synthesis note, and resurface it on a 3, 14, and 45-day recall cadence.
              </p>
              <div className="mt-7">
                <button
                  type="button"
                  onClick={() => setShowAddForm(true)}
                  className="inline-flex min-h-[44px] items-center border-b border-ember pb-1 text-sm text-text hover:text-ember"
                >
                  Add your first paper
                </button>
              </div>
            </section>
          ) : (
            <div className="mt-6 grid gap-10 lg:grid-cols-12">
              {/* Paper List */}
              <aside className="lg:col-span-5">
                <ul className="hairline-t">
                  {filteredPapers.map((p) => {
                    const isSelected = activePaper?.id === p.id;
                    const stageLabel =
                      READING_STAGES.find((s) => s.key === p.stage)?.label ?? p.stage;
                    return (
                      <li key={p.id} className="hairline-b">
                        <button
                          type="button"
                          onClick={() => setSelectedId(p.id)}
                          className={`w-full px-3 py-4 text-left transition-colors ${
                            isSelected
                              ? 'border-l-2 border-ember bg-surface'
                              : 'border-l-2 border-transparent hover:bg-surface/60'
                          }`}
                        >
                          <p className="font-title-display text-base leading-snug text-text">
                            {p.title}
                          </p>
                          <div className="mt-1.5 flex items-center justify-between gap-2 text-xs text-muted">
                            <span className="truncate">
                              {p.authors.slice(0, 2).join(', ') || 'Unknown authors'}
                              {p.year ? ` · ${p.year}` : ''}
                            </span>
                            <span
                              className={`shrink-0 ${
                                p.stage === 'implemented' ? 'text-ember' : 'text-muted'
                              }`}
                            >
                              {stageLabel}
                            </span>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </aside>

              {/* Paper Detail & 5-Line Note */}
              {activePaper && (
                <section className="space-y-6 lg:col-span-7 lg:pl-6 lg:hairline-l">
                  <div className="flex items-start justify-between gap-4 pb-5 hairline-b">
                    <div>
                      <h2 className="font-title-wide text-2xl leading-snug text-text">
                        {activePaper.title}
                      </h2>
                      <p className="mt-1.5 text-xs text-muted">
                        {activePaper.authors.join(', ') || 'No authors listed'}
                        {activePaper.year ? ` · ${activePaper.year}` : ''}
                        {activePaper.venue ? ` · ${activePaper.venue}` : ''}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      {activePaper.url && (
                        <a
                          href={activePaper.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label="Open paper URL"
                          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-muted hover:text-ember"
                        >
                          <ExternalLink className="h-4 w-4" />
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          actions.deletePaper(activePaper.id);
                          setSelectedId(null);
                        }}
                        aria-label="Delete paper"
                        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-muted hover:text-ember"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {/* Stage Selector */}
                  <div className="flex flex-wrap items-center gap-2">
                    {READING_STAGES.map((st) => (
                      <button
                        key={st.key}
                        type="button"
                        onClick={() => updateActivePaper({ stage: st.key })}
                        className={`min-h-[44px] border px-3 text-xs transition-colors ${
                          activePaper.stage === st.key
                            ? 'border-ember bg-ember/10 text-ember'
                            : 'border-[var(--hairline-strong)] text-muted hover:text-text'
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>

                  {/* Implemented Connections */}
                  {activePaper.stage === 'implemented' && (
                    <div className="flex flex-wrap items-center justify-between gap-3 border-l-2 border-ember bg-surface p-4">
                      <div className="flex items-center gap-2 text-xs text-text">
                        <Sparkles className="h-4 w-4 text-ember" />
                        <span>Paper implemented — connect this work:</span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => handleTurnPaperIntoContent(activePaper)}
                          className="min-h-[44px] border border-ember px-3.5 text-xs text-ember hover:bg-ember hover:text-ink"
                        >
                          Turn into content
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAddPaperToProofMap(activePaper)}
                          className="min-h-[44px] border border-[var(--hairline-strong)] px-3.5 text-xs text-text hover:border-ember hover:text-ember"
                        >
                          Add to proof map
                        </button>
                      </div>
                    </div>
                  )}

                  {activePaper.abstract && (
                    <p className="text-sm leading-relaxed text-muted">{activePaper.abstract}</p>
                  )}

                  {/* Five-Line Note */}
                  <div className="space-y-4 pt-2">
                    <h3 className="font-title-display text-base text-text">Five-line note</h3>
                    {FIVE_LINE_FIELDS.map((field) => (
                      <label key={field.key} className="block space-y-1.5 text-xs">
                        <span className="text-muted">{field.label}</span>
                        <textarea
                          rows={2}
                          value={activePaper.fiveLineNote[field.key]}
                          onChange={(e) =>
                            updateActivePaper({
                              fiveLineNote: {
                                ...activePaper.fiveLineNote,
                                [field.key]: e.target.value,
                              },
                            })
                          }
                          placeholder={field.placeholder}
                          className="w-full border border-[var(--hairline)] bg-surface p-3 text-sm text-text placeholder:text-muted/90 focus:border-ember focus:outline-none"
                        />
                      </label>
                    ))}
                  </div>

                  {/* Recall Schedule Status */}
                  <div className="pt-4 hairline-t">
                    <h3 className="font-title-display text-sm text-text">
                      Spaced recall cadence
                    </h3>
                    <div className="mt-3 grid grid-cols-3 gap-4">
                      {(['day3', 'day14', 'day45'] as const).map((slot) => {
                        const label =
                          slot === 'day3' ? 'Day 3' : slot === 'day14' ? 'Day 14' : 'Day 45';
                        const dateKey = activePaper.recallSchedule[slot];
                        const done = activePaper.recallCompleted[slot];
                        const isDue = Boolean(dateKey && !done && dateKey <= todayKey);
                        return (
                          <div key={slot} className="border-t border-[var(--hairline)] pt-2.5">
                            <p className="text-xs text-muted">{label}</p>
                            <p
                              className={`font-num mt-1 text-sm ${
                                done
                                  ? 'text-muted line-through'
                                  : isDue
                                    ? 'text-ember'
                                    : 'text-text'
                              }`}
                            >
                              {dateKey ?? 'Not set'}
                            </p>
                            {!done && dateKey && (
                              <button
                                type="button"
                                onClick={() => actions.markPaperRecallDone(activePaper.id, slot)}
                                className="mt-1 min-h-[44px] text-xs text-muted underline underline-offset-4 hover:text-ember"
                              >
                                Mark done
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </section>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
