import type { SecondBrainState } from '@/lib/schemas';
import { DEFAULT_CHESS_LINKS, DEFAULT_COURSE_TRACKS, DEFAULT_QUICK_LINKS } from './dashboardDefaults';

export const CURRENT_STATE_VERSION = 2;

function addMissing<T extends { id: string }>(existing: T[], defaults: T[]): T[] {
  const ids = new Set(existing.map((x) => x.id));
  return [...existing, ...defaults.filter((d) => !ids.has(d.id))];
}

/**
 * One-time upgrades for data saved by an earlier version of the app.
 * Version 2 adds the dashboard: it becomes the home layout once (the choice is then yours),
 * and the starting links and course platforms are added without touching anything already saved.
 */
export function migrateState(state: SecondBrainState): SecondBrainState {
  if (state.version >= CURRENT_STATE_VERSION) return state;
  return {
    ...state,
    version: CURRENT_STATE_VERSION,
    settings: { ...state.settings, todayLayout: 'dashboard' },
    quickLinks: addMissing(state.quickLinks, DEFAULT_QUICK_LINKS),
    courseTracks: addMissing(state.courseTracks, DEFAULT_COURSE_TRACKS),
    chessLinks: addMissing(state.chessLinks, DEFAULT_CHESS_LINKS),
  };
}
