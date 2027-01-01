import { z } from 'zod';
import { parseChildren, parseFeed, parseLibrary, type NotionData, type NotionReply } from '@/lib/domain/notionFeed';
import { getDublinParts } from '@/lib/domain/time';

/** The four databases on the private "2027 Planner" page. These ids give no access without the key. */
const SOURCES = {
  feed: { name: 'Daily Gyan', id: '44829556-82d3-8145-bf74-000b25bef264' },
  papers: { name: 'Research Papers', id: '44829556-82d3-8195-8306-000b8c8b7c9b' },
  projects: { name: 'Tech Projects', id: '44829556-82d3-8155-8b37-000b4bf5000b' },
  notes: { name: 'Course Notes', id: '44829556-82d3-81e1-b629-000b6396510f' },
} as const;

/** Your own pages, listed in the content cards. */
const PAGES = {
  brand: { name: 'Personal Branding', id: '3f629556-82d3-801d-b412-eaf4bf7d7e0b' },
  chessnova: { name: 'Chess Nova', id: '40429556-82d3-809e-8192-e492c686e463' },
  brewnova: { name: 'BrewNova', id: '80229556-82d3-8211-bbc4-813b0f38699b' },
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

const LayoutSchema = z.object({ id: z.string(), type: z.enum(['column_list', 'column']) });

/** Lists what's inside a page, looking into its columns too. */
async function listInside(key: string, id: string): Promise<{ results: unknown[] }> {
  const { results } = z.object({ results: z.array(z.unknown()) }).parse(await ask(key, id));
  const all: unknown[] = [];
  for (const block of results) {
    const layout = LayoutSchema.safeParse(block);
    if (layout.success) all.push(...(await listInside(key, layout.data.id)).results);
    else all.push(block);
  }
  return { results: all };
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
      step.keep(await (step.body ? ask(key, step.source.id, step.body) : listInside(key, step.source.id)));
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
