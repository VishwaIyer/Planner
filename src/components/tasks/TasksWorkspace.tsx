'use client';

import { Columns3, FileDown, ListTree, Plus } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useMemo, useState, type FormEvent } from 'react';
import { parseQuickTask } from '@/lib/domain/quickAdd';
import { getDublinParts } from '@/lib/domain/time';
import type { Task } from '@/lib/schemas';
import { useSecondBrain } from '@/lib/store/useSecondBrain';
import { TaskBoard } from './TaskBoard';
import { ImportCoursesDialog } from './ImportCoursesDialog';
import { DayPickerDialog } from './Scheduler';
import { TaskBrowser } from './TaskBrowser';
import { TaskDetailDrawer } from './TaskDetailDrawer';

export function TasksWorkspace() {
  const { state, hydrated, actions } = useSecondBrain();
  const courseId = useSearchParams().get('course');
  const [quickInput, setQuickInput] = useState('');
  const [openTaskId, setOpenTaskId] = useState<string | null>(null);
  const [planning, setPlanning] = useState<Task | null>(null);
  const [view, setView] = useState<'courses' | 'board'>('courses');
  const [importing, setImporting] = useState(false);
  const [notice, setNotice] = useState('');
  const todayKey = useMemo(() => getDublinParts(new Date()).dateKey, []);

  const preview = quickInput.trim() ? parseQuickTask(quickInput, state.goals) : null;
  const previewGoal = state.goals.find((g) => g.id === preview?.goalId);

  const handleQuickAdd = (e: FormEvent) => {
    e.preventDefault();
    if (!preview) return;
    actions.addTask({
      title: preview.title,
      estimateMinutes: preview.estimateMinutes,
      goalId: preview.goalId,
      energy: preview.energy,
      dueDateKey: preview.dueDateKey,
      tags: preview.tags,
    });
    setQuickInput('');
    setNotice(`Added ${preview.title} to your own tasks.`);
  };

  return (
    <div className={`mx-auto w-full ${view === 'board' ? 'max-w-7xl' : 'max-w-5xl'} px-5 pb-14 pt-6 sm:px-8 lg:px-12 lg:pt-10`}>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-title-display text-3xl text-text sm:text-4xl">Tasks</h1>
          <p className="mt-1.5 text-sm text-muted">Every course and concept, and everything you add yourself.</p>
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
        </div>
      </header>

      <form onSubmit={handleQuickAdd} className="mt-7">
        <label htmlFor="task-quick-add" className="sr-only">Add a task in one line</label>
        <div className="flex gap-2">
          <input
            id="task-quick-add"
            value={quickInput}
            onChange={(e) => setQuickInput(e.target.value)}
            placeholder="Edit reel for client 45m #video fri"
            className="dash-input min-w-0 flex-1"
          />
          <button type="submit" className="dash-primary shrink-0 gap-1.5">
            <Plus className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            Add
          </button>
        </div>
        <p role="status" className="mt-2 min-h-[18px] font-num text-[13px] text-muted">
          {preview
            ? [preview.title, `${preview.estimateMinutes}m`, preview.energy, previewGoal && `#${previewGoal.shortTag}`, preview.dueDateKey && `due ${preview.dueDateKey}`]
                .filter(Boolean)
                .join(' · ')
            : notice}
        </p>
      </form>

      <div className="mt-4">
        {hydrated && view === 'board' ? (
          <TaskBoard onOpen={setOpenTaskId} />
        ) : hydrated ? (
          <TaskBrowser
            key={courseId}
            todayKey={todayKey}
            initialCourseId={courseId}
            onAdd={setPlanning}
            onOpen={setOpenTaskId}
            empty={
              <div className="mt-8 hairline-t pt-8">
                <p className="text-base text-text">No tasks yet.</p>
                <p className="mt-1.5 max-w-md text-sm leading-relaxed text-muted">
                  Import your courses to list every concept here, or type a task of your own above.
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
      <DayPickerDialog task={planning} todayKey={todayKey} onClose={() => setPlanning(null)} />
      <ImportCoursesDialog open={importing} onClose={() => setImporting(false)} onImported={setNotice} />
    </div>
  );
}
