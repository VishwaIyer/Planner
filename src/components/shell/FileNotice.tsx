'use client';

import type { FileProblem } from '@/lib/store/fileSync';
import { useSecondBrain } from '@/lib/store/useSecondBrain';

export const PROBLEMS: Record<FileProblem, string> = {
  not_running: 'The planner has stopped running. Open it again with the Planner icon on your desktop.',
  disk_full: 'Your laptop is out of space. Free some up and saving carries on by itself.',
  file_error: 'The planner file couldn’t be opened or changed. Another program may be using it.',
  unreadable: 'The planner file is damaged, so it hasn’t been touched. You can restore a backup in Settings.',
};

/** Shown on every page whenever changes aren't reaching the file on this laptop. */
export function FileNotice() {
  const { file } = useSecondBrain();
  const { problem, notice } = file.status;
  if (problem) {
    return (
      <div role="alert" className="hairline-b relative z-10 bg-surface px-5 py-3 sm:px-8">
        <p className="text-sm text-text">
          <strong className="font-medium text-ember">Your changes aren’t reaching the file on your laptop.</strong>{' '}
          {PROBLEMS[problem]} Until then they’re kept in this browser.
        </p>
        <button type="button" onClick={file.retry} className="dash-secondary mt-2">Try again</button>
      </div>
    );
  }
  if (!notice) return null;
  return (
    <div role="status" className="hairline-b relative z-10 flex flex-wrap items-center justify-between gap-3 bg-surface px-5 py-3 sm:px-8">
      <p className="text-sm text-text">{notice}</p>
      <button type="button" onClick={file.dismissNotice} className="dash-secondary">OK</button>
    </div>
  );
}
