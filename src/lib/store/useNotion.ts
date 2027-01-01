'use client';

import { useEffect, useSyncExternalStore } from 'react';
import { NotionDataSchema, NotionReplySchema, type NotionData, type NotionStatus } from '@/lib/domain/notionFeed';

interface NotionState {
  status: NotionStatus | 'loading';
  /** The last data received, kept on this device so the cards still work offline. */
  data: NotionData | null;
}

const SAVED_KEY = 'planner-notion-last-v1';
const REFRESH_MS = 10 * 60_000;
const INITIAL: NotionState = { status: 'loading', data: null };

let current = INITIAL;
let inFlight: Promise<void> | null = null;
let lastLoad = 0;
const listeners = new Set<() => void>();

function set(next: NotionState) {
  current = next;
  listeners.forEach((l) => l());
}

function readSaved(): NotionData | null {
  try {
    const parsed = NotionDataSchema.safeParse(JSON.parse(localStorage.getItem(SAVED_KEY) ?? 'null'));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

async function load(fresh: boolean) {
  lastLoad = Date.now();
  const before = current.data ?? readSaved();
  if (before && !current.data) set({ ...current, data: before });
  try {
    const res = await fetch(`/api/notion${fresh ? '?fresh=1' : ''}`);
    const reply = NotionReplySchema.parse(await res.json());
    if (reply.status !== 'ok') return set({ status: reply.status, data: before });
    set({ status: 'ok', data: reply.data });
    try {
      localStorage.setItem(SAVED_KEY, JSON.stringify(reply.data));
    } catch {
      // A full disk only costs the offline copy.
    }
  } catch {
    set({ status: 'unavailable', data: before });
  }
}

export function refreshNotion(fresh = false): Promise<void> {
  inFlight ??= load(fresh).finally(() => {
    inFlight = null;
  });
  return inFlight;
}

function refreshIfOld() {
  if (document.visibilityState === 'visible' && Date.now() - lastLoad >= REFRESH_MS) void refreshNotion();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function useNotion(): NotionState {
  useEffect(() => {
    refreshIfOld();
    const id = window.setInterval(refreshIfOld, 60_000);
    document.addEventListener('visibilitychange', refreshIfOld);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', refreshIfOld);
    };
  }, []);
  return useSyncExternalStore(subscribe, () => current, () => INITIAL);
}
