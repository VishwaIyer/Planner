'use client';

import * as Dialog from '@radix-ui/react-dialog';
import { AlertTriangle, X } from 'lucide-react';
import { useState } from 'react';
import { resolveBlockedRollover } from '@/lib/domain/rollover';
import { getDublinParts } from '@/lib/domain/time';
import type { Task } from '@/lib/schemas';
import { useSecondBrain } from '@/lib/store/useSecondBrain';

interface RolloverBlockerModalProps {
  task: Task | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function getTomorrowDublinDateKey(): string {
  const parts = getDublinParts(new Date());
  const d = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

export function RolloverBlockerModal({
  task,
  open,
  onOpenChange,
}: RolloverBlockerModalProps) {
  const { state, actions } = useSecondBrain();
  const [dropReason, setDropReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (!task) return null;

  const handleDoFirstTomorrow = () => {
    const tomorrow = getTomorrowDublinDateKey();
    actions.updateTask(
      task.id,
      resolveBlockedRollover(task, { action: 'do_first_tomorrow', tomorrowDateKey: tomorrow }),
    );
    actions.scheduleTask({
      taskId: task.id,
      dateKey: tomorrow,
      beforeTaskId: state.dailyPlans[tomorrow]?.blocks[0]?.taskId,
    });
    onOpenChange(false);
  };

  const handleShrink = () => {
    const resolved = resolveBlockedRollover(task, {
      action: 'shrink_to_25m',
    });
    actions.updateTask(task.id, resolved);
    onOpenChange(false);
  };

  const handleDrop = (e: React.FormEvent) => {
    e.preventDefault();
    if (!dropReason.trim()) {
      setError('Add a short reason before dropping.');
      return;
    }
    const resolved = resolveBlockedRollover(task, {
      action: 'drop',
      reason: dropReason.trim(),
    });
    actions.updateTask(task.id, resolved);
    setDropReason('');
    setError(null);
    onOpenChange(false);
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-ink/80" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed left-1/2 top-1/2 z-50 w-[min(92vw,500px)] -translate-x-1/2 -translate-y-1/2 rounded-md border border-[rgba(255,214,160,0.24)] bg-raised p-6 text-text shadow-2xl"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="h-4 w-4 shrink-0 text-ember" strokeWidth={1.6} />
              <Dialog.Title className="font-title-display text-xl text-text">
                Rolled over {task.rolloverCount} times
              </Dialog.Title>
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="Close rollover dialog"
                className="flex h-11 w-11 items-center justify-center rounded-md text-muted hover:bg-surface hover:text-text"
              >
                <X className="h-4 w-4" strokeWidth={1.5} />
              </button>
            </Dialog.Close>
          </div>

          <p className="mt-3 text-sm text-text">{task.title}</p>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            Tasks that roll over three times pause until you make one clear call.
          </p>

          <div className="mt-6 space-y-2.5">
            <button
              type="button"
              onClick={handleDoFirstTomorrow}
              className="flex min-h-[48px] w-full items-center justify-between rounded-md border border-[rgba(255,214,160,0.21)] bg-surface px-4 text-left text-sm text-text transition-colors hover:border-ember"
            >
              <span>Do it first tomorrow</span>
              <span className="text-xs text-ember">Pin slot #1</span>
            </button>

            <button
              type="button"
              onClick={handleShrink}
              className="flex min-h-[48px] w-full items-center justify-between rounded-md border border-[rgba(255,214,160,0.21)] bg-surface px-4 text-left text-sm text-text transition-colors hover:border-ember"
            >
              <span>Shrink to 25 minutes</span>
              <span className="font-num text-xs text-muted">
                {task.estimateMinutes}m → 25m
              </span>
            </button>
          </div>

          <form onSubmit={handleDrop} className="mt-6 hairline-t pt-5">
            <label htmlFor="drop-reason-input" className="block text-xs text-muted">
              Or drop it with a reason
            </label>
            <div className="mt-2 flex gap-2">
              <input
                id="drop-reason-input"
                value={dropReason}
                onChange={(e) => {
                  setDropReason(e.target.value);
                  setError(null);
                }}
                placeholder="No longer aligned with this week's priority..."
                className="min-h-[44px] flex-1 rounded-md border border-[rgba(255,214,160,0.21)] bg-surface px-3 text-sm text-text placeholder:text-muted/90 focus:border-ember focus:outline-none"
              />
              <button
                type="submit"
                className="min-h-[44px] shrink-0 rounded-md border border-[rgba(255,214,160,0.27)] px-4 text-sm text-text transition-colors hover:bg-surface"
              >
                Drop
              </button>
            </div>
            {error && <p className="mt-1.5 text-xs text-ember">{error}</p>}
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
