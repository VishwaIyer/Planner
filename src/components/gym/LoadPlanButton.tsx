'use client';

import { useState } from 'react';
import { ProgrammeSchema } from '@/lib/schemas';
import { useSecondBrain } from '@/lib/store/useSecondBrain';

const FILE = 'training-plan.json';

/** Reads the plan from this laptop's library folder. Loading it again keeps your weights, tests and ticks. */
export function LoadPlanButton({ label = 'Load my plan', className = 'dash-primary' }: { label?: string; className?: string }) {
  const { actions } = useSecondBrain();
  const [message, setMessage] = useState('');

  const load = async () => {
    setMessage('');
    try {
      const res = await fetch(`/api/library/${FILE}`);
      if (!res.ok) return setMessage(`There’s no ${FILE} in this laptop’s library folder.`);
      const parsed = ProgrammeSchema.safeParse(await res.json());
      if (!parsed.success) {
        const issue = parsed.error.issues[0];
        return setMessage(`The plan can’t be read at ${issue?.path.join('.') || 'the start'}: ${issue?.message ?? 'wrong format'}`);
      }
      actions.loadProgramme(parsed.data);
      setMessage('Plan loaded.');
    } catch {
      setMessage('The plan couldn’t be opened. Try again.');
    }
  };

  return (
    <span className="inline-flex flex-wrap items-center gap-3">
      <button type="button" onClick={load} className={className}>
        {label}
      </button>
      <span role="status" className="text-sm text-text">
        {message}
      </span>
    </span>
  );
}
