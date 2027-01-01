'use client';

import React, { useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Archive,
  ArrowUpRight,
  BookOpen,
  CheckSquare,
  Film,
  Link2,
  Plus,
  Receipt,
  Share2,
  Sparkles,
  Undo2,
} from 'lucide-react';
import { useSecondBrain, makeId } from '@/lib/store/useSecondBrain';
import type { InboxItem } from '@/lib/schemas';
import {
  parseQuickBudgetEntry,
  parseQuickTask,
  guessBudgetCategory,
} from '@/lib/domain/quickAdd';
import {
  convertToEurMinor,
  formatMinorUnits,
  parseAmountToMinor,
} from '@/lib/domain/budget';
import { getDublinParts } from '@/lib/domain/time';
import { buildPaperRecallSchedule } from '@/lib/domain/recall';

function extractUrl(text: string): string {
  const match = text.match(/https?:\/\/[^\s]+/i);
  return match ? match[0] : '';
}

function extractDomain(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

function extractArxivId(text: string): string {
  const match = text.match(/(?:arxiv\.org\/(?:abs|pdf)\/|arxiv:)?(\d{4}\.\d{4,5}(?:v\d+)?)/i);
  return match?.[1] ?? '';
}

function extractDoi(text: string): string {
  const match = text.match(/10\.\d{4,9}\/[-._;()/:A-Z0-9]+/i);
  return match?.[0] ?? '';
}

function formatDublinTimestamp(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  const parts = getDublinParts(dt);
  return `${parts.dateKey} ${String(parts.hour).padStart(2, '0')}:${String(parts.minute).padStart(2, '0')}`;
}

export function InboxControl() {
  const { state, canUndo, actions } = useSecondBrain();
  const inputRef = useRef<HTMLInputElement>(null);

  const [captureInput, setCaptureInput] = useState('');
  const [viewFilter, setViewFilter] = useState<'untriaged' | 'triaged'>('untriaged');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Inline expense completion for items without a parsed amount
  const [expenseItemId, setExpenseItemId] = useState<string | null>(null);
  const [expenseAmountDraft, setExpenseAmountDraft] = useState('');
  const [expenseCategoryDraft, setExpenseCategoryDraft] = useState('');
  const [expenseCurrencyDraft, setExpenseCurrencyDraft] = useState<'EUR' | 'INR'>('EUR');

  const todayKey = useMemo(() => getDublinParts().dateKey, []);
  const monthKey = todayKey.slice(0, 7);

  const parsedCaptureBudget = useMemo(
    () => parseQuickBudgetEntry(captureInput, state.budgetEntries),
    [captureInput, state.budgetEntries]
  );

  const parsedCaptureUrl = useMemo(() => extractUrl(captureInput), [captureInput]);

  const untriagedItems = useMemo(
    () => state.inbox.filter((item) => !item.triagedTo),
    [state.inbox]
  );

  const triagedItems = useMemo(
    () => state.inbox.filter((item) => Boolean(item.triagedTo)),
    [state.inbox]
  );

  const visibleItems = viewFilter === 'untriaged' ? untriagedItems : triagedItems;

  const showToast = (msg: string) => {
    setStatusMessage(msg);
  };

  const handleCaptureSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = captureInput.trim();
    if (!trimmed) return;

    const url = extractUrl(trimmed);
    const titleWithoutUrl = url ? trimmed.replace(url, '').trim() : '';

    actions.addInboxItem({
      title: titleWithoutUrl || (url ? extractDomain(url) || url : trimmed),
      text: trimmed,
      url,
      source: 'capture',
    });

    setCaptureInput('');
    showToast('Captured to Inbox.');
  };

  const handleInstantLogBudget = () => {
    if (!parsedCaptureBudget) return;
    const fx =
      parsedCaptureBudget.currency === 'EUR' ? 1 : state.settings.defaultEurInrRate;
    const amountMinorEur = convertToEurMinor(
      parsedCaptureBudget.amountMinor,
      parsedCaptureBudget.currency,
      fx
    );

    actions.addBudgetEntry({
      monthKey,
      dateKey: todayKey,
      kind: 'expense',
      category: parsedCaptureBudget.suggestedCategory,
      description: parsedCaptureBudget.description,
      amountMinorEur,
      originalAmountMinor: parsedCaptureBudget.amountMinor,
      originalCurrency: parsedCaptureBudget.currency,
      fxRateToEur: fx,
      dedupeHash: null,
      sourceClientInvoiceId: null,
    });

    setCaptureInput('');
    showToast(
      `Logged ${formatMinorUnits(parsedCaptureBudget.amountMinor, parsedCaptureBudget.currency, state.settings.hideBudgetAmounts)} to ${parsedCaptureBudget.suggestedCategory}.`
    );
  };

  const handleTriageToTask = (item: InboxItem) => {
    const raw = item.text.trim() || item.title.trim() || item.url;
    const parsed = parseQuickTask(raw, state.goals);
    const task = actions.addTask({
      title: parsed.title,
      estimateMinutes: parsed.estimateMinutes,
      goalId: parsed.goalId,
      tags: parsed.tags,
      dueDateKey: parsed.dueDateKey,
      energy: parsed.energy,
      links: item.url ? [item.url] : [],
      notes: item.source === 'share' ? 'Captured via Web Share Target.' : '',
      status: 'pool',
    });
    actions.triageInboxItem(item.id, 'task', task.id);
    showToast(`Added task "${task.title}" to Pool.`);
  };

  const handleTriageToLink = (item: InboxItem) => {
    const url = item.url || extractUrl(item.text) || extractUrl(item.title);
    if (!url) {
      showToast('No URL found on this item. Turn it into a Task or Content Idea instead.');
      return;
    }
    const domain = extractDomain(url);
    const title =
      item.title && item.title !== url
        ? item.title
        : domain || url;
    const id = makeId('link');
    actions.upsertTechLink({
      id,
      url,
      title,
      faviconUrl: '',
      domain,
      tags: [],
      reason: item.text && item.text !== url ? item.text : 'Saved from Capture Inbox',
      readState: 'unread',
      addedAt: new Date().toISOString(),
      lastSurfacedAt: null,
    });
    actions.triageInboxItem(item.id, 'link', id);
    showToast(`Saved "${title}" to Tech Links.`);
  };

  const handleTriageToPaper = (item: InboxItem) => {
    const combined = `${item.title} ${item.text} ${item.url}`;
    const url = item.url || extractUrl(combined);
    const arxivId = extractArxivId(combined);
    const doi = extractDoi(combined);
    const now = new Date().toISOString();
    const id = makeId('paper');
    const title = item.title || (arxivId ? `arXiv:${arxivId}` : item.text || url || 'Untitled paper');

    actions.upsertPaper({
      id,
      title,
      authors: [],
      year: null,
      venue: '',
      sourceType: 'reading',
      arxivId,
      doi,
      url,
      abstract: '',
      stage: 'to_read',
      fiveLineNote: {
        problem: '',
        idea: '',
        evidence: '',
        weakness: '',
        howToUse: '',
      },
      recallSchedule: buildPaperRecallSchedule(todayKey),
      recallCompleted: { day3: false, day14: false, day45: false },
      draftNotes: '',
      tags: [],
      createdAt: now,
      updatedAt: now,
    });
    actions.triageInboxItem(item.id, 'paper', id);
    showToast(`Added "${title}" to Research Papers.`);
  };

  const handleTriageToContent = (item: InboxItem) => {
    const now = new Date().toISOString();
    const id = makeId('content');
    const title = item.title || item.text || item.url || 'Untitled content idea';

    actions.upsertContentItem({
      id,
      title,
      pillar: 'tech',
      stage: 'idea',
      hook: item.text && item.text !== title ? item.text : '',
      format: 'short_reel',
      platforms: [],
      script: '',
      shotList: '',
      driveUrl: item.url || '',
      publishDateKey: null,
      result: '',
      parentContentId: null,
      createdAt: now,
      updatedAt: now,
    });
    actions.triageInboxItem(item.id, 'content', id);
    showToast(`Sent "${title}" to Content Studio.`);
  };

  const handleTriageToExpense = (item: InboxItem) => {
    const raw = item.text.trim() || item.title.trim();
    const parsed = parseQuickBudgetEntry(raw, state.budgetEntries);
    if (parsed) {
      const fx = parsed.currency === 'EUR' ? 1 : state.settings.defaultEurInrRate;
      const amountMinorEur = convertToEurMinor(parsed.amountMinor, parsed.currency, fx);
      const entry = actions.addBudgetEntry({
        monthKey,
        dateKey: todayKey,
        kind: 'expense',
        category: parsed.suggestedCategory,
        description: parsed.description,
        amountMinorEur,
        originalAmountMinor: parsed.amountMinor,
        originalCurrency: parsed.currency,
        fxRateToEur: fx,
        dedupeHash: null,
        sourceClientInvoiceId: null,
      });
      actions.triageInboxItem(item.id, 'budget_entry', entry.id);
      showToast(
        `Logged ${formatMinorUnits(parsed.amountMinor, parsed.currency, state.settings.hideBudgetAmounts)} to ${parsed.suggestedCategory}.`
      );
      return;
    }

    // Open compact inline expense form for this item
    setExpenseItemId(item.id);
    setExpenseAmountDraft('');
    setExpenseCurrencyDraft('EUR');
    setExpenseCategoryDraft(guessBudgetCategory(raw, state.budgetEntries));
  };

  const handleCommitInlineExpense = (item: InboxItem, e: React.FormEvent) => {
    e.preventDefault();
    const minor = parseAmountToMinor(expenseAmountDraft);
    if (!minor || minor <= 0) return;

    const fx = expenseCurrencyDraft === 'EUR' ? 1 : state.settings.defaultEurInrRate;
    const amountMinorEur = convertToEurMinor(minor, expenseCurrencyDraft, fx);
    const description = item.title || item.text || 'Expense';
    const category = expenseCategoryDraft.trim() || 'General';

    const entry = actions.addBudgetEntry({
      monthKey,
      dateKey: todayKey,
      kind: 'expense',
      category,
      description,
      amountMinorEur,
      originalAmountMinor: minor,
      originalCurrency: expenseCurrencyDraft,
      fxRateToEur: fx,
      dedupeHash: null,
      sourceClientInvoiceId: null,
    });
    actions.triageInboxItem(item.id, 'budget_entry', entry.id);
    setExpenseItemId(null);
    showToast(
      `Logged ${formatMinorUnits(minor, expenseCurrencyDraft, state.settings.hideBudgetAmounts)} to ${category}.`
    );
  };

  const handleArchive = (item: InboxItem) => {
    actions.deleteInboxItem(item.id);
    showToast('Archived item.');
  };

  const getDestinationHref = (entityType: string): string => {
    switch (entityType) {
      case 'task':
        return '/tasks';
      case 'link':
        return '/links';
      case 'paper':
        return '/papers';
      case 'content':
        return '/content';
      case 'budget_entry':
        return '/budget';
      default:
        return '/';
    }
  };

  return (
    <div className="mx-auto w-full max-w-4xl px-6 py-10 lg:px-12 lg:py-14">
      {/* Header */}
      <header className="flex flex-col gap-4 pb-8 hairline-b sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-title-wide text-[clamp(2rem,4.5vw,3.25rem)] leading-[1.05] text-text">
            Capture Inbox
          </h1>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted">
            Everything dropped from quick capture, mobile FAB, or Android Web Share lands here. Triage each item in one tap.
          </p>
        </div>

        {canUndo && (
          <button
            type="button"
            onClick={() => {
              actions.undo();
              showToast('Undid last action.');
            }}
            className="inline-flex min-h-[44px] items-center gap-2 self-start border border-[rgba(255,214,160,0.24)] bg-surface px-4 text-sm text-text transition-colors hover:border-ember hover:text-ember"
          >
            <Undo2 className="h-4 w-4" aria-hidden="true" />
            <span>Undo</span>
          </button>
        )}
      </header>

      {/* Quick Capture Input */}
      <section aria-label="Quick capture" className="mt-8">
        <form onSubmit={handleCaptureSubmit} className="space-y-3">
          <label htmlFor="inbox-quick-capture" className="sr-only">
            Capture a thought, URL, task, or fast expense
          </label>
          <div className="flex flex-col gap-3 sm:flex-row">
            <input
              ref={inputRef}
              id="inbox-quick-capture"
              type="text"
              value={captureInput}
              onChange={(e) => setCaptureInput(e.target.value)}
              placeholder='Paste a link, jot a task ("Edit reel 45m #video fri"), or log an expense ("12.50 lunch")'
              className="min-h-[48px] flex-1 border border-[rgba(255,214,160,0.24)] bg-surface px-4 text-sm text-text placeholder:text-muted/90 focus:border-ember"
            />
            <button
              type="submit"
              className="inline-flex min-h-[48px] items-center justify-center gap-2 bg-ember px-6 text-sm font-medium text-ink transition-opacity hover:opacity-90"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Capture</span>
            </button>
          </div>

          {/* Live Smart Hint */}
          {parsedCaptureBudget && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-l-2 border-ember bg-surface px-4 py-2.5 text-xs">
              <span className="text-text">
                Detected expense:{' '}
                <span className="font-num text-ember">
                  {formatMinorUnits(
                    parsedCaptureBudget.amountMinor,
                    parsedCaptureBudget.currency,
                    state.settings.hideBudgetAmounts
                  )}
                </span>{' '}
                · {parsedCaptureBudget.description} ({parsedCaptureBudget.suggestedCategory})
              </span>
              <button
                type="button"
                onClick={handleInstantLogBudget}
                className="inline-flex min-h-[44px] items-center gap-1.5 px-3 text-xs font-medium text-ember hover:underline"
              >
                <Receipt className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Log directly to Budget</span>
              </button>
            </div>
          )}

          {!parsedCaptureBudget && parsedCaptureUrl && (
            <p className="text-xs text-muted">
              Detected link: <span className="text-text">{extractDomain(parsedCaptureUrl)}</span> — will be ready to save as Tech Link or Paper.
            </p>
          )}
        </form>

        {statusMessage && (
          <p className="mt-4 text-xs text-ember" role="status" aria-live="polite">
            {statusMessage}
          </p>
        )}
      </section>

      {/* Filter Tabs */}
      <div className="mt-10 flex items-center gap-6 hairline-b" role="tablist" aria-label="Inbox filter">
        <button
          type="button"
          role="tab"
          aria-selected={viewFilter === 'untriaged'}
          onClick={() => setViewFilter('untriaged')}
          className={`inline-flex min-h-[44px] items-center gap-2 border-b-2 px-1 text-sm transition-colors ${
            viewFilter === 'untriaged'
              ? 'border-ember text-text'
              : 'border-transparent text-muted hover:text-text'
          }`}
        >
          <span>Needs triage</span>
          <span
            className={`font-num text-xs ${
              untriagedItems.length > 0 ? 'text-ember' : 'text-muted'
            }`}
          >
            {untriagedItems.length}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={viewFilter === 'triaged'}
          onClick={() => setViewFilter('triaged')}
          className={`inline-flex min-h-[44px] items-center gap-2 border-b-2 px-1 text-sm transition-colors ${
            viewFilter === 'triaged'
              ? 'border-ember text-text'
              : 'border-transparent text-muted hover:text-text'
          }`}
        >
          <span>Triaged</span>
          <span className="font-num text-xs text-muted">{triagedItems.length}</span>
        </button>
      </div>

      {/* Items List */}
      <section className="mt-6" aria-label="Inbox items">
        {visibleItems.length === 0 ? (
          <div className="py-16">
            <p className="font-title-display text-2xl text-text">
              {viewFilter === 'untriaged' ? 'Inbox is clear.' : 'No triaged items yet.'}
            </p>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-muted">
              {viewFilter === 'untriaged'
                ? 'Links shared from your phone, quick thoughts, and fast expenses land here until you sort them.'
                : 'Once you triage an inbox item into a task, link, paper, content idea, or expense, its trail appears here.'}
            </p>
            <button
              type="button"
              onClick={() => {
                setViewFilter('untriaged');
                inputRef.current?.focus();
              }}
              className="mt-6 inline-flex min-h-[44px] items-center border-b border-ember pb-1 text-sm text-text transition-colors hover:text-ember"
            >
              Capture an item
            </button>
          </div>
        ) : (
          <ul className="divide-y divide-white/10">
            {visibleItems.map((item) => {
              const itemUrl = item.url || extractUrl(item.text);
              const parsedBudget = parseQuickBudgetEntry(
                item.text || item.title,
                state.budgetEntries
              );
              const isEditingExpense = expenseItemId === item.id;

              return (
                <li key={item.id} className="py-6 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2.5 text-xs text-muted">
                        <span className="inline-flex items-center gap-1">
                          {item.source === 'share' && (
                            <Share2 className="h-3.5 w-3.5 text-ember" aria-hidden="true" />
                          )}
                          {item.source === 'agent' && (
                            <Sparkles className="h-3.5 w-3.5 text-ember" aria-hidden="true" />
                          )}
                          <span>
                            {item.source === 'share'
                              ? 'Web Share'
                              : item.source === 'agent'
                                ? 'Agent'
                                : 'Capture'}
                          </span>
                        </span>
                        <span>·</span>
                        <span className="font-num">{formatDublinTimestamp(item.createdAt)}</span>
                      </div>

                      <p className="text-base text-text break-words">
                        {item.title || item.text || item.url}
                      </p>

                      {item.text && item.text !== item.title && (
                        <p className="text-sm text-muted break-words">{item.text}</p>
                      )}

                      {itemUrl && (
                        <a
                          href={itemUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs text-muted underline-offset-4 hover:text-ember hover:underline break-all"
                        >
                          <span>{itemUrl}</span>
                          <ArrowUpRight className="h-3 w-3 shrink-0" aria-hidden="true" />
                        </a>
                      )}
                    </div>

                    {item.triagedTo && (
                      <Link
                        href={getDestinationHref(item.triagedTo.entityType)}
                        className="inline-flex min-h-[44px] items-center gap-1.5 border border-[rgba(255,214,160,0.24)] bg-surface px-3 text-xs text-text hover:border-ember hover:text-ember"
                      >
                        <span>Triaged to {item.triagedTo.entityType.replace('_', ' ')}</span>
                        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    )}
                  </div>

                  {/* One-tap Triage Actions */}
                  {!item.triagedTo && (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => handleTriageToTask(item)}
                        className="inline-flex min-h-[44px] items-center gap-1.5 border border-[rgba(255,214,160,0.24)] bg-surface px-3.5 text-xs text-text transition-colors hover:border-ember hover:text-ember"
                      >
                        <CheckSquare className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Turn into Task</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleTriageToLink(item)}
                        disabled={!itemUrl}
                        className="inline-flex min-h-[44px] items-center gap-1.5 border border-[rgba(255,214,160,0.24)] bg-surface px-3.5 text-xs text-text transition-colors hover:border-ember hover:text-ember disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Save as Tech Link</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleTriageToPaper(item)}
                        className="inline-flex min-h-[44px] items-center gap-1.5 border border-[rgba(255,214,160,0.24)] bg-surface px-3.5 text-xs text-text transition-colors hover:border-ember hover:text-ember"
                      >
                        <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Add as Research Paper</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleTriageToContent(item)}
                        className="inline-flex min-h-[44px] items-center gap-1.5 border border-[rgba(255,214,160,0.24)] bg-surface px-3.5 text-xs text-text transition-colors hover:border-ember hover:text-ember"
                      >
                        <Film className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Send to Content Idea</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleTriageToExpense(item)}
                        className="inline-flex min-h-[44px] items-center gap-1.5 border border-[rgba(255,214,160,0.24)] bg-surface px-3.5 text-xs text-text transition-colors hover:border-ember hover:text-ember"
                      >
                        <Receipt className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {parsedBudget
                            ? `Log ${formatMinorUnits(parsedBudget.amountMinor, parsedBudget.currency, state.settings.hideBudgetAmounts)}`
                            : 'Log as Expense'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleArchive(item)}
                        className="inline-flex min-h-[44px] items-center gap-1.5 px-3 text-xs text-muted transition-colors hover:text-ember"
                      >
                        <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Archive</span>
                      </button>
                    </div>
                  )}

                  {/* Inline Expense Drawer if item had no numeric amount */}
                  {isEditingExpense && (
                    <form
                      onSubmit={(e) => handleCommitInlineExpense(item, e)}
                      className="grid gap-3 bg-surface p-4 sm:grid-cols-4 sm:items-end"
                    >
                      <div>
                        <label
                          htmlFor={`exp-amt-${item.id}`}
                          className="block text-xs text-muted"
                        >
                          Amount
                        </label>
                        <input
                          id={`exp-amt-${item.id}`}
                          type="text"
                          inputMode="decimal"
                          value={expenseAmountDraft}
                          onChange={(e) => setExpenseAmountDraft(e.target.value)}
                          placeholder="12.50"
                          className="font-num mt-1 min-h-[44px] w-full border border-[rgba(255,214,160,0.24)] bg-ink px-3 text-sm text-text"
                          required
                        />
                      </div>
                      <div>
                        <label
                          htmlFor={`exp-curr-${item.id}`}
                          className="block text-xs text-muted"
                        >
                          Currency
                        </label>
                        <select
                          id={`exp-curr-${item.id}`}
                          value={expenseCurrencyDraft}
                          onChange={(e) =>
                            setExpenseCurrencyDraft(e.target.value as 'EUR' | 'INR')
                          }
                          className="mt-1 min-h-[44px] w-full border border-[rgba(255,214,160,0.24)] bg-ink px-3 text-sm text-text"
                        >
                          <option value="EUR">EUR (€)</option>
                          <option value="INR">INR (₹)</option>
                        </select>
                      </div>
                      <div>
                        <label
                          htmlFor={`exp-cat-${item.id}`}
                          className="block text-xs text-muted"
                        >
                          Category
                        </label>
                        <input
                          id={`exp-cat-${item.id}`}
                          type="text"
                          value={expenseCategoryDraft}
                          onChange={(e) => setExpenseCategoryDraft(e.target.value)}
                          placeholder="Food & Groceries"
                          className="mt-1 min-h-[44px] w-full border border-[rgba(255,214,160,0.24)] bg-ink px-3 text-sm text-text"
                        />
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="submit"
                          className="min-h-[44px] flex-1 bg-ember px-4 text-xs font-medium text-ink"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setExpenseItemId(null)}
                          className="min-h-[44px] px-3 text-xs text-muted hover:text-text"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  )}

                  {item.triagedTo && (
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => handleArchive(item)}
                        className="inline-flex min-h-[44px] items-center gap-1.5 px-2 text-xs text-muted hover:text-ember"
                      >
                        <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Remove from history</span>
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
