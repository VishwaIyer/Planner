'use client';

import { FolderOpen, Upload } from 'lucide-react';
import { useState, type ChangeEvent } from 'react';
import { DashDialog } from '@/components/dashboard/links';
import { CourseImportSchema, type CourseImport } from '@/lib/domain/courses';
import { useSecondBrain } from '@/lib/store/useSecondBrain';

const countTasks = (c: CourseImport['courses'][number]) => c.sections.reduce((n, s) => n + s.tasks.length, 0);

export function ImportCoursesDialog({ open, onClose, onImported }: { open: boolean; onClose: () => void; onImported: (message: string) => void }) {
  const { state, actions } = useSecondBrain();
  const [incoming, setIncoming] = useState<CourseImport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const saved = new Set(state.courses.map((c) => c.id));

  const read = (raw: string) => {
    setIncoming(null);
    setError(null);
    try {
      const parsed = CourseImportSchema.safeParse(JSON.parse(raw));
      if (!parsed.success) {
        const issue = parsed.error.issues[0];
        setError(`That file can’t be read at ${issue?.path.join('.') || 'the start'}: ${issue?.message ?? 'wrong format'}`);
      } else if (parsed.data.courses.length === 0 && parsed.data.guides.length === 0) {
        setError('That file has no courses or guides in it.');
      } else {
        setIncoming(parsed.data);
      }
    } catch {
      setError('That file isn’t valid JSON.');
    }
  };

  const fromLibrary = async () => {
    const res = await fetch('/api/library/import.json').catch(() => null);
    if (res?.ok) read(await res.text());
    else setError('There’s no import.json in this laptop’s library folder.');
  };

  const fromFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) read(await file.text());
  };

  const close = () => {
    setIncoming(null);
    setError(null);
    onClose();
  };

  return (
    <DashDialog open={open} onOpenChange={(o) => !o && close()} title="Import courses">
      <p className="text-sm leading-relaxed text-muted">
        Adds new courses and updates ones you already have. Your ticks, notes and planned days stay as they are.
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        <button type="button" onClick={fromLibrary} className="dash-secondary gap-2">
          <FolderOpen className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
          Add from my library
        </button>
        <label className="dash-secondary cursor-pointer gap-2 focus-within:outline focus-within:outline-2 focus-within:outline-ember">
          <Upload className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
          Choose a file
          <input type="file" accept=".json,application/json" onChange={fromFile} className="sr-only" />
        </label>
      </div>
      {error && <p role="alert" className="mt-4 text-sm text-ember">{error}</p>}
      {incoming && (
        <div className="mt-4">
          <ul className="max-h-[40vh] divide-y divide-[rgba(243,236,228,0.08)] overflow-y-auto hairline-t">
            {incoming.courses.map((c) => (
              <li key={c.id} className="flex items-baseline justify-between gap-3 py-2 text-sm">
                <span className="min-w-0 text-text">{c.name}</span>
                <span className="shrink-0 font-num text-[13px] text-muted">
                  {countTasks(c)} tasks, {saved.has(c.id) ? 'update' : 'new'}
                </span>
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => {
              actions.importCourses(incoming);
              const tasks = incoming.courses.reduce((n, c) => n + countTasks(c), 0);
              onImported(`Imported ${incoming.courses.length} courses with ${tasks} tasks, and ${incoming.guides.length} guides.`);
              close();
            }}
            className="dash-primary mt-4"
          >
            Import {incoming.courses.length} courses and {incoming.guides.length} guides
          </button>
        </div>
      )}
    </DashDialog>
  );
}
