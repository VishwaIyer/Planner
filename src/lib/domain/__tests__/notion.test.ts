import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseChildren, parseFeed, parseLibrary } from '@/lib/domain/notionFeed';
import { readNotion } from '@/lib/server/notion';
import { requireOwner } from '@/lib/server/requireOwner';
import { migrateState } from '@/lib/store/migrate';
import { createInitialSecondBrainState } from '@/lib/store/seedDefaults';

const text = (v: string) => (v ? [{ plain_text: v }] : []);
function row(kind: string, date: string, english: string, source = 'https://example.com/v', explanation = '') {
  return {
    object: 'page', id: `${kind}-${date}-${english}`, url: 'https://app.notion.com/p/x',
    properties: {
      Title: { id: 'title', type: 'title', title: text('A title') },
      Kind: { id: 'k', type: 'select', select: kind ? { id: '1', name: kind, color: 'gray' } : null },
      Date: { id: 'd', type: 'date', date: { start: date, end: null, time_zone: null } },
      Reference: { id: 'r', type: 'rich_text', rich_text: [...text('Gita '), ...text('2.47')] },
      Original: { id: 'o', type: 'rich_text', rich_text: text('मूल') },
      Hindi: { id: 'h', type: 'rich_text', rich_text: text('हिन्दी') },
      English: { id: 'e', type: 'rich_text', rich_text: text(english) },
      Explanation: { id: 'x', type: 'rich_text', rich_text: text(explanation) },
      Source: { id: 's', type: 'url', url: source },
      Extra: { id: 'n', type: 'number', number: 4 },
    },
  };
}
const list = (...results: unknown[]) => ({ object: 'list', results, has_more: false });

describe('Notion rows', () => {
  it('keeps the newest usable row of each kind', () => {
    const feed = parseFeed(list(
      row('gita', '2027-01-02', ''), // not written yet
      row('gita', '2027-01-01', 'newest'),
      row('tech', '2027-01-01T06:00:00.000+00:00', 'concept'),
      row('gita', '2026-12-31', 'older'),
      row('poem', '2027-01-01', 'unknown kind'),
      { nonsense: true },
    ));
    expect(feed.map((f) => [f.kind, f.dateKey, f.english])).toEqual([
      ['gita', '2027-01-01', 'newest'],
      ['tech', '2027-01-01', 'concept'],
    ]);
    expect(feed[0]?.reference).toBe('Gita 2.47');
  });

  it('shows English only', () => {
    const read = (kind: string, explanation: string, source?: string) =>
      parseFeed(list(row(kind, '2027-01-01', 'words', source, explanation)))[0]!;
    expect(JSON.stringify(read('gita', ''))).not.toMatch(/[\u0900-\u097F]/);
    expect(read('gita', 'Act well. Hindi translation: Dr. A. Rao. English translation: Dr. Tulsi Ram. (The mark after है is in the source.)').explanation)
      .toBe('Act well. English translation: Dr. Tulsi Ram.');
    expect(read('purana', 'Be still. Hindi rendered by Claude from the English.').explanation).toBe('Be still.');
    // A concept can be about Hindi itself.
    const about = 'Why it matters: language policy. Hindi translation of laws is required.';
    expect(read('politics', about).explanation).toBe(about);
    expect(read('veda', '', 'https://xn--j2b3a4c.com/rigveda/1/1/1').sourceUrl).toBe('https://xn--j2b3a4c.com/en/rigveda/1/1/1');
    expect(read('veda', '', 'https://xn--j2b3a4c.com/en/rigveda/1/1/1').sourceUrl).toBe('https://xn--j2b3a4c.com/en/rigveda/1/1/1');
  });

  it('never lets a script address through as a link', () => {
    expect(parseFeed(list(row('gita', '2027-01-01', 'x', 'javascript:alert(1)')))[0]?.sourceUrl).toBe('');
  });

  it('lists library pages with their stage', () => {
    const page = { id: 'p', url: 'https://app.notion.com/p/p', properties: {
      Title: { type: 'title', title: [] }, Stage: { type: 'select', select: { name: 'Reading' } } } };
    expect(parseLibrary(list(page), 'Stage')).toEqual([
      { id: 'p', title: 'Untitled', detail: 'Reading', url: 'https://app.notion.com/p/p' },
    ]);
  });
});

describe('readNotion', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });
  const now = new Date('2027-01-01T09:00:00Z');
  const answer = (pick: (call: number) => Response) => {
    let call = 0;
    const fetchMock = vi.fn(async (_url: string, _init: RequestInit) => pick(call++));
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
  };

  it('does not call Notion without a key', async () => {
    vi.stubEnv('NOTION_API_KEY', '');
    const fetchMock = answer(() => Response.json(list()));
    expect(await readNotion(now, true)).toEqual({ status: 'not_connected' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    [401, 'bad_key'],
    [404, 'not_shared'],
    [429, 'unavailable'],
  ])('explains a %i answer', async (code, status) => {
    vi.stubEnv('NOTION_API_KEY', 'test-key');
    answer(() => Response.json({}, { status: code }));
    expect(await readNotion(now, true)).toEqual({ status });
  });

  it('reads the rest when one database is missing, then reuses the answer', async () => {
    vi.stubEnv('NOTION_API_KEY', 'test-key');
    const fetchMock = answer((n) =>
      n === 3 ? Response.json({}, { status: 404 }) : Response.json(list(...(n === 0 ? [row('gita', '2027-01-01', 'v')] : []))));
    const reply = await readNotion(now, true);
    expect(reply).toMatchObject({ status: 'ok', data: { missing: ['Course Notes'], feed: [{ kind: 'gita' }] } });
    expect(JSON.stringify(reply)).not.toContain('test-key');
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1].body)).filter.date.on_or_before).toBe('2027-01-01');
    await readNotion(new Date(now.getTime() + 60_000));
    expect(fetchMock).toHaveBeenCalledTimes(6);
  });

  it('finds databases inside columns and skips untitled views', async () => {
    vi.stubEnv('NOTION_API_KEY', 'test-key');
    const db = (id: string, title: string) => ({ id, type: 'child_database', child_database: { title } });
    vi.stubGlobal('fetch', vi.fn(async (url: string) =>
      Response.json(list(...(
        url.includes('/blocks/3f629556') ? [{ id: 'cols', type: 'column_list' }]
          : url.includes('/blocks/cols/') ? [{ id: 'left', type: 'column' }]
            : url.includes('/blocks/left/') ? [db('d1', 'Test pillars'), db('d2', '')]
              : []
      )))));
    const reply = await readNotion(now, true);
    expect(reply.status === 'ok' && reply.data.brand.map((x) => x.title)).toEqual(['Test pillars']);
  });
});

describe('requireOwner', () => {
  afterEach(() => vi.unstubAllEnvs());
  const ask = (headers: Record<string, string>) => requireOwner(new Request('http://x/', { headers }))?.status ?? 200;

  it('answers this laptop only', () => {
    expect(ask({ host: 'localhost:3000', 'sec-fetch-site': 'same-origin' })).toBe(200);
    expect(ask({ host: '127.0.0.1:4173' })).toBe(200);
    expect(ask({ host: 'planner.example.com' })).toBe(403);
    expect(ask({ host: 'localhost.example.com' })).toBe(403);
    expect(ask({ host: '192.168.1.5:3000' })).toBe(403);
    expect(ask({ host: 'localhost:3000', 'sec-fetch-site': 'cross-site' })).toBe(403);
    vi.stubEnv('VERCEL', '1');
    expect(ask({ host: 'localhost:3000' })).toBe(403);
  });
});

describe('saved data upgrade', () => {
  it('names the Instagram accounts, but keeps a name or link you changed', () => {
    const fresh = createInitialSecondBrainState('2027-01-01T09:00:00Z');
    const next = migrateState({
      ...fresh, version: 4,
      quickLinks: fresh.quickLinks.map((l) =>
        l.id === 'ql-instagram-1' ? { ...l, label: 'Instagram 1', url: 'https://www.instagram.com/mine/' }
          : l.id === 'ql-instagram-2' ? { ...l, label: 'My chess' }
            : l.id === 'ql-tuf' ? { ...l, url: '' } : l),
    });
    const link = (id: string) => next.quickLinks.find((l) => l.id === id);
    expect(link('ql-instagram-1')).toMatchObject({ label: 'Instagram', url: 'https://www.instagram.com/mine/' });
    expect(link('ql-instagram-2')?.label).toBe('My chess');
    expect(link('ql-tuf')?.url).toBe('');
  });

  it('moves old Notion links to the new workspace, but not one you set yourself', () => {
    const fresh = createInitialSecondBrainState('2027-01-01T09:00:00Z');
    const old: Record<string, string> = {
      'ql-notion-brand': 'https://app.notion.com/p/3445152ff96f80fbad3ef5718c3f0179',
      'ql-notion-papers': 'https://app.notion.com/p/4485152ff96f8178bf6ec0ffa9dc10a5',
      'ql-notion-projects': 'https://mine.example/',
      'ql-notion-notes': '',
    };
    const next = migrateState({
      ...fresh, version: 6, quickLinks: fresh.quickLinks.map((l) => ({ ...l, url: old[l.id] ?? l.url })),
    });
    const url = (id: string) => next.quickLinks.find((l) => l.id === id)?.url;
    const standard = (id: string) => fresh.quickLinks.find((l) => l.id === id)?.url;
    expect(url('ql-notion-brand')).toBe(standard('ql-notion-brand'));
    expect(url('ql-notion-papers')).toBe(standard('ql-notion-papers'));
    expect(url('ql-notion-projects')).toBe('https://mine.example/');
    expect(url('ql-notion-notes')).toBe('');
  });

  it('adds the ChessNova page and keeps every saved link', () => {
    const fresh = createInitialSecondBrainState('2027-01-01T09:00:00Z');
    const quickLinks = fresh.quickLinks
      .filter((l) => l.id !== 'ql-notion-chessnova')
      .map((l) => (l.id === 'ql-instagram-2' ? { ...l, url: 'https://www.instagram.com/mine/' } : l));
    const next = migrateState({ ...fresh, version: 5, quickLinks });
    expect(next.quickLinks.slice(0, quickLinks.length)).toEqual(quickLinks);
    expect(next.quickLinks.slice(quickLinks.length).map((l) => l.id)).toEqual(['ql-notion-chessnova']);
  });

  it('gives each account its own links in version 9, keeping addresses and names you set', () => {
    const fresh = createInitialSecondBrainState('2027-01-01T09:00:00Z');
    const quickLinks = [
      { id: 'ql-instagram-3', label: 'BrewNova Instagram', url: 'https://www.instagram.com/mine/', group: 'content' as const },
      { id: 'ql-notion-brand', label: 'My brand', url: '', group: 'content' as const },
      { id: 'ql-notion-brewnova', label: 'BrewNova in Notion', url: 'https://mine.example/', group: 'content' as const },
    ];
    const next = migrateState({ ...fresh, version: 8, quickLinks });
    expect(next.quickLinks.slice(0, 3)).toEqual([{ ...quickLinks[0], label: 'Instagram' }, quickLinks[1], quickLinks[2]]);
    for (const id of ['ql-claude-vagabond', 'ql-claude-chess', 'ql-claude-vishi', 'ql-muse-vishi', 'ql-notion-vagabond'])
      expect(next.quickLinks.find((l) => l.id === id)).toMatchObject({ url: '' });
  });

  it('fills empty Notion links once and keeps your own choices', () => {
    const fresh = createInitialSecondBrainState('2027-01-01T09:00:00Z');
    const saved = {
      ...fresh, version: 2,
      settings: { ...fresh.settings, todayLayout: 'stage' as const },
      courseTracks: [],
      quickLinks: fresh.quickLinks.map((l) =>
        l.id === 'ql-notion-papers' ? { ...l, url: '' } : l.id === 'ql-notion-notes' ? { ...l, url: 'https://mine.example/' } : l),
    };
    const next = migrateState(saved);
    const url = (id: string) => next.quickLinks.find((l) => l.id === id)?.url;
    expect(url('ql-notion-papers')).toContain('4482955682d381f18e15c80faef29cd2');
    expect(url('ql-notion-notes')).toBe('https://mine.example/');
    expect(url('ql-muse-chess')).toBe('');
    expect(next.settings.todayLayout).toBe('stage');
    expect(next.courseTracks).toEqual([]);
  });
});

it('lists what is inside a Notion page, newest first', () => {
  const block = (id: string, edited: string, more: object) => ({ object: 'block', id, last_edited_time: edited, ...more });
  const items = parseChildren({
    results: [
      block('a-1', '2026-01-01', { type: 'child_page', child_page: { title: 'Older page' } }),
      block('b-2', '2026-05-01', { type: 'child_database', child_database: { title: 'Board' } }),
      block('c-3', '2026-06-01', { type: 'paragraph', paragraph: {} }),
    ],
  });
  expect(items.map((i) => [i.title, i.url])).toEqual([
    ['Board', 'https://app.notion.com/p/b2'],
    ['Older page', 'https://app.notion.com/p/a1'],
  ]);
});
