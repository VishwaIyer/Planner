'use client';

import { useState, type FormEvent } from 'react';
import { DashDialog } from '@/components/dashboard/links';
import { parseQuickTask } from '@/lib/domain/quickAdd';
import { useSecondBrain } from '@/lib/store/useSecondBrain';

/** Adds a task to your own list or to a course. It waits in Tasks until you move it to the Weekly planner. */
export function NewTaskDialog({ open, onClose, onAdded }: { open: boolean; onClose: () => void; onAdded: (message: string) => void }) {
  return (
    <DashDialog open={open} onOpenChange={(o) => !o && onClose()} title="Add a task">
      <NewTaskForm
        onClose={onClose}
        onAdded={(message) => {
          onAdded(message);
          onClose();
        }}
      />
    </DashDialog>
  );
}

function NewTaskForm({ onClose, onAdded }: { onClose: () => void; onAdded: (message: string) => void }) {
  const { state, actions } = useSecondBrain();
  const [text, setText] = useState('');
  const [minutes, setMinutes] = useState('');
  const [courseId, setCourseId] = useState('');
  const [sectionId, setSectionId] = useState('');
  const [dueDateKey, setDueDateKey] = useState('');

  const parsed = text.trim() ? parseQuickTask(text, state.goals) : null;
  const course = state.courses.find((c) => c.id === courseId);
  const sections = [...(course?.sections ?? [])].sort((a, b) => a.order - b.order);
  const section = sections.find((s) => s.id === sectionId) ?? sections[0];

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!parsed) return;
    const inSection = section
      ? state.tasks.filter((t) => t.courseId === courseId && t.sectionId === section.id)
      : [];
    actions.addTask({
      title: parsed.title,
      estimateMinutes: minutes ? Math.max(5, Math.min(30_000, Math.round(Number(minutes)) || 45)) : parsed.estimateMinutes,
      energy: parsed.energy,
      tags: parsed.tags,
      goalId: parsed.goalId ?? course?.goalId ?? null,
      dueDateKey: dueDateKey || parsed.dueDateKey,
      ...(course && section
        ? {
            courseId: course.id,
            sectionId: section.id,
            courseOrder: inSection.reduce((max, t) => Math.max(max, t.courseOrder ?? -1), -1) + 1,
          }
        : {}),
    });
    onAdded(`Added ${parsed.title} to ${course ? course.name : 'My own tasks'}.`);
  };

  const field = 'dash-input mt-1.5 w-full';
  return (
    <form onSubmit={submit} className="space-y-4">
      <label className="block text-sm text-text">
        Task
        <input autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder="Revise system design notes" className={field} />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm text-text">
          Minutes
          <input
            type="number"
            min={5}
            max={30000}
            value={minutes}
            onChange={(e) => setMinutes(e.target.value)}
            placeholder={String(parsed?.estimateMinutes ?? 45)}
            className={field}
          />
        </label>
        <label className="block text-sm text-text">
          Due date, optional
          <input type="date" value={dueDateKey} onChange={(e) => setDueDateKey(e.target.value)} className={field} />
        </label>
      </div>
      <label className="block text-sm text-text">
        Put it in
        <select value={courseId} onChange={(e) => setCourseId(e.target.value)} className={field}>
          <option value="">My own tasks</option>
          {state.courses.filter((c) => c.sections.length > 0).map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
      </label>
      {sections.length > 1 && (
        <label className="block text-sm text-text">
          Section
          <select value={section?.id} onChange={(e) => setSectionId(e.target.value)} className={field}>
            {sections.map((s) => (
              <option key={s.id} value={s.id}>{s.title}</option>
            ))}
          </select>
        </label>
      )}
      <p className="text-[13px] leading-relaxed text-muted">It stays in Tasks until you move it to your Weekly planner.</p>
      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={!parsed} className="dash-primary disabled:opacity-40">Add task</button>
        <button type="button" onClick={onClose} className="dash-secondary">Cancel</button>
      </div>
    </form>
  );
}
