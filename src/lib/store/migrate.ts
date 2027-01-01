import { ZodError } from 'zod';
import { SecondBrainStateSchema, type SecondBrainState } from '@/lib/schemas';
import { DEFAULT_CHESS_LINKS, DEFAULT_COURSE_TRACKS, DEFAULT_QUICK_LINKS } from './dashboardDefaults';
import { upgradeLegacyRoadmaps } from './legacyRoadmaps';

export const CURRENT_STATE_VERSION = 8;

function addMissing<T extends { id: string }>(existing: T[], defaults: T[]): T[] {
  const ids = new Set(existing.map((x) => x.id));
  return [...existing, ...defaults.filter((d) => !ids.has(d.id))];
}

const OLD_LABELS: Record<string, string> = {
  'ql-instagram-1': 'Instagram 1',
  'ql-instagram-2': 'Instagram 2',
  'ql-instagram-3': 'Instagram 3',
  'ql-notion-brewnova': 'BrewNova',
};

/** The same pages in the Notion workspace used before version 7. */
const OLD_NOTION_PAGES: Record<string, string> = {
  'ql-notion-brand': '3445152ff96f80fbad3ef5718c3f0179',
  'ql-notion-chessnova': '35d5152ff96f803c867af581a3bc30b0',
  'ql-notion-brewnova': '3355152ff96f80a086d6f5c2351c56ec',
  'ql-notion-papers': '4485152ff96f8178bf6ec0ffa9dc10a5',
  'ql-notion-projects': '4485152ff96f81b2807dd7def7c44d44',
  'ql-notion-notes': '4485152ff96f81f89e38e8210f78a71f',
};

const isOldPage = (link: { id: string; url: string }): boolean => {
  const old = OLD_NOTION_PAGES[link.id];
  return old !== undefined && link.url.includes(old);
};

/**
 * One-time upgrades for data saved by an earlier version of the app.
 * Version 2 adds the dashboard: it becomes the home layout once (the choice is then yours),
 * and the starting links and course platforms are added without touching anything already saved.
 * Version 3 fills in the Notion database links, unless you have already added your own.
 * Version 4 swaps the old default night background for the golden sunrise, once.
 * Version 5 names the Instagram accounts, unless you have renamed them yourself.
 * Version 6 adds the ChessNova page in Notion.
 * Version 7 moves the Notion links to the workspace you use now, unless you have set your own.
 * Version 8 turns roadmaps into courses whose steps are tasks (see readSavedState).
 */
export function migrateState(state: SecondBrainState): SecondBrainState {
  if (state.version >= CURRENT_STATE_VERSION) return state;
  const settings = { ...state.settings };
  if (state.version < 2) settings.todayLayout = 'dashboard';
  if (state.version < 4 && settings.dashboardBackground === 'art') settings.dashboardBackground = 'sunrise';
  return {
    ...state,
    version: CURRENT_STATE_VERSION,
    settings,
    quickLinks: state.version >= 7 ? state.quickLinks : addMissing(state.quickLinks, DEFAULT_QUICK_LINKS).map((link) => {
      const standard = DEFAULT_QUICK_LINKS.find((d) => d.id === link.id);
      if (!standard) return link;
      return {
        ...link,
        label: link.label === OLD_LABELS[link.id] ? standard.label : link.label,
        // A link you have cleared since version 3 stays cleared.
        url: (link.url === '' && state.version < 3) || isOldPage(link) ? standard.url : link.url,
      };
    }),
    courseTracks: state.version >= 2 ? state.courseTracks : addMissing(state.courseTracks, DEFAULT_COURSE_TRACKS),
    chessLinks: state.version >= 2 ? state.chessLinks : addMissing(state.chessLinks, DEFAULT_CHESS_LINKS),
  };
}

/** Reads saved data or a backup from any version of the app. Nothing is dropped: data it can't read is an error. */
export function readSavedState(value: unknown): { ok: true; state: SecondBrainState } | { ok: false; error: ZodError } {
  try {
    return { ok: true, state: migrateState(SecondBrainStateSchema.parse(upgradeLegacyRoadmaps(value))) };
  } catch (error) {
    if (error instanceof ZodError) return { ok: false, error };
    throw error;
  }
}
