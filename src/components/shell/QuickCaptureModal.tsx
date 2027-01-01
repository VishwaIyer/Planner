'use client';

import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { useState } from 'react';
import { parseQuickBudgetEntry, parseQuickTask } from '@/lib/domain/quickAdd';
import { getDublinParts } from '@/lib/domain/time';
import { makeId, useSecondBrain } from '@/lib/store/useSecondBrain';

type CaptureMode = 'inbox' | 'task' | 'expense' | 'link';

interface QuickCaptureModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function QuickCaptureModal({ open, onOpenChange }: QuickCaptureModalProps) {
  const { state, actions } = useSecondBrain();
  const [mode, setMode] = useState<CaptureMode>('inbox');
  const [text, setText] = useState('');
  const [url, setUrl] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  const reset = () => {
    setText('');
    setUrl('');
    setNotice(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    const trimmedUrl = url.trim();
    if (!trimmed && !trimmedUrl) return;

    if (mode === 'inbox') {
      actions.addInboxItem({
        title: trimmed || trimmedUrl,
        text: trimmed,
        url: trimmedUrl,
        source: 'capture',
      });
      setNotice('Saved to Capture Inbox.');
    } else if (mode === 'task') {
      const parsed = parseQuickTask(trimmed, state.goals);
      actions.addTask({
        title: parsed.title,
        estimateMinutes: parsed.estimateMinutes,
        goalId: parsed.goalId,
        energy: parsed.energy,
        dueDateKey: parsed.dueDateKey,
        tags: parsed.tags,
        links: trimmedUrl ? [trimmedUrl] : [],
        status: 'pool',
      });
      setNotice(`Added task "${parsed.title}" (${parsed.estimateMinutes}m).`);
    } else if (mode === 'expense') {
      const parsed = parseQuickBudgetEntry(trimmed, state.budgetEntries);
      if (!parsed) {
        setNotice('Format: "12.50 lunch" or "₹450 dinner".');
        return;
      }
      const parts = getDublinParts(new Date());
      const fx =
        parsed.currency === 'EUR' ? 1 : state.settings.defaultEurInrRate;
      const amountMinorEur =
        parsed.currency === 'EUR'
          ? parsed.amountMinor
          : Math.round(parsed.amountMinor / fx);
      const symbol = parsed.currency === 'INR' ? '₹' : '€';
      actions.addBudgetEntry({
        monthKey: parts.dateKey.slice(0, 7),
        dateKey: parts.dateKey,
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
      setNotice(
        `Logged ${symbol}${(parsed.amountMinor / 100).toFixed(2)} (${parsed.suggestedCategory}).`,
      );
    } else if (mode === 'link') {
      const targetUrl = trimmedUrl || trimmed;
      try {
        const parsedUrl = new URL(
          targetUrl.startsWith('http') ? targetUrl : `https://${targetUrl}`,
        );
        actions.upsertTechLink({
          id: makeId('link'),
          url: parsedUrl.toString(),
          title: trimmed && trimmed !== trimmedUrl ? trimmed : parsedUrl.hostname,
          faviconUrl: '',
          domain: parsedUrl.hostname,
          tags: [],
          reason: '',
          readState: 'unread',
          addedAt: new Date().toISOString(),
          lastSurfacedAt: null,
        });
        setNotice('Saved to Tech Links.');
      } catch {
        setNotice('Enter a valid URL (e.g. https://arxiv.org/...).');
        return;
      }
    }

    window.setTimeout(() => {
      reset();
      onOpenChange(false);
    }, 450);
  };

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!next) reset();
        onOpenChange(next);
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-ink/80" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed left-1/2 top-1/2 z-50 w-[min(92vw,520px)] -translate-x-1/2 -translate-y-1/2 rounded-md border border-[rgba(255,214,160,0.21)] bg-raised p-6 text-text shadow-2xl"
        >
          <div className="flex items-center justify-between">
            <Dialog.Title className="font-title-display text-xl text-text">
              Quick capture
            </Dialog.Title>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="Close quick capture"
                className="flex h-11 w-11 items-center justify-center rounded-md text-muted hover:bg-surface hover:text-text"
              >
                <X className="h-4 w-4" strokeWidth={1.5} />
              </button>
            </Dialog.Close>
          </div>

          <div
            role="tablist"
            aria-label="Capture destination"
            className="mt-4 grid grid-cols-4 gap-1 rounded-md bg-ink p-1"
          >
            {(
              [
                ['inbox', 'Inbox'],
                ['task', 'Task'],
                ['expense', 'Expense'],
                ['link', 'Link'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={mode === key}
                onClick={() => {
                  setMode(key);
                  setNotice(null);
                }}
                className={`min-h-[38px] rounded text-xs transition-colors ${
                  mode === key ? 'bg-raised text-text' : 'text-muted hover:text-text'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label htmlFor="quick-capture-text" className="block text-xs text-muted">
                {mode === 'task'
                  ? 'One-line task (e.g. Edit reel for client 45m #video fri)'
                  : mode === 'expense'
                    ? 'Amount & note (e.g. 12.50 lunch or ₹450 dinner)'
                    : mode === 'link'
                      ? 'Title or reason'
                      : 'Note, idea, or link'}
              </label>
              <input
                id="quick-capture-text"
                autoFocus
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={
                  mode === 'task'
                    ? 'Edit reel for client 45m #video fri'
                    : mode === 'expense'
                      ? '12.50 lunch'
                      : mode === 'link'
                        ? 'Attention paper notes'
                        : 'Capture anything — sort it later in Inbox'
                }
                className="mt-1.5 min-h-[44px] w-full rounded-md border border-[rgba(255,214,160,0.21)] bg-surface px-3.5 text-sm text-text placeholder:text-muted/90 focus:border-ember focus:outline-none"
              />
            </div>

            {(mode === 'inbox' || mode === 'task' || mode === 'link') && (
              <div>
                <label htmlFor="quick-capture-url" className="block text-xs text-muted">
                  URL {mode === 'link' ? '(required)' : '(optional)'}
                </label>
                <input
                  id="quick-capture-url"
                  type="url"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://..."
                  className="mt-1.5 min-h-[44px] w-full rounded-md border border-[rgba(255,214,160,0.21)] bg-surface px-3.5 text-sm text-text placeholder:text-muted/90 focus:border-ember focus:outline-none"
                />
              </div>
            )}

            {notice && <p className="text-xs text-ember">{notice}</p>}

            <div className="flex items-center justify-end gap-2 pt-2">
              <Dialog.Close asChild>
                <button
                  type="button"
                  className="min-h-[44px] rounded-md px-4 text-sm text-muted hover:bg-surface hover:text-text"
                >
                  Cancel
                </button>
              </Dialog.Close>
              <button
                type="submit"
                className="min-h-[44px] rounded-md bg-ember px-5 text-sm font-medium text-ink transition-opacity hover:opacity-90"
              >
                Save
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
