import type { SecondBrainState } from '@/lib/schemas';
import { chooseCopy, type Backup, type BrowserNote, type KeepReason } from './fileProtocol';
import { CURRENT_STATE_VERSION, readSavedState } from './migrate';
import { compactState } from './storage';

const URL = '/api/planner-file';
const SAVE_DELAY_MS = 300;
const TIMEOUT_MS = 20_000;

export type FileProblem = 'not_running' | 'disk_full' | 'file_error' | 'unreadable';

export interface FileStatus {
  /** `off` where there is no laptop file, such as the copy on the web. */
  mode: 'starting' | 'off' | 'on';
  folder: string | null;
  savedAt: string | null;
  saving: boolean;
  problem: FileProblem | null;
  /** Something worth telling you about how the planner was opened. */
  notice: string | null;
}

export const STARTING: FileStatus = {
  mode: 'starting', folder: null, savedAt: null, saving: false, problem: null, notice: null,
};

/** The planner as shown, and the number of the last change in it. */
export interface Version {
  data: SecondBrainState;
  seq: number;
}

export type Change = (prev: SecondBrainState) => SecondBrainState;

interface SavedFile {
  raw: string;
  rev: string;
  savedAt: string;
}

interface Deps {
  /** Replaces what is on screen with a version from the file. */
  show: (version: Version) => void;
  onStatus: (status: FileStatus) => void;
  readNote: () => BrowserNote | null;
  writeNote: (note: BrowserNote) => void;
  request?: typeof fetch;
}

function readRaw(raw: string): { state: SecondBrainState; older: boolean } | null {
  try {
    const value: unknown = JSON.parse(raw);
    const saved = readSavedState(value);
    if (!saved.ok) return null;
    return { state: saved.state, older: (value as { version: number }).version < CURRENT_STATE_VERSION };
  } catch {
    return null;
  }
}

/**
 * Keeps the planner and the file on this laptop the same.
 *
 * Every change is saved shortly after it is made. If another window saved first, its version is
 * opened and the changes made here are made again on top, so neither window loses anything.
 */
export class FileSync {
  private status = STARTING;
  private rev: string | null = null;
  private latest: Version | null = null;
  /** What the file holds, as the same object that is on screen. Anything else is unsaved. */
  private inFile: SecondBrainState | null = null;
  private unsaved: Array<{ seq: number; change: Change }> = [];
  private keep: KeepReason | undefined;
  /** True when the file couldn't be reached at the start, so it must be compared before saving. */
  private mustCompare = false;
  /** True until the first change, when nothing was saved anywhere: a blank planner isn't worth a file. */
  private blank = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private busy = false;

  constructor(private readonly deps: Deps) {}

  private set(patch: Partial<FileStatus>) {
    const next = { ...this.status, ...patch };
    if ((Object.keys(patch) as Array<keyof FileStatus>).every((k) => this.status[k] === next[k])) return;
    this.status = next;
    this.deps.onStatus(next);
  }

  private async ask(query = '', init?: RequestInit): Promise<{ status: number; body: Record<string, unknown> }> {
    const res = await (this.deps.request ?? fetch)(`${URL}${query}`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(TIMEOUT_MS),
      ...init,
    });
    return { status: res.status, body: (await res.json().catch(() => ({}))) as Record<string, unknown> };
  }

  private send(method: 'PUT' | 'POST', body: object) {
    return this.ask('', { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  }

  private problemFrom(body: Record<string, unknown>): FileProblem {
    return body.error === 'disk_full' ? 'disk_full' : 'file_error';
  }

  /** Returns false when it couldn't be kept. */
  private async keepCopy(reason: KeepReason, raw: string): Promise<boolean> {
    try {
      return (await this.send('POST', { reason, raw })).status === 200;
    } catch {
      return false;
    }
  }

  /** Chooses what to open, given what this browser holds. Null means start new. */
  async open(browser: SecondBrainState | null): Promise<SecondBrainState | null> {
    let reply;
    try {
      reply = await this.ask();
    } catch {
      this.mustCompare = true;
      this.set({ mode: 'on', problem: 'not_running' });
      return browser;
    }
    if (reply.status === 403 || reply.status === 404 || reply.body.enabled === false) {
      this.set({ mode: 'off' });
      return browser;
    }
    if (reply.status !== 200) {
      this.mustCompare = true;
      this.set({ mode: 'on', problem: this.problemFrom(reply.body) });
      return browser;
    }

    const file = (reply.body.file ?? null) as SavedFile | null;
    this.set({ mode: 'on', folder: String(reply.body.folder ?? ''), savedAt: file?.savedAt ?? null });
    const opened = file ? readRaw(file.raw) : null;

    if (file && !opened) {
      if (!(await this.keepCopy('unreadable', file.raw))) {
        this.mustCompare = true;
        this.set({ problem: 'unreadable' });
        return browser;
      }
      this.rev = file.rev;
      const rescued = browser ?? (await this.newestBackup());
      this.blank = rescued === null;
      this.set({
        notice: rescued
          ? 'The planner file couldn’t be read, so your last good copy was opened. The damaged file is in your backups folder.'
          : 'The planner file couldn’t be read and there was no backup to open. The damaged file is in your backups folder.',
      });
      return rescued;
    }

    const choice = chooseCopy({
      file: file && opened ? { rev: file.rev, updatedAt: opened.state.updatedAt } : null,
      browser: browser && { updatedAt: browser.updatedAt },
      note: this.deps.readNote(),
    });
    this.rev = file?.rev ?? null;
    if (choice.use === 'browser') {
      if (choice.keepFile) this.keep = 'before-update';
      return browser;
    }
    if (choice.use === 'new' || !file || !opened) {
      this.blank = true;
      return null;
    }
    if (choice.keepBrowser && browser) {
      if (await this.keepCopy('from-browser', JSON.stringify(compactState(browser)))) {
        this.set({ notice: 'This browser held a different copy of your planner. It’s in Settings, under backups.' });
      } else {
        // Nothing is replaced until both copies are safe.
        this.mustCompare = true;
        this.set({ problem: 'file_error' });
        return browser;
      }
    }
    if (opened.older) this.keep = 'before-update';
    this.inFile = opened.state;
    this.deps.writeNote({ rev: file.rev, ahead: false });
    return opened.state;
  }

  private async newestBackup(): Promise<SecondBrainState | null> {
    for (const { name } of await this.listBackups().catch(() => [] as Backup[])) {
      if (name.startsWith('unreadable-')) continue;
      const raw = await this.readBackup(name).catch(() => null);
      const saved = raw === null ? null : readRaw(raw);
      if (saved) return saved.state;
    }
    return null;
  }

  /** Call when a change is made, before it is on screen. */
  record(seq: number, change: Change) {
    if (this.status.mode !== 'off') this.unsaved.push({ seq, change });
  }

  /** The next save first puts the file as it is now among the backups. */
  keepBeforeNextSave(reason: KeepReason) {
    this.keep = reason;
  }

  /** Call whenever what is on screen has changed. */
  changed(version: Version) {
    this.latest = version;
    if (this.blank) {
      this.blank = false;
      if (version.seq === 0) this.inFile = version.data;
    }
    if (this.status.mode !== 'on' || version.data === this.inFile) return;
    if (this.rev) this.deps.writeNote({ rev: this.rev, ahead: true });
    this.saveSoon(SAVE_DELAY_MS);
  }

  private saveSoon(delay: number) {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.save(), delay);
  }

  private get hasUnsaved() {
    return this.latest !== null && this.latest.data !== this.inFile;
  }

  async save(): Promise<void> {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    const version = this.latest;
    if (this.busy || this.status.mode !== 'on' || !version || !this.hasUnsaved) return;
    this.busy = true;
    this.set({ saving: true });
    try {
      if (this.mustCompare && !(await this.compare(version))) return;
      if (this.latest !== version) return;
      const keep = this.keep;
      const { status, body } = await this.send('PUT', {
        raw: JSON.stringify(compactState(version.data)),
        baseRev: this.rev,
        keep,
      });
      if (status === 409) {
        this.take(body.file as SavedFile);
      } else if (status === 200 && typeof body.rev === 'string') {
        this.rev = body.rev;
        this.inFile = version.data;
        this.unsaved = this.unsaved.filter((u) => u.seq > version.seq);
        if (this.keep === keep) this.keep = undefined;
        this.deps.writeNote({ rev: body.rev, ahead: this.hasUnsaved });
        this.set({ savedAt: String(body.savedAt), problem: null });
      } else {
        this.set({ problem: this.problemFrom(body) });
      }
    } catch {
      this.set({ problem: 'not_running' });
    } finally {
      this.busy = false;
      this.set({ saving: false });
      // After a failure, `check` tries again every few seconds.
      if (this.hasUnsaved && !this.status.problem) this.saveSoon(0);
    }
  }

  /** The file couldn't be reached at the start. Now that it can, makes sure saving won't replace something newer. */
  private async compare(version: Version): Promise<boolean> {
    const { status, body } = await this.ask();
    if (status !== 200) {
      this.set({ problem: this.problemFrom(body) });
      return false;
    }
    this.set({ folder: String(body.folder ?? '') });
    const file = (body.file ?? null) as SavedFile | null;
    if (file && file.rev !== this.deps.readNote()?.rev) {
      const readable = readRaw(file.raw) !== null;
      const kept = await this.keepCopy(
        readable ? 'from-browser' : 'unreadable',
        readable ? JSON.stringify(compactState(version.data)) : file.raw,
      );
      if (!kept) {
        this.set({ problem: 'file_error' });
        return false;
      }
      if (readable) {
        this.mustCompare = false;
        this.take(file);
        this.set({ problem: null });
        return false;
      }
    }
    this.rev = file?.rev ?? null;
    this.mustCompare = false;
    return true;
  }

  /** Opens a newer version of the file, making this window's unsaved changes again on top of it. */
  private take(file: SavedFile) {
    const opened = readRaw(file.raw);
    if (!opened) {
      this.set({ problem: 'unreadable' });
      return;
    }
    const data = this.unsaved.reduce((state, { change }) => change(state), opened.state);
    this.rev = file.rev;
    this.inFile = opened.state;
    this.latest = { data, seq: this.unsaved.at(-1)?.seq ?? this.latest?.seq ?? 0 };
    this.deps.writeNote({ rev: file.rev, ahead: this.hasUnsaved });
    this.set({ savedAt: file.savedAt, problem: null });
    this.deps.show(this.latest);
  }

  /** Looks for changes saved by another window, and tries again after a failed save. */
  async check(): Promise<void> {
    if (this.busy || this.status.mode !== 'on' || !this.latest) return;
    if (this.hasUnsaved) return this.save();
    this.busy = true;
    try {
      const { status, body } = await this.ask(`?rev=${this.rev ?? ''}`);
      if (status !== 200) {
        this.set({ problem: this.problemFrom(body) });
      } else if (body.unchanged) {
        this.set({ problem: null });
      } else if (body.file) {
        this.take(body.file as SavedFile);
      } else if (this.rev) {
        // The file was moved or deleted while the planner was open: write it again.
        this.rev = null;
        this.inFile = null;
      }
    } catch {
      this.set({ problem: 'not_running' });
    } finally {
      this.busy = false;
    }
    if (this.hasUnsaved && !this.status.problem) this.saveSoon(0);
  }

  async listBackups(): Promise<Backup[]> {
    const { status, body } = await this.ask('?backups');
    if (status !== 200 || !Array.isArray(body.backups)) throw new Error('Backups could not be listed.');
    return body.backups as Backup[];
  }

  async readBackup(name: string): Promise<string> {
    const { status, body } = await this.ask(`?backup=${encodeURIComponent(name)}`);
    if (status !== 200 || typeof body.raw !== 'string') throw new Error('That backup could not be opened.');
    return body.raw;
  }

  dismissNotice() {
    this.set({ notice: null });
  }

  stop() {
    if (this.timer) clearTimeout(this.timer);
  }
}
