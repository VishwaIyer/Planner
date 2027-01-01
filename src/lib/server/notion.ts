import { parseFeed, parseLibrary, type NotionData, type NotionReply } from '@/lib/domain/notionFeed';
import { getDublinParts } from '@/lib/domain/time';

/** The four databases on the private "2027 Planner" page. These ids give no access without the key. */
const SOURCES = {
  feed: { name: 'Daily Gyan', id: '4485152f-f96f-811c-bd8a-000b8b08d4f1' },
  papers: { name: 'Research Papers', id: '4485152f-f96f-8133-ba16-000b876d7881' },
  projects: { name: 'Tech Projects', id: '4485152f-f96f-81ce-9e23-000b4e6837b7' },
  notes: { name: 'Course Notes', id: '4485152f-f96f-81ba-be49-000b92c52dd0' },
} as const;

const CACHE_MS = 5 * 60_000;
let cached: { key: string; dateKey: string; at: number; reply: NotionReply } | null = null;

class NotionError extends Error {
  constructor(readonly code: 'bad_key' | 'not_shared' | 'unavailable') {
    super(code);
  }
}

async function query(key: string, sourceId: string, body: object): Promise<unknown> {
  const res = await fetch(`https://api.notion.com/v1/data_sources/${sourceId}/query`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${key}`,
      // Pinned: from 2026-12-01 this endpoint returns only titles unless every property is listed.
      'Notion-Version': '2026-03-11',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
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

  const data: NotionData = { feed: [], papers: [], projects: [], notes: [], missing: [] };
  const latest = { page_size: 3, sorts: [{ timestamp: 'last_edited_time', direction: 'descending' }] };
  const steps = [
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
      keep: (r: unknown) => void (data.feed = parseFeed(r)),
    },
    { source: SOURCES.papers, body: latest, keep: (r: unknown) => void (data.papers = parseLibrary(r, 'Stage')) },
    { source: SOURCES.projects, body: latest, keep: (r: unknown) => void (data.projects = parseLibrary(r, 'Stage')) },
    { source: SOURCES.notes, body: latest, keep: (r: unknown) => void (data.notes = parseLibrary(r, 'Course')) },
  ];

  // One at a time: Notion allows about three queries a second.
  for (const step of steps) {
    try {
      step.keep(await query(key, step.source.id, step.body));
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
