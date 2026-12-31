import { SecondBrainStateSchema, type SecondBrainState } from '@/lib/schemas';

const LOCAL_STORAGE_KEY = 'second-brain-2027-state-v1';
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

export async function loadPersistedState(): Promise<SecondBrainState | null> {
  if (typeof window === 'undefined') return null;

  // 1. Try IndexedDB first (larger quota, structured offline persistence)
  try {
    const db = await openIdb();
    if (db) {
      const fromIdb = await new Promise<unknown>((resolve) => {
        const tx = db.transaction(IDB_STORE_NAME, 'readonly');
        const store = tx.objectStore(IDB_STORE_NAME);
        const getReq = store.get(IDB_KEY);
        getReq.onsuccess = () => resolve(getReq.result ?? null);
        getReq.onerror = () => resolve(null);
      });
      if (fromIdb) {
        const parsed = SecondBrainStateSchema.safeParse(fromIdb);
        if (parsed.success) return parsed.data;
      }
    }
  } catch {
    // Fall back to localStorage
  }

  // 2. Fallback to localStorage
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return null;
    const parsed = SecondBrainStateSchema.safeParse(JSON.parse(raw));
    if (parsed.success) return parsed.data;
  } catch {
    return null;
  }

  return null;
}

export async function savePersistedState(state: SecondBrainState): Promise<void> {
  if (typeof window === 'undefined') return;

  try {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors in restricted browsers; IDB handles larger payloads
  }

  try {
    const db = await openIdb();
    if (db) {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(IDB_STORE_NAME, 'readwrite');
        const store = tx.objectStore(IDB_STORE_NAME);
        store.put(state, IDB_KEY);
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
