'use client';

import React, { useMemo, useState } from 'react';
import {
  BookMarked,
  Check,
  Copy,
  Download,
  FileText,
  Plus,
  Trash2,
} from 'lucide-react';
import type { Paper } from '@/lib/schemas';
import { makeId, useSecondBrain } from '@/lib/store/useSecondBrain';

interface DraftStructure {
  sections: Array<{
    id: string;
    heading: string;
    body: string;
  }>;
  citedPaperIds: string[];
}

const DEFAULT_SECTIONS: DraftStructure['sections'] = [
  { id: 'sec-intro', heading: '1. Introduction', body: '' },
  { id: 'sec-related', heading: '2. Related Work', body: '' },
  { id: 'sec-method', heading: '3. Method', body: '' },
  { id: 'sec-experiments', heading: '4. Experiments & Results', body: '' },
  { id: 'sec-conclusion', heading: '5. Conclusion & Limitations', body: '' },
];

function parseDraftStructure(raw: string): DraftStructure {
  if (!raw.trim()) {
    return { sections: DEFAULT_SECTIONS.map((s) => ({ ...s })), citedPaperIds: [] };
  }
  try {
    const parsed = JSON.parse(raw) as Partial<DraftStructure>;
    if (Array.isArray(parsed.sections)) {
      return {
        sections: parsed.sections.map((s, idx) => ({
          id: typeof s.id === 'string' && s.id ? s.id : `sec-${idx}`,
          heading: typeof s.heading === 'string' ? s.heading : `Section ${idx + 1}`,
          body: typeof s.body === 'string' ? s.body : '',
        })),
        citedPaperIds: Array.isArray(parsed.citedPaperIds)
          ? parsed.citedPaperIds.filter((x): x is string => typeof x === 'string')
          : [],
      };
    }
  } catch {
    // Fallback if draftNotes holds plain markdown text
  }
  return {
    sections: [
      { id: 'sec-main', heading: '1. Draft', body: raw },
      ...DEFAULT_SECTIONS.slice(1).map((s) => ({ ...s })),
    ],
    citedPaperIds: [],
  };
}

function serializeDraftStructure(structure: DraftStructure): string {
  return JSON.stringify(structure);
}

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

function formatCitationTag(paper: Paper): string {
  const firstAuthor = paper.authors[0]?.split(/\s+/).slice(-1)[0] ?? 'Anon';
  const year = paper.year ?? 'n.d.';
  return `[${firstAuthor}, ${year}]`;
}

export function PaperWriterTab() {
  const { state, actions } = useSecondBrain();
  const drafts = useMemo(
    () => state.papers.filter((p) => p.sourceType === 'draft'),
    [state.papers]
  );
  const readPapers = useMemo(
    () => state.papers.filter((p) => p.sourceType !== 'draft'),
    [state.papers]
  );

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeSectionId, setActiveSectionId] = useState<string>('sec-intro');
  const [newSectionTitle, setNewSectionTitle] = useState('');
  const [copiedMd, setCopiedMd] = useState(false);

  const activeDraft = useMemo(() => {
    if (selectedId) {
      return drafts.find((d) => d.id === selectedId) ?? drafts[0] ?? null;
    }
    return drafts[0] ?? null;
  }, [drafts, selectedId]);

  const structure = useMemo(
    () => (activeDraft ? parseDraftStructure(activeDraft.draftNotes) : null),
    [activeDraft]
  );

  const readPaperMap = useMemo(
    () => new Map(readPapers.map((p) => [p.id, p])),
    [readPapers]
  );

  function createDraft() {
    const now = new Date().toISOString();
    const initial: DraftStructure = {
      sections: DEFAULT_SECTIONS.map((s) => ({ ...s })),
      citedPaperIds: [],
    };
    const draft: Paper = {
      id: makeId('draft'),
      title: 'Untitled research draft',
      authors: ['Vishwa Iyer'],
      year: 2027,
      venue: '',
      sourceType: 'draft',
      arxivId: '',
      doi: '',
      url: '',
      abstract: '',
      stage: 'drafting',
      fiveLineNote: {
        problem: '',
        idea: '',
        evidence: '',
        weakness: '',
        howToUse: '',
      },
      recallSchedule: { day3: null, day14: null, day45: null },
      recallCompleted: { day3: false, day14: false, day45: false },
      draftNotes: serializeDraftStructure(initial),
      tags: [],
      createdAt: now,
      updatedAt: now,
    };
    actions.upsertPaper(draft);
    setSelectedId(draft.id);
    setActiveSectionId(initial.sections[0]!.id);
  }

  function updateDraft(patch: Partial<Paper>) {
    if (!activeDraft) return;
    actions.upsertPaper({
      ...activeDraft,
      ...patch,
      updatedAt: new Date().toISOString(),
    });
  }

  function updateStructure(next: DraftStructure) {
    updateDraft({ draftNotes: serializeDraftStructure(next) });
  }

  function handleAddSection(e: React.FormEvent) {
    e.preventDefault();
    if (!structure || !newSectionTitle.trim()) return;
    const id = makeId('sec');
    updateStructure({
      ...structure,
      sections: [...structure.sections, { id, heading: newSectionTitle.trim(), body: '' }],
    });
    setActiveSectionId(id);
    setNewSectionTitle('');
  }

  function handleInsertCitation(paper: Paper) {
    if (!structure) return;
    const tag = formatCitationTag(paper);
    const targetId =
      structure.sections.find((s) => s.id === activeSectionId)?.id ??
      structure.sections[0]?.id;
    const nextCited = structure.citedPaperIds.includes(paper.id)
      ? structure.citedPaperIds
      : [...structure.citedPaperIds, paper.id];
    const nextSections = structure.sections.map((s) =>
      s.id === targetId
        ? { ...s, body: s.body ? `${s.body.trimEnd()} ${tag}` : tag }
        : s
    );
    updateStructure({ sections: nextSections, citedPaperIds: nextCited });
  }

  function handleRemoveCitation(paperId: string) {
    if (!structure) return;
    updateStructure({
      ...structure,
      citedPaperIds: structure.citedPaperIds.filter((id) => id !== paperId),
    });
  }

  const totalWords = useMemo(() => {
    if (!activeDraft || !structure) return 0;
    const sectionWords = structure.sections.reduce(
      (sum, s) => sum + countWords(s.body),
      0
    );
    return countWords(activeDraft.abstract) + sectionWords;
  }, [activeDraft, structure]);

  function buildMarkdown(): string {
    if (!activeDraft || !structure) return '';
    const lines: string[] = [];
    lines.push(`# ${activeDraft.title}`);
    if (activeDraft.venue) lines.push(`*Target venue: ${activeDraft.venue}*`);
    if (activeDraft.authors.length > 0) lines.push(`*Authors: ${activeDraft.authors.join(', ')}*`);
    lines.push('');
    if (activeDraft.abstract.trim()) {
      lines.push('## Abstract');
      lines.push(activeDraft.abstract.trim());
      lines.push('');
    }
    for (const sec of structure.sections) {
      lines.push(`## ${sec.heading}`);
      lines.push(sec.body.trim() || '_[Section in progress]_');
      lines.push('');
    }
    if (structure.citedPaperIds.length > 0) {
      lines.push('## References');
      structure.citedPaperIds.forEach((id, idx) => {
        const ref = readPaperMap.get(id);
        if (ref) {
          const auth = ref.authors.length > 0 ? ref.authors.join(', ') : 'Unknown';
          const yr = ref.year ? ` (${ref.year})` : '';
          const link = ref.url ? ` ${ref.url}` : '';
          lines.push(`${idx + 1}. ${auth}${yr}. *${ref.title}*.${link}`);
        }
      });
    }
    return lines.join('\n');
  }

  function handleDownloadMarkdown() {
    if (!activeDraft) return;
    const md = buildMarkdown();
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const slug = activeDraft.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'paper-draft';
    a.href = url;
    a.download = `${slug}.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleCopyMarkdown() {
    const md = buildMarkdown();
    try {
      await navigator.clipboard.writeText(md);
      setCopiedMd(true);
      setTimeout(() => setCopiedMd(false), 2000);
    } catch {
      // Ignore clipboard failures in restricted contexts
    }
  }

  if (drafts.length === 0) {
    return (
      <section className="mx-auto flex max-w-2xl flex-col py-20">
        <h2 className="font-title-display text-2xl text-text">Paper Writer studio</h2>
        <p className="mt-3 text-sm leading-relaxed text-muted">
          Draft your own research papers with structured sections, live word count, citations linked directly from your Reading Tracker, and clean Markdown export.
        </p>
        <div className="mt-7">
          <button
            type="button"
            onClick={createDraft}
            className="inline-flex min-h-[44px] items-center border-b border-ember pb-1 text-sm text-text hover:text-ember"
          >
            Start your first paper draft
          </button>
        </div>
      </section>
    );
  }

  return (
    <div className="mt-8 grid gap-8 lg:grid-cols-12">
      {/* Drafts Sidebar */}
      <aside className="space-y-6 lg:col-span-4">
        <div className="flex items-center justify-between">
          <p className="font-num text-xs text-muted">
            {drafts.length} draft{drafts.length === 1 ? '' : 's'}
          </p>
          <button
            type="button"
            onClick={createDraft}
            className="inline-flex min-h-[44px] items-center gap-1.5 text-xs text-ember hover:underline"
          >
            <Plus className="h-3.5 w-3.5" />
            New draft
          </button>
        </div>

        <ul className="hairline-t">
          {drafts.map((draft) => {
            const isSelected = activeDraft?.id === draft.id;
            const parsed = parseDraftStructure(draft.draftNotes);
            const wc =
              countWords(draft.abstract) +
              parsed.sections.reduce((sum, s) => sum + countWords(s.body), 0);
            return (
              <li key={draft.id} className="hairline-b">
                <button
                  type="button"
                  onClick={() => setSelectedId(draft.id)}
                  className={`w-full px-3 py-4 text-left transition-colors ${
                    isSelected
                      ? 'border-l-2 border-ember bg-surface'
                      : 'border-l-2 border-transparent hover:bg-surface/60'
                  }`}
                >
                  <p className="font-title-display truncate text-base text-text">
                    {draft.title}
                  </p>
                  <div className="mt-1 flex items-center justify-between text-xs text-muted">
                    <span className="truncate">{draft.venue || 'No target venue'}</span>
                    <span className="font-num shrink-0">{wc} words</span>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>

        {/* Citations from Reading Tracker */}
        {activeDraft && structure && (
          <div className="pt-4 hairline-t">
            <div className="flex items-center gap-2 text-xs text-muted">
              <BookMarked className="h-3.5 w-3.5" />
              <span>Cite from Reading Tracker</span>
            </div>
            {readPapers.length === 0 ? (
              <p className="mt-2 text-xs text-muted">
                Add papers in the Reading Tracker tab to link citations here.
              </p>
            ) : (
              <ul className="mt-3 max-h-64 divide-y divide-[var(--hairline)] overflow-y-auto">
                {readPapers.map((rp) => {
                  const isCited = structure.citedPaperIds.includes(rp.id);
                  return (
                    <li
                      key={rp.id}
                      className="flex items-center justify-between gap-2 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-text">{rp.title}</p>
                        <p className="text-muted">{formatCitationTag(rp)}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleInsertCitation(rp)}
                        className={`min-h-[44px] shrink-0 px-2.5 text-xs ${
                          isCited
                            ? 'text-ember'
                            : 'text-muted hover:text-text'
                        }`}
                      >
                        {isCited ? 'Cite again' : 'Insert'}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
      </aside>

      {/* Main Editor */}
      {activeDraft && structure && (
        <section className="space-y-6 lg:col-span-8 lg:pl-6 lg:hairline-l">
          {/* Top toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 hairline-b">
            <div className="flex items-center gap-4 text-xs text-muted">
              <span className="font-num flex items-center gap-1.5 text-text">
                <FileText className="h-3.5 w-3.5 text-muted" />
                {totalWords} words
              </span>
              <span className="font-num">
                {structure.citedPaperIds.length} citation
                {structure.citedPaperIds.length === 1 ? '' : 's'}
              </span>
              <select
                value={activeDraft.stage}
                onChange={(e) =>
                  updateDraft({
                    stage: e.target.value as Paper['stage'],
                  })
                }
                aria-label="Draft stage"
                className="min-h-[44px] border border-[var(--hairline-strong)] bg-ink px-2.5 text-xs text-text"
              >
                <option value="drafting">Drafting</option>
                <option value="submitted">Submitted</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyMarkdown}
                className="inline-flex min-h-[44px] items-center gap-1.5 border border-[var(--hairline-strong)] px-3 text-xs text-text hover:border-text/40"
              >
                {copiedMd ? <Check className="h-3.5 w-3.5 text-ember" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedMd ? 'Copied' : 'Copy MD'}
              </button>
              <button
                type="button"
                onClick={handleDownloadMarkdown}
                className="inline-flex min-h-[44px] items-center gap-1.5 bg-ember px-3.5 text-xs font-medium text-ink"
              >
                <Download className="h-3.5 w-3.5" />
                Export Markdown
              </button>
              <button
                type="button"
                onClick={() => {
                  actions.deletePaper(activeDraft.id);
                  setSelectedId(null);
                }}
                aria-label="Delete draft"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-muted hover:text-ember"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Title & Venue */}
          <div className="space-y-4">
            <input
              type="text"
              value={activeDraft.title}
              onChange={(e) => updateDraft({ title: e.target.value })}
              placeholder="Paper title"
              aria-label="Paper title"
              className="font-title-wide w-full border-b border-[var(--hairline)] bg-transparent pb-2 text-2xl text-text placeholder:text-muted/60 focus:border-ember focus:outline-none"
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block space-y-1 text-xs">
                <span className="text-muted">Target venue / journal / MSc thesis</span>
                <input
                  type="text"
                  value={activeDraft.venue}
                  onChange={(e) => updateDraft({ venue: e.target.value })}
                  placeholder="e.g. UCC MSc Dissertation, NeurIPS Workshop"
                  className="min-h-[44px] w-full border border-[var(--hairline-strong)] bg-ink px-3 text-sm text-text"
                />
              </label>
              <label className="block space-y-1 text-xs">
                <span className="text-muted">Authors (comma-separated)</span>
                <input
                  type="text"
                  value={activeDraft.authors.join(', ')}
                  onChange={(e) =>
                    updateDraft({
                      authors: e.target.value
                        .split(',')
                        .map((a) => a.trim())
                        .filter(Boolean),
                    })
                  }
                  placeholder="Vishwa Iyer"
                  className="min-h-[44px] w-full border border-[var(--hairline-strong)] bg-ink px-3 text-sm text-text"
                />
              </label>
            </div>
          </div>

          {/* Abstract */}
          <label className="block space-y-1.5 text-xs">
            <span className="flex items-center justify-between text-muted">
              <span>Abstract</span>
              <span className="font-num">{countWords(activeDraft.abstract)} words</span>
            </span>
            <textarea
              rows={4}
              value={activeDraft.abstract}
              onChange={(e) => updateDraft({ abstract: e.target.value })}
              placeholder="Concise summary of problem, approach, and key findings..."
              className="w-full border border-[var(--hairline-strong)] bg-surface p-3.5 text-sm leading-relaxed text-text placeholder:text-muted/60"
            />
          </label>

          {/* Structured Sections */}
          <div className="space-y-6">
            {structure.sections.map((section) => {
              const isFocused = activeSectionId === section.id;
              return (
                <div
                  key={section.id}
                  onFocus={() => setActiveSectionId(section.id)}
                  className={`space-y-2 border-l-2 pl-4 transition-colors ${
                    isFocused ? 'border-ember' : 'border-[var(--hairline)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <input
                      type="text"
                      value={section.heading}
                      onChange={(e) =>
                        updateStructure({
                          ...structure,
                          sections: structure.sections.map((s) =>
                            s.id === section.id ? { ...s, heading: e.target.value } : s
                          ),
                        })
                      }
                      aria-label="Section heading"
                      className="font-title-display min-h-[44px] flex-1 bg-transparent text-base text-text focus:outline-none"
                    />
                    <span className="font-num text-xs text-muted">
                      {countWords(section.body)}w
                    </span>
                    {structure.sections.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          updateStructure({
                            ...structure,
                            sections: structure.sections.filter((s) => s.id !== section.id),
                          })
                        }
                        aria-label={`Remove ${section.heading}`}
                        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-muted hover:text-ember"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  <textarea
                    rows={5}
                    value={section.body}
                    onChange={(e) =>
                      updateStructure({
                        ...structure,
                        sections: structure.sections.map((s) =>
                          s.id === section.id ? { ...s, body: e.target.value } : s
                        ),
                      })
                    }
                    placeholder="Write section text... click 'Insert' on a paper in the left rail to cite it here."
                    className="w-full border border-[var(--hairline)] bg-surface p-3.5 text-sm leading-relaxed text-text placeholder:text-muted/60"
                  />
                </div>
              );
            })}

            {/* Add Section */}
            <form onSubmit={handleAddSection} className="flex gap-2">
              <input
                type="text"
                value={newSectionTitle}
                onChange={(e) => setNewSectionTitle(e.target.value)}
                placeholder="Add section heading (e.g. 6. Appendix)"
                className="min-h-[44px] flex-1 border border-[var(--hairline-strong)] bg-ink px-3 text-sm text-text placeholder:text-muted/60"
              />
              <button
                type="submit"
                className="min-h-[44px] border border-[var(--hairline-strong)] bg-surface px-4 text-sm text-text hover:border-ember hover:text-ember"
              >
                Add section
              </button>
            </form>
          </div>

          {/* Linked References */}
          {structure.citedPaperIds.length > 0 && (
            <div className="pt-6 hairline-t">
              <h3 className="font-title-display text-sm text-text">Linked references</h3>
              <ol className="mt-3 space-y-2 text-xs text-muted">
                {structure.citedPaperIds.map((id, idx) => {
                  const ref = readPaperMap.get(id);
                  if (!ref) return null;
                  return (
                    <li key={id} className="flex items-center justify-between gap-2">
                      <span>
                        <span className="font-num mr-2 text-text">[{idx + 1}]</span>
                        {ref.authors.join(', ') || 'Unknown'} {ref.year ? `(${ref.year})` : ''} —{' '}
                        <span className="text-text">{ref.title}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveCitation(id)}
                        className="min-h-[44px] px-2 text-muted hover:text-ember"
                      >
                        Unlink
                      </button>
                    </li>
                  );
                })}
              </ol>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
