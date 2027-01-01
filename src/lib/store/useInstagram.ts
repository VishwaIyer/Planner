'use client';

import { useEffect, useSyncExternalStore } from 'react';
import {
  INSTAGRAM_ACCOUNTS,
  InstagramRepliesSchema,
  type InstagramAccount,
  type InstagramConnected,
  type InstagramReplies,
  type InstagramReply,
} from '@/lib/domain/instagramFeed';

interface AccountState {
  status: InstagramReply['status'] | 'loading';
  /** The last data received, kept on this device so the cards still work offline. */
  data: InstagramConnected | null;
}
type InstagramState = Record<InstagramAccount, AccountState>;

const SAVED_KEY = 'planner-instagram-last-v1';
const REFRESH_MS = 15 * 60_000;
const INITIAL: InstagramState = {
  main: { status: 'loading', data: null },
  chess: { status: 'loading', data: null },
  brewnova: { status: 'loading', data: null },
};

let current = INITIAL;
let inFlight: Promise<void> | null = null;
let lastLoad = 0;
const listeners = new Set<() => void>();

function set(next: InstagramState) {
  current = next;
  listeners.forEach((l) => l());
}

function readSaved(): InstagramReplies | null {
  try {
    const parsed = InstagramRepliesSchema.safeParse(JSON.parse(localStorage.getItem(SAVED_KEY) ?? 'null'));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

function merge(replies: InstagramReplies | null, before: InstagramState): InstagramState {
  const next = { ...before };
  for (const account of INSTAGRAM_ACCOUNTS) {
    const reply = replies?.[account] ?? { status: 'unavailable' as const };
    // A removed token clears the card; any other problem keeps the last copy.
    const kept = reply.status === 'not_connected' ? null : before[account].data;
    next[account] = { status: reply.status, data: reply.status === 'ok' ? reply : kept };
  }
  return next;
}

async function load(fresh: boolean) {
  lastLoad = Date.now();
  if (INSTAGRAM_ACCOUNTS.every((a) => !current[a].data)) {
    const saved = readSaved();
    if (saved) {
      const shown = merge(saved, current);
      for (const a of INSTAGRAM_ACCOUNTS) shown[a] = { ...shown[a], status: 'loading' };
      set(shown);
    }
  }
  let replies: InstagramReplies | null = null;
  try {
    const res = await fetch(`/api/instagram${fresh ? '?fresh=1' : ''}`);
    replies = InstagramRepliesSchema.parse(await res.json());
  } catch {
    // Shown as "couldn't reach Instagram" below.
  }
  set(merge(replies, current));
  try {
    const keep = Object.fromEntries(
      INSTAGRAM_ACCOUNTS.map((a) => [a, current[a].data ?? { status: 'not_connected' }]),
    );
    localStorage.setItem(SAVED_KEY, JSON.stringify(keep));
  } catch {
    // A full disk only costs the offline copy.
  }
}

export function refreshInstagram(fresh = false): Promise<void> {
  inFlight ??= load(fresh).finally(() => {
    inFlight = null;
  });
  return inFlight;
}

function refreshIfOld() {
  if (document.visibilityState === 'visible' && Date.now() - lastLoad >= REFRESH_MS) void refreshInstagram();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function useInstagram(): InstagramState {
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
