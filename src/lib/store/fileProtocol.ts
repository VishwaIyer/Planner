/** What the page and the laptop's server say to each other about the saved file. */

/** Why a copy was kept beside the daily backups. */
export type KeepReason = 'before-restore' | 'before-update' | 'from-browser' | 'unreadable';

export interface Backup {
  name: string;
  savedAt: string;
}

export const BACKUP_NAME =
  /^(\d{4}-\d{2}-\d{2}|(before-restore|before-update|from-browser|unreadable)-\d{4}-\d{2}-\d{2}T[\d-]{8,12})\.json$/;

/** What this browser remembers about the file between visits. */
export interface BrowserNote {
  rev: string;
  /** True while this browser holds changes that haven't reached the file. */
  ahead: boolean;
}

export type OpeningChoice =
  /** Use the file. `keepBrowser` sets this browser's different copy aside first. */
  | { use: 'file'; keepBrowser: boolean }
  /** Use this browser's copy and save it. `keepFile` sets the file's version aside first. */
  | { use: 'browser'; keepFile: boolean }
  /** Nothing saved anywhere yet. */
  | { use: 'new' };

/** Decides which copy to open. Whenever two copies differ, the one not used is kept as a backup. */
export function chooseCopy(input: {
  file: { rev: string; updatedAt: string } | null;
  browser: { updatedAt: string } | null;
  note: BrowserNote | null;
}): OpeningChoice {
  const { file, browser, note } = input;
  if (!file) return browser ? { use: 'browser', keepFile: false } : { use: 'new' };
  if (!browser) return { use: 'file', keepBrowser: false };
  // A browser that has never used the file: the file is the planner, and the old copy is kept.
  if (!note) return { use: 'file', keepBrowser: true };
  if (!note.ahead) return { use: 'file', keepBrowser: false };
  if (note.rev === file.rev) return { use: 'browser', keepFile: false };
  return browser.updatedAt > file.updatedAt ? { use: 'browser', keepFile: true } : { use: 'file', keepBrowser: true };
}
