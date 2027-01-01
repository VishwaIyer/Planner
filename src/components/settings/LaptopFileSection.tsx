'use client';

import { useCallback, useEffect, useState } from 'react';
import { DashDialog } from '@/components/dashboard/links';
import { PROBLEMS } from '@/components/shell/FileNotice';
import type { Backup } from '@/lib/store/fileProtocol';
import { useSecondBrain } from '@/lib/store/useSecondBrain';

const when = (iso: string) =>
  new Intl.DateTimeFormat('en-IE', {
    timeZone: 'Europe/Dublin', weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false,
  }).format(new Date(iso));

const time = (iso: string) =>
  new Intl.DateTimeFormat('en-IE', { timeZone: 'Europe/Dublin', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })
    .format(new Date(iso));

function kindOf(name: string): string {
  if (name.startsWith('before-restore-')) return 'Just before you restored or reset';
  if (name.startsWith('before-update-')) return 'Just before it was replaced by a newer version';
  if (name.startsWith('from-browser-')) return 'From a browser that held a different copy';
  if (name.startsWith('unreadable-')) return 'Damaged file, kept as it was';
  return 'Daily backup';
}

/** Where the planner is saved on this laptop, and its backups. */
export function LaptopFileSection() {
  const { file, actions } = useSecondBrain();
  const { status, listBackups, readBackup } = file;
  const [backups, setBackups] = useState<Backup[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [asking, setAsking] = useState<Backup | null>(null);
  const [message, setMessage] = useState('');
  const on = status.mode === 'on';

  const refresh = useCallback(async () => {
    try {
      setBackups(await listBackups());
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [listBackups]);

  useEffect(() => {
    if (on) void refresh();
  }, [on, status.savedAt, refresh]);

  if (status.mode === 'starting') return null;

  const restore = async (backup: Backup) => {
    setAsking(null);
    try {
      const result = actions.restoreJson(await readBackup(backup.name));
      setMessage(
        result.ok
          ? `Restored the copy from ${when(backup.savedAt)}. What you had before is in the list too.`
          : 'That backup couldn’t be read, so nothing was changed.',
      );
    } catch {
      setMessage('That backup couldn’t be opened, so nothing was changed.');
    }
  };

  return (
    <section aria-labelledby="settings-file-heading" className="mt-10 hairline-t pt-6">
      <h2 id="settings-file-heading" className="font-title-display text-lg text-text">Saved on this laptop</h2>
      {!on ? (
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted">
          This copy of the planner keeps everything in this browser only. The one on your laptop, opened with the
          Planner icon, also saves to a file.
        </p>
      ) : (
        <>
          <p role="status" className="mt-2 text-sm text-text">
            {status.problem
              ? PROBLEMS[status.problem]
              : status.savedAt
                ? `Every change is saved. Last saved at ${time(status.savedAt)}.`
                : 'Saving starts with your first change.'}
          </p>
          {status.folder && (
            <p className="mt-1 break-words text-sm text-muted">
              Folder: <span className="text-text">{status.folder}</span>. Any browser on this laptop opens the same planner.
            </p>
          )}

          <h3 className="mt-6 text-sm text-text">Backups</h3>
          <p className="mt-1 text-sm text-muted">One for each day you use the planner, for the last 30 of those days.</p>
          {message && <p role="status" className="mt-3 text-sm text-text">{message}</p>}
          {failed ? (
            <div className="mt-3">
              <p className="mb-2 text-sm text-text">The backups couldn’t be listed.</p>
              <button type="button" onClick={() => void refresh()} className="dash-secondary">Try again</button>
            </div>
          ) : backups && backups.length === 0 ? (
            <p className="mt-3 text-sm text-muted">Your first backup is made with your first change.</p>
          ) : (
            <ul className="mt-3 max-h-[420px] divide-y divide-[rgba(243,236,228,0.08)] overflow-y-auto hairline-t">
              {backups?.map((backup) => (
                <li key={backup.name} className="flex items-center justify-between gap-4 py-2 pr-2">
                  <span className="min-w-0">
                    <span className="block font-num text-sm text-text">{when(backup.savedAt)}</span>
                    <span className="block text-[13px] text-muted">{kindOf(backup.name)}</span>
                  </span>
                  {!backup.name.startsWith('unreadable-') && (
                    <button
                      type="button"
                      onClick={() => setAsking(backup)}
                      aria-label={`Restore the copy from ${when(backup.savedAt)}`}
                      className="dash-secondary shrink-0"
                    >
                      Restore
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      <DashDialog open={asking !== null} onOpenChange={(open) => !open && setAsking(null)} title="Restore this backup?">
        {asking && (
          <>
            <p className="text-sm leading-relaxed text-text">
              Your planner goes back to how it was on {when(asking.savedAt)}. Anything you changed after that is taken
              out, but a copy of how it is now is kept in the backups first.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <button type="button" onClick={() => void restore(asking)} className="dash-primary">Restore</button>
              <button type="button" onClick={() => setAsking(null)} className="dash-secondary">Cancel</button>
            </div>
          </>
        )}
      </DashDialog>
    </section>
  );
}
