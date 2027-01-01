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

/** The bell for the running session: when it is due on the audio clock, and how to silence it. */
let bell: { at: number; stop: () => void } | null = null;

/** Needs a click or key press first: browsers allow no sound before one. */
function armSound() {
  try {
    audio ??= new AudioContext();
    if (audio.state !== 'running') void audio.resume();
  } catch {
    audio = null; // No sound here: the card still says when the session is done.
  }
}

function silence() {
  bell?.stop();
  bell = null;
}

/** Five clear strikes, starting at a time on the audio clock. */
function ringAt(ctx: AudioContext, at: number) {
  const out = ctx.createGain();
  out.connect(ctx.destination);
  for (let strike = 0; strike < 5; strike++) {
    const from = at + strike * 1.4;
    for (const [pitch, loud, seconds] of [[660, 0.42, 2.2], [1320, 0.2, 1.4], [1980, 0.1, 0.8]] as const) {
      const tone = ctx.createOscillator();
      const gain = ctx.createGain();
      tone.frequency.value = pitch;
      gain.gain.setValueAtTime(0, from);
      gain.gain.linearRampToValueAtTime(loud, from + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, from + seconds);
      tone.connect(gain).connect(out);
      tone.start(from);
      tone.stop(from + seconds);
    }
  }
  bell = { at, stop: () => out.disconnect() };
}

/**
 * Books the bell ahead on the audio clock. Browsers slow the timers of a hidden tab to about once
 * a minute, so waiting for a tick would ring late; the audio clock is always on time.
 */
function bookBell(s: FocusSession) {
  if (s.status === 'paused' || s.status === 'idle') return silence();
  if (audio?.state !== 'running') return;
  if (s.status === 'done') {
    if (!bell) ringAt(audio, audio.currentTime);
    return;
  }
  if (s.minutes === 0) return;
  const at = audio.currentTime + (s.minutes * 60_000 - s.elapsedMs) / 1000;
  if (bell && Math.abs(bell.at - at) < 1.5) return;
  silence();
  ringAt(audio, at);
}

/** After a refresh, the first click or key press makes the bell possible again. */
function onGesture() {
  if (current.status === 'running') armSound();
}

function tick() {
  const stored = readStored();
  const next = advance(stored, Date.now());
  if (next !== stored) set(next);
  else if (stored.status !== current.status || stored.elapsedMs !== current.elapsedMs) {
    current = stored; // Another window changed it.
    listeners.forEach((l) => l());
  }
  if (next.status === 'running' || next.status !== stored.status) bookBell(next);
  else if (next.status !== 'done') silence(); // Paused or ended, perhaps in another window.
}

export function subscribeFocus(listener: () => void) {
  listeners.add(listener);
  if (interval === undefined) {
    interval = window.setInterval(tick, 1000);
    queueMicrotask(tick);
    window.addEventListener('pointerdown', onGesture);
    window.addEventListener('keydown', onGesture);
  }
  return () => void listeners.delete(listener);
}

export const getFocus = () => current;
export const getServerFocus = () => IDLE;

export const deepFocus = {
  start(input: Pick<FocusSession, 'minutes' | 'taskId' | 'title'>) {
    silence();
    armSound();
    set({ ...input, status: 'running', elapsedMs: 0, lastTick: Date.now() });
  },
  pause() {
    silence();
    const s = advance(readStored(), Date.now());
    set(s.status === 'running' ? { ...s, status: 'paused' } : s);
  },
  resume() {
    armSound();
    const s = readStored();
    if (s.status === 'paused') set({ ...s, status: 'running', lastTick: Date.now() });
  },
  /** Ends the session and returns it, once, so two windows can't log it twice. */
  finish(): FocusSession {
    silence();
    const s = advance(readStored(), Date.now());
    set({ ...IDLE, minutes: s.minutes });
    return s;
  },
};
