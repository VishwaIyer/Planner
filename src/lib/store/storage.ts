import { TaskSchema, type SecondBrainState, type Task } from '@/lib/schemas';
import type { BrowserNote } from './fileProtocol';
import { CURRENT_STATE_VERSION, readSavedState } from './migrate';

const LOCAL_STORAGE_KEY = 'second-brain-2027-state-v1';
const FILE_NOTE_KEY = 'second-brain-2027-file-note';
const REJECTED_KEY = 'second-brain-2027-unreadable-copy';
const IDB_DB_NAME = 'second-brain-2027-db';
const IDB_STORE_NAME = 'snapshots';
const IDB_KEY = 'primary';

function openIdb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(IDB_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE_NAME)) {
          db.createObjectStore(IDB_STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export interface LoadResult {
  state: SecondBrainState | null;
  /** Saved data that could not be read, exactly as it was stored. */
  rejectedRaw: string | null;
  /** False when unreadable data could not be copied elsewhere, so saving must not overwrite it. */
  safeToSave: boolean;
}

/** Keeps the first unreadable copy untouched; later loads never replace it with something newer. */
function preserveRejected(raw: string): boolean {
  try {
    if (window.localStorage.getItem(REJECTED_KEY) === null) {
      window.localStorage.setItem(REJECTED_KEY, raw);
    }
    return true;
  } catch {
    return false;
  }
}

export function readRejectedCopy(): string | null {
  try {
    return window.localStorage.getItem(REJECTED_KEY);
  } catch {
    return null;
  }
}

export function clearRejectedCopy(): void {
  try {
    window.localStorage.removeItem(REJECTED_KEY);
  } catch {
    // Nothing to clear if storage is unavailable
  }
}

const BLANK_TASK = TaskSchema.parse({ id: '-', title: '-', createdAt: '-', updatedAt: '-' });

/**
 * Leaves out task fields that still hold their default, which reading puts back.
 * Thousands of course tasks would otherwise outgrow localStorage.
 */
export function compactState(state: SecondBrainState): unknown {
  const defaults = Object.entries(BLANK_TASK).map(([key, value]) => [key, JSON.stringify(value)] as const);
  return {
    ...state,
    tasks: state.tasks.map((task) => {
      const kept: Record<string, unknown> = { ...task };
      for (const [key, value] of defaults) {
        if (JSON.stringify(task[key as keyof Task]) === value) delete kept[key];
      }
      return kept;
    }),
  };
}

/** Keeps saved data from an older version as it was, the first time this version opens it. */
async function keepOlderCopy(value: unknown): Promise<void> {
  const version = (value as { version?: unknown } | null)?.version;
  if (typeof version !== 'number' || version >= CURRENT_STATE_VERSION) return;
  const db = await openIdb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    const tx = db.transaction(IDB_STORE_NAME, 'readwrite');
    tx.objectStore(IDB_STORE_NAME).add(value, `before-v${CURRENT_STATE_VERSION}`);
    tx.oncomplete = () => resolve();
    tx.onabort = () => resolve();
  });
}

async function readIdbSnapshot(): Promise<unknown> {
  try {
    const db = await openIdb();
    if (!db) return null;
    return await new Promise<unknown>((resolve) => {
      const tx = db.transaction(IDB_STORE_NAME, 'readonly');
      const getReq = tx.objectStore(IDB_STORE_NAME).get(IDB_KEY);
      getReq.onsuccess = () => resolve(getReq.result ?? null);
      getReq.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

function readLocalSnapshot(): string | null {
  try {
    return window.localStorage.getItem(LOCAL_STORAGE_KEY);
  } catch {
    return null;
  }
}

function parseRaw(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

const savedTime = (value: unknown): string => {
  const at = (value as { updatedAt?: unknown } | null | undefined)?.updatedAt;
  return typeof at === 'string' ? at : '';
};

/** What this browser last knew about the file on the laptop. */
export function readFileNote(): BrowserNote | null {
  try {
    const note = JSON.parse(window.localStorage.getItem(FILE_NOTE_KEY) ?? 'null') as BrowserNote | null;
    return note && typeof note.rev === 'string' ? { rev: note.rev, ahead: note.ahead === true } : null;
  } catch {
    return null;
  }
}

export function writeFileNote(note: BrowserNote): void {
  try {
    window.localStorage.setItem(FILE_NOTE_KEY, JSON.stringify(note));
  } catch {
    // Without a note, the next visit opens the file and keeps this browser's copy as a backup.
  }
}

/** The newer of the IndexedDB and localStorage copies: closing the browser can cut IndexedDB short. Unreadable data is set aside, never discarded. */
export async function loadPersistedState(): Promise<LoadResult> {
  if (typeof window === 'undefined') return { state: null, rejectedRaw: null, safeToSave: false };

  const fromIdb = await readIdbSnapshot();
  const localRaw = readLocalSnapshot();
  const candidates: Array<{ value: unknown; raw: string }> = [];
  if (fromIdb) candidates.push({ value: fromIdb, raw: JSON.stringify(fromIdb) });
  if (localRaw) candidates.push({ value: parseRaw(localRaw), raw: localRaw });

  candidates.sort((a, b) => savedTime(b.value).localeCompare(savedTime(a.value)));

  let safeToSave = true;
  for (const { value, raw } of candidates) {
    const saved = readSavedState(value);
    if (saved.ok) {
      await keepOlderCopy(value);
      return { state: saved.state, rejectedRaw: readRejectedCopy(), safeToSave };
    }
    safeToSave = preserveRejected(raw) && safeToSave;
  }
  return { state: null, rejectedRaw: readRejectedCopy() ?? candidates[0]?.raw ?? null, safeToSave };
}

export async function savePersistedState(state: SecondBrainState): Promise<void> {
  if (typeof window === 'undefined') return;
  const compact = compactState(state);

  try {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(compact));
  } catch {
    // Ignore storage quota errors in restricted browsers; IDB handles larger payloads
  }

  try {
    const db = await openIdb();
    if (db) {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(IDB_STORE_NAME, 'readwrite');
        const store = tx.objectStore(IDB_STORE_NAME);
        store.put(compact, IDB_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    }
  } catch {
    // Ignore IDB errors
  }
}

export interface SyncStatus {
  mode: 'local' | 'firebase';
  connected: boolean;
  userEmail: string | null;
  lastSyncedAt: string | null;
  error: string | null;
}

/**
 * Optional Firebase Auth/Firestore sync adapter.
 * When NEXT_PUBLIC_FIREBASE_* env vars are absent, stays cleanly in local offline-first mode.
 */
export function isFirebaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_FIREBASE_API_KEY &&
      process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID &&
      process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN
  );
}
