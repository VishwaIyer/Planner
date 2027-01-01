import { createHash, randomUUID } from 'node:crypto';
import { copyFile, mkdir, open, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import path from 'node:path';
import { BACKUP_NAME, type Backup, type KeepReason } from '@/lib/store/fileProtocol';

const FILE = 'planner.json';
const DAILY = /^\d{4}-\d{2}-\d{2}\.json$/;
const DAYS_KEPT = 30;
const RESTORE_COPIES_KEPT = 10;

/** Where the planner is saved on this laptop, or null when saving to a file is switched off. */
export function dataFolder(): string | null {
  const set = process.env.PLANNER_DATA_DIR?.trim();
  if (set === 'off' || process.env.VERCEL) return null;
  return set || path.join(homedir(), 'Planner data');
}

const revOf = (raw: string) => createHash('sha256').update(raw).digest('hex').slice(0, 20);

const isMissing = (err: unknown) => (err as NodeJS.ErrnoException).code === 'ENOENT';

export async function readPlanner(folder: string): Promise<{ raw: string; rev: string; savedAt: string } | null> {
  try {
    const file = path.join(folder, FILE);
    const raw = await readFile(file, 'utf8');
    return { raw, rev: revOf(raw), savedAt: (await stat(file)).mtime.toISOString() };
  } catch (err) {
    if (isMissing(err)) return null;
    throw err;
  }
}

/** Writes beside the file, then swaps it in, so a crash or power cut never leaves half a file. */
async function writeWhole(target: string, raw: string): Promise<void> {
  const draft = `${target}.${randomUUID().slice(0, 8)}.tmp`;
  try {
    await writeFile(draft, raw, 'utf8');
    const handle = await open(draft, 'r+');
    await handle.sync().finally(() => handle.close());
    for (let attempt = 1; ; attempt++) {
      try {
        await rename(draft, target);
        return;
      } catch (err) {
        // Windows refuses for a moment while a virus scanner or editor has the file open.
        if (attempt === 6) throw err;
        await new Promise((resolve) => setTimeout(resolve, 40 * attempt));
      }
    }
  } catch (err) {
    await rm(draft, { force: true });
    throw err;
  }
}

/** One write at a time, so two windows can't both replace the same version. */
let queue: Promise<unknown> = Promise.resolve();
function inTurn<T>(job: () => Promise<T>): Promise<T> {
  const run = queue.then(job, job);
  queue = run.catch(() => undefined);
  return run;
}

const backupFolder = (folder: string) => path.join(folder, 'backups');

function stampedName(reason: KeepReason, now: Date): string {
  return `${reason}-${now.toISOString().slice(0, 23).replace(/[:.]/g, '-')}.json`;
}

/** Removes old daily backups and old before-restore copies. Anything else in the folder is left alone. */
async function tidy(backups: string): Promise<void> {
  const names = (await readdir(backups)).sort().reverse();
  const old = [
    ...names.filter((n) => DAILY.test(n)).slice(DAYS_KEPT),
    ...names.filter((n) => BACKUP_NAME.test(n) && n.startsWith('before-restore-')).slice(RESTORE_COPIES_KEPT),
  ];
  for (const name of old) await rm(path.join(backups, name), { force: true });
}

export type WriteResult =
  | { ok: true; rev: string; savedAt: string }
  | { ok: false; current: { raw: string; rev: string; savedAt: string } };

/**
 * Saves the planner and today's backup. Refused when the file isn't the version this window last saw,
 * so one window can't undo what another has saved.
 */
export function writePlanner(
  folder: string,
  input: { raw: string; baseRev: string | null; dateKey: string; keep?: KeepReason },
  now = new Date(),
): Promise<WriteResult> {
  return inTurn(async () => {
    const backups = backupFolder(folder);
    await mkdir(backups, { recursive: true });
    const current = await readPlanner(folder);
    if (current && current.rev !== input.baseRev) return { ok: false, current };
    if (current && input.keep) {
      await copyFile(path.join(folder, FILE), path.join(backups, stampedName(input.keep, now)));
    }
    await writeWhole(path.join(folder, FILE), input.raw);
    await writeWhole(path.join(backups, `${input.dateKey}.json`), input.raw);
    await tidy(backups);
    return { ok: true, rev: revOf(input.raw), savedAt: now.toISOString() };
  });
}

/** Keeps a copy of something that isn't going to be used, such as what an older browser held. */
export function keepCopy(folder: string, reason: KeepReason, raw: string, now = new Date()): Promise<void> {
  return inTurn(async () => {
    const backups = backupFolder(folder);
    await mkdir(backups, { recursive: true });
    await writeWhole(path.join(backups, stampedName(reason, now)), raw);
  });
}

/** Newest first. */
export async function listBackups(folder: string): Promise<Backup[]> {
  const backups = backupFolder(folder);
  const names = await readdir(backups).catch((err: unknown) => {
    if (isMissing(err)) return [] as string[];
    throw err;
  });
  const list = await Promise.all(
    names
      .filter((name) => BACKUP_NAME.test(name))
      .map(async (name) => ({ name, savedAt: (await stat(path.join(backups, name))).mtime.toISOString() })),
  );
  return list.sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}

/** Only names the planner itself gives its backups are opened, so a request can't reach another file. */
export async function readBackup(folder: string, name: string): Promise<string | null> {
  if (!BACKUP_NAME.test(name)) return null;
  try {
    return await readFile(path.join(backupFolder(folder), name), 'utf8');
  } catch (err) {
    if (isMissing(err)) return null;
    throw err;
  }
}
