'use client';

import { Columns3, FileDown, ListTree, Plus } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import { getDublinParts } from '@/lib/domain/time';
import type { Task } from '@/lib/schemas';
import { useSecondBrain } from '@/lib/store/useSecondBrain';
import { TaskBoard } from './TaskBoard';
import { ImportCoursesDialog } from './ImportCoursesDialog';
import { NewTaskDialog } from './NewTaskDialog';
import { useScheduler } from './Scheduler';
import { TaskBrowser } from './TaskBrowser';
import { TaskDetailDrawer } from './TaskDetailDrawer';

export function TasksWorkspace() {
  const { hydrated } = useSecondBrain();
  const courseId = useSearchParams().get('course');
  const [openTaskId, setOpenTaskId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [view, setView] = useState<'courses' | 'board'>('courses');
  const [importing, setImporting] = useState(false);
  const [notice, setNotice] = useState('');
  const todayKey = useMemo(() => getDublinParts(new Date()).dateKey, []);

  const { schedule, dialog } = useScheduler(todayKey);
  const addToToday = (task: Task) =>
    setNotice(schedule({ task, dateKey: todayKey }) ? `${task.title} is in your Weekly planner.` : '');

  return (
    <div className={`mx-auto w-full ${view === 'board' ? 'max-w-7xl' : 'max-w-5xl'} px-5 pb-14 pt-6 sm:px-8 lg:px-12 lg:pt-10`}>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-title-display text-3xl text-text sm:text-4xl">Tasks</h1>
          <p className="mt-1.5 text-sm text-muted">Every course and concept, and everything you add. Move a task to your Weekly planner when you need it. Chess has <Link href="/chess" className="dash-inline-link">its own page</Link>.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div role="group" aria-label="View" className="inline-flex rounded-md bg-surface p-1">
            {([['courses', 'Courses', ListTree], ['board', 'Board', Columns3]] as const).map(([value, label, Icon]) => (
              <button
                key={value}
                type="button"
                onClick={() => setView(value)}
                aria-pressed={view === value}
                className={`inline-flex min-h-[44px] items-center gap-1.5 rounded px-3.5 text-[13px] ${
                  view === value ? 'bg-raised text-text' : 'text-muted hover:text-text'
                }`}
              >
                <Icon className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                {label}
              </button>
            ))}
          </div>
          <button type="button" onClick={() => setImporting(true)} className="dash-secondary gap-2">
            <FileDown className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
            Import courses
          </button>
          <button type="button" onClick={() => setCreating(true)} className="dash-primary gap-1.5">
            <Plus className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            Add task
          </button>
        </div>
      </header>

      <p role="status" className="mt-4 min-h-[20px] text-[13px] text-text">{notice}</p>

      <div className="mt-4">
        {hydrated && view === 'board' ? (
          <TaskBoard onOpen={setOpenTaskId} />
        ) : hydrated ? (
          <TaskBrowser
            key={courseId}
            area="rest"
            todayKey={todayKey}
            initialCourseId={courseId}
            onAdd={addToToday}
            onOpen={setOpenTaskId}
            empty={
              <div className="mt-8 hairline-t pt-8">
                <p className="text-base text-text">No tasks yet.</p>
                <p className="mt-1.5 max-w-md text-sm leading-relaxed text-muted">
                  Import your courses to list every concept here, or add a task of your own above.
                </p>
                <button type="button" onClick={() => setImporting(true)} className="dash-primary mt-4">
                  Import your courses
                </button>
              </div>
            }
          />
        ) : (
          <div className="min-h-[40vh]" aria-busy="true" />
        )}
      </div>

      <TaskDetailDrawer taskId={openTaskId} onClose={() => setOpenTaskId(null)} />
      <NewTaskDialog open={creating} onClose={() => setCreating(false)} onAdded={setNotice} />
      {dialog}
      <ImportCoursesDialog open={importing} onClose={() => setImporting(false)} onImported={setNotice} />
    </div>
  );
}
