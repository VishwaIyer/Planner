'use client';

import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { formatDateKey, shortDay } from '@/lib/domain/dayPlan';
import { formatMinutesCompact } from '@/lib/domain/time';
import { useDayLoad, useScheduler } from './Scheduler';
import { TaskBrowser } from './TaskBrowser';

/** The Tasks list as a side panel, adding whatever you choose to one day. It stays open so you can add several. */
export function AddTaskSheet({ dateKey, todayKey, onClose }: { dateKey: string | null; todayKey: string; onClose: () => void }) {
  return (
    <Dialog.Root open={dateKey !== null} onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-ink/75" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed inset-y-0 right-0 z-50 flex w-[min(100vw,560px)] flex-col border-l border-[rgba(255,214,160,0.18)] bg-raised text-text"
        >
          {dateKey && <SheetBody dateKey={dateKey} todayKey={todayKey} />}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function SheetBody({ dateKey, todayKey }: { dateKey: string; todayKey: string }) {
  const isToday = dateKey === todayKey;
  const [added, setAdded] = useState('');
  const { schedule, dialog } = useScheduler(todayKey);
  const { planned, capacity } = useDayLoad(todayKey)(dateKey);

  return (
    <>
      <div className="flex items-start justify-between gap-3 hairline-b px-5 py-4">
        <div>
          <Dialog.Title className="font-title-display text-xl">
            Add to{' '}
            {isToday
              ? 'today'
              : `${formatDateKey(dateKey, { weekday: 'long' })} ${formatDateKey(dateKey, { day: 'numeric' })} ${formatDateKey(dateKey, { month: 'long' })}`}
          </Dialog.Title>
          <p className="mt-1 font-num text-[13px] text-muted">
            {formatMinutesCompact(planned)} of {formatMinutesCompact(capacity)} planned
          </p>
          <p role="status" className="text-[13px] text-text">{added}</p>
        </div>
        <Dialog.Close aria-label="Close" className="dash-icon-button">
          <X className="h-4 w-4" strokeWidth={1.5} />
        </Dialog.Close>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
        <TaskBrowser
          todayKey={todayKey}
          picking
          dayKey={dateKey}
          onAdd={(task) =>
            setAdded(schedule({ task, dateKey }) ? `Added ${task.title} to ${isToday ? 'today' : shortDay(dateKey)}` : '')
          }
          empty={
            <p className="mt-6 text-sm leading-relaxed text-muted">
              Your courses and tasks show here. Type a new task above, or{' '}
              <Link href="/tasks" className="dash-inline-link">bring in your courses</Link>.
            </p>
          }
        />
      </div>
      {dialog}
    </>
  );
}
