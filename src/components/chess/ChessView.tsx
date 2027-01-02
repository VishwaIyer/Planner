'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import { useScheduler } from '@/components/tasks/Scheduler';
import { TaskBrowser } from '@/components/tasks/TaskBrowser';
import { TaskDetailDrawer } from '@/components/tasks/TaskDetailDrawer';
import { getDublinParts } from '@/lib/domain/time';
import type { Task } from '@/lib/schemas';
import { useSecondBrain } from '@/lib/store/useSecondBrain';

/** Your chess links, and every chess course with its tasks. */
export function ChessView() {
  const { state, hydrated } = useSecondBrain();
  const courseId = useSearchParams().get('course');
  const [openTaskId, setOpenTaskId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const todayKey = useMemo(() => getDublinParts(new Date()).dateKey, []);
  const { schedule, dialog } = useScheduler(todayKey);
  const addToToday = (task: Task) =>
    setNotice(schedule({ task, dateKey: todayKey }) ? `${task.title} is in your Weekly planner.` : '');

  return (
    <div className="mx-auto w-full max-w-5xl px-5 pb-14 pt-6 sm:px-8 lg:px-12 lg:pt-10">
      <header>
        <h1 className="font-title-display text-3xl text-text sm:text-4xl">Chess</h1>
        <p className="mt-1.5 text-sm text-muted">Every chess course and its tasks. Move a task to your Weekly planner when you need it.</p>
        <div className="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-3">
          {state.chessLinks.map((link) => (
            <a key={link.id} href={link.url} target="_blank" rel="noopener noreferrer" className="dash-tile text-text">
              <span className="truncate">{link.label}</span>
            </a>
          ))}
        </div>
      </header>

      <p role="status" className="mt-4 min-h-[20px] text-[13px] text-text">{notice}</p>

      <div className="mt-4">
        {hydrated ? (
          <TaskBrowser
            key={courseId}
            area="chess"
            todayKey={todayKey}
            initialCourseId={courseId}
            onAdd={addToToday}
            onOpen={setOpenTaskId}
            empty={
              <div className="mt-8 hairline-t pt-8">
                <p className="text-base text-text">No chess courses yet.</p>
                <p className="mt-1.5 max-w-md text-sm leading-relaxed text-muted">
                  Import your courses in Tasks, and the chess ones show here.
                </p>
                <Link href="/tasks" className="dash-primary mt-4">
                  Open Tasks
                </Link>
              </div>
            }
          />
        ) : (
          <div className="min-h-[40vh]" aria-busy="true" />
        )}
      </div>

      <TaskDetailDrawer taskId={openTaskId} onClose={() => setOpenTaskId(null)} />
      {dialog}
    </div>
  );
}
