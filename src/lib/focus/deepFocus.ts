import { z } from 'zod';

/** 0 minutes is an open session: it counts up until you stop. */
export const FOCUS_LENGTHS = [25, 50, 90, 0] as const;
/** Background tabs tick about once a minute. A longer gap means the laptop was asleep, so it isn't counted. */
const MAX_GAP_MS = 120_000;
const MAX_OPEN_MS = 12 * 3_600_000;
const STORAGE_KEY = 'deep-focus-v1';

const SessionSchema = z.object({
  status: z.enum(['idle', 'running', 'paused', 'done']),
  minutes: z.number().int().min(0).max(240),
  elapsedMs: z.number().min(0),
  lastTick: z.number(),
  taskId: z.string().nullable(),
  title: z.string(),
});
export type FocusSession = z.infer<typeof SessionSchema>;

export const IDLE: FocusSession = { status: 'idle', minutes: 50, elapsedMs: 0, lastTick: 0, taskId: null, title: '' };

/** Counts the time since the last tick. Pure, so several windows can share one session. */
export function advance(session: FocusSession, now: number): FocusSession {
  if (session.status !== 'running') return session;
  const gap = now - session.lastTick;
  if (gap > MAX_GAP_MS) return { ...session, status: 'paused', lastTick: now };
  const limit = session.minutes > 0 ? session.minutes * 60_000 : MAX_OPEN_MS;
  const elapsedMs = Math.min(limit, session.elapsedMs + Math.max(0, gap));
  return { ...session, elapsedMs, lastTick: now, status: elapsedMs >= limit ? 'done' : 'running' };
}

/** 0 to 1 through a timed session; open sessions have no end, so they go round once an hour. */
export function focusProgress({ status, minutes, elapsedMs }: FocusSession): number {
  if (status === 'idle') return 0;
  return minutes > 0 ? Math.min(1, elapsedMs / (minutes * 60_000)) : (elapsedMs % 3_600_000) / 3_600_000;
}

/** Whole minutes worth logging. Under a minute isn't a session. */
export const loggableMinutes = (session: FocusSession) => Math.floor(session.elapsedMs / 60_000);

// The session lives outside any page, so it keeps running while you move around the planner,
// and in the browser's storage, so a refresh doesn't lose it.
let current: FocusSession = IDLE;
let interval: number | undefined;
let audio: AudioContext | null = null;
const listeners = new Set<() => void>();

function readStored(): FocusSession {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? SessionSchema.parse(JSON.parse(raw)) : IDLE;
  } catch {
    return current;
  }
}

function set(next: FocusSession) {
  current = next;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Storage is full or blocked: the timer still works until the page closes.
  }
  listeners.forEach((l) => l());
}

/** One soft bell. */
function chime() {
  if (!audio) return;
  const at = audio.currentTime;
  for (const [pitch, loud] of [[396, 0.16], [792, 0.06], [1188, 0.025]] as const) {
    const tone = audio.createOscillator();
    const gain = audio.createGain();
    tone.frequency.value = pitch;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(loud, at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 3);
    tone.connect(gain).connect(audio.destination);
    tone.start(at);
    tone.stop(at + 3);
  }
}

function tick() {
  const stored = readStored();
  const next = advance(stored, Date.now());
  if (next !== stored) set(next);
  else if (stored.status !== current.status || stored.elapsedMs !== current.elapsedMs) {
    current = stored; // Another window changed it.
    listeners.forEach((l) => l());
  }
  if (next.status === 'done' && stored.status === 'running') chime();
}

export function subscribeFocus(listener: () => void) {
  listeners.add(listener);
  if (interval === undefined) {
    interval = window.setInterval(tick, 1000);
    queueMicrotask(tick);
  }
  return () => void listeners.delete(listener);
}

export const getFocus = () => current;
export const getServerFocus = () => IDLE;

export const deepFocus = {
  start(input: Pick<FocusSession, 'minutes' | 'taskId' | 'title'>) {
    try {
      audio ??= new AudioContext();
      void audio.resume();
    } catch {
      audio = null; // No sound here: the card still says when the session is done.
    }
    set({ ...input, status: 'running', elapsedMs: 0, lastTick: Date.now() });
  },
  pause() {
    const s = advance(readStored(), Date.now());
    set(s.status === 'running' ? { ...s, status: 'paused' } : s);
  },
  resume() {
    const s = readStored();
    if (s.status === 'paused') set({ ...s, status: 'running', lastTick: Date.now() });
  },
  /** Ends the session and returns it, once, so two windows can't log it twice. */
  finish(): FocusSession {
    const s = advance(readStored(), Date.now());
    set({ ...IDLE, minutes: s.minutes });
    return s;
  },
};
