import { parseChildren, parseFeed, parseLibrary, type NotionData, type NotionReply } from '@/lib/domain/notionFeed';
import { getDublinParts } from '@/lib/domain/time';

/** The four databases on the private "2027 Planner" page. These ids give no access without the key. */
const SOURCES = {
  feed: { name: 'Daily Gyan', id: '4485152f-f96f-811c-bd8a-000b8b08d4f1' },
  papers: { name: 'Research Papers', id: '4485152f-f96f-8133-ba16-000b876d7881' },
  projects: { name: 'Tech Projects', id: '4485152f-f96f-81ce-9e23-000b4e6837b7' },
  notes: { name: 'Course Notes', id: '4485152f-f96f-81ba-be49-000b92c52dd0' },
} as const;

/** Your own pages, listed in the content cards. */
const PAGES = {
  brand: { name: 'Personal Brand', id: '3445152f-f96f-80fb-ad3e-f5718c3f0179' },
  chessnova: { name: 'ChessNova', id: '35d5152f-f96f-803c-867a-f581a3bc30b0' },
  brewnova: { name: 'BrewNova', id: '3355152f-f96f-80a0-86d6-f5c2351c56ec' },
} as const;

const CACHE_MS = 5 * 60_000;
let cached: { key: string; dateKey: string; at: number; reply: NotionReply } | null = null;

class NotionError extends Error {
  constructor(readonly code: 'bad_key' | 'not_shared' | 'unavailable') {
    super(code);
  }
}

/** With a body, queries a database; without one, lists what's inside a page. */
async function ask(key: string, id: string, body?: object): Promise<unknown> {
  const path = body ? `data_sources/${id}/query` : `blocks/${id}/children?page_size=100`;
  const res = await fetch(`https://api.notion.com/v1/${path}`, {
    method: body ? 'POST' : 'GET',
    headers: {
      Authorization: `Bearer ${key}`,
      // Pinned: from 2026-12-01 this endpoint returns only titles unless every property is listed.
      'Notion-Version': '2026-03-11',
      'Content-Type': 'application/json',
    },
    body: body && JSON.stringify(body),
    cache: 'no-store',
    signal: AbortSignal.timeout(8000),
  });
  if (res.status === 401) throw new NotionError('bad_key');
  if (res.status === 403 || res.status === 404) throw new NotionError('not_shared');
  if (!res.ok) throw new NotionError('unavailable');
  return res.json();
}

/** Reads everything the dashboard needs. Never returns or logs the key. */
export async function readNotion(now = new Date(), fresh = false): Promise<NotionReply> {
  const key = process.env.NOTION_API_KEY?.trim();
  if (!key) return { status: 'not_connected' };

  const { dateKey } = getDublinParts(now);
  if (!fresh && cached?.key === key && cached.dateKey === dateKey && now.getTime() - cached.at < CACHE_MS) {
    return cached.reply;
  }

  const data: NotionData = { feed: [], papers: [], projects: [], notes: [], brand: [], chessnova: [], brewnova: [], missing: [] };
  const latest = { page_size: 3, sorts: [{ timestamp: 'last_edited_time', direction: 'descending' }] };
  const steps: Array<{ source: { name: string; id: string }; body?: object; keep: (r: unknown) => void }> = [
    {
      source: SOURCES.feed,
      body: {
        page_size: 100,
        filter: { property: 'Date', date: { on_or_before: dateKey } },
        sorts: [
          { property: 'Date', direction: 'descending' },
          { timestamp: 'created_time', direction: 'descending' },
        ],
      },
      keep: (r) => void (data.feed = parseFeed(r)),
    },
    { source: SOURCES.papers, body: latest, keep: (r) => void (data.papers = parseLibrary(r, 'Stage')) },
    { source: SOURCES.projects, body: latest, keep: (r) => void (data.projects = parseLibrary(r, 'Stage')) },
    { source: SOURCES.notes, body: latest, keep: (r) => void (data.notes = parseLibrary(r, 'Course')) },
    { source: PAGES.brand, keep: (r) => void (data.brand = parseChildren(r)) },
    { source: PAGES.chessnova, keep: (r) => void (data.chessnova = parseChildren(r)) },
    { source: PAGES.brewnova, keep: (r) => void (data.brewnova = parseChildren(r)) },
  ];

  // One at a time: Notion allows about three queries a second.
  for (const step of steps) {
    try {
      step.keep(await ask(key, step.source.id, step.body));
    } catch (err) {
      if (err instanceof NotionError && err.code === 'not_shared') data.missing.push(step.source.name);
      else return { status: err instanceof NotionError ? err.code : 'unavailable' };
    }
  }
  if (data.missing.length === steps.length) return { status: 'not_shared' };

  const reply: NotionReply = { status: 'ok', data };
  cached = { key, dateKey, at: now.getTime(), reply };
  return reply;
}
