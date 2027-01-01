import type { SecondBrainState } from '@/lib/schemas';
import { DEFAULT_CHESS_LINKS, DEFAULT_COURSE_TRACKS, DEFAULT_QUICK_LINKS } from './dashboardDefaults';

export const CURRENT_STATE_VERSION = 4;

function addMissing<T extends { id: string }>(existing: T[], defaults: T[]): T[] {
  const ids = new Set(existing.map((x) => x.id));
  return [...existing, ...defaults.filter((d) => !ids.has(d.id))];
}

/**
 * One-time upgrades for data saved by an earlier version of the app.
 * Version 2 adds the dashboard: it becomes the home layout once (the choice is then yours),
 * and the starting links and course platforms are added without touching anything already saved.
 * Version 3 fills in the Notion database links, unless you have already added your own.
 * Version 4 swaps the old default night background for the golden sunrise, once.
 */
export function migrateState(state: SecondBrainState): SecondBrainState {
  if (state.version >= CURRENT_STATE_VERSION) return state;
  const settings = { ...state.settings };
  if (state.version < 2) settings.todayLayout = 'dashboard';
  if (settings.dashboardBackground === 'art') settings.dashboardBackground = 'sunrise';
  return {
    ...state,
    version: CURRENT_STATE_VERSION,
    settings,
    quickLinks: addMissing(state.quickLinks, DEFAULT_QUICK_LINKS).map((link) =>
      link.url === '' ? { ...link, url: DEFAULT_QUICK_LINKS.find((d) => d.id === link.id)?.url ?? '' } : link,
    ),
    courseTracks: state.version >= 2 ? state.courseTracks : addMissing(state.courseTracks, DEFAULT_COURSE_TRACKS),
    chessLinks: state.version >= 2 ? state.chessLinks : addMissing(state.chessLinks, DEFAULT_CHESS_LINKS),
  };
}
