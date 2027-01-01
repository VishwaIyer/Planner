import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseInstagram } from '@/lib/domain/instagramFeed';
import { parseChildren } from '@/lib/domain/notionFeed';
import { readInstagram } from '@/lib/server/instagram';

const DAY = 24 * 60 * 60_000;
const start = Date.parse('2027-01-01T09:00:00Z');
const at = (days: number) => new Date(start + days * DAY);
const profile = { username: 'test.account', followers_count: 1200, media_count: 9 };
const media = {
  data: [
    { id: '1', caption: 'A reel', media_type: 'VIDEO', media_url: 'https://x.cdninstagram.com/v.mp4', permalink: 'https://www.instagram.com/p/1/', timestamp: 't' },
    { id: '2', media_type: 'IMAGE', media_url: 'https://evil.example/p.jpg', permalink: 'javascript:alert(1)', like_count: 3 },
    { nonsense: true },
  ],
};

describe('Instagram answers', () => {
  it('keeps only Instagram addresses and never shows a video file as a picture', () => {
    const read = parseInstagram(profile, media);
    expect(read).toMatchObject({ username: 'test.account', followers: 1200, postCount: 9 });
    expect(read.posts.map((p) => [p.url, p.picture, p.likes])).toEqual([
      ['https://www.instagram.com/p/1/', '', null],
      ['', '', 3],
    ]);
  });
});

describe('readInstagram', () => {
  let dir = '';
  let file = '';
  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), 'ig-'));
    file = path.join(dir, 'tokens');
    for (const k of ['MAIN', 'CHESS', 'BREWNOVA']) vi.stubEnv(`INSTAGRAM_TOKEN_${k}`, '');
  });
  afterEach(async () => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    await rm(dir, { recursive: true });
  });

  const answer = (pick: (url: URL) => Response) => {
    const calls: URL[] = [];
    vi.stubGlobal('fetch', async (u: string) => {
      const url = new URL(u);
      calls.push(url);
      return pick(url);
    });
    return calls;
  };
  const good = (url: URL) => Response.json(url.pathname.endsWith('/media') ? media : profile);

  it('asks for nothing without tokens', async () => {
    const calls = answer(good);
    expect((await readInstagram(at(0), true, file)).main).toEqual({ status: 'not_connected' });
    expect(calls).toEqual([]);
  });

  it('keeps one account working when another token is refused, and never returns a token', async () => {
    vi.stubEnv('INSTAGRAM_TOKEN_MAIN', 'good-token');
    vi.stubEnv('INSTAGRAM_TOKEN_CHESS', 'old-token');
    answer((url) =>
      url.searchParams.get('access_token') === 'old-token' ? Response.json({ error: { code: 190 } }, { status: 400 }) : good(url));
    const replies = await readInstagram(at(0), true, file);
    expect([replies.main.status, replies.chess.status, replies.brewnova.status]).toEqual(['ok', 'bad_key', 'not_connected']);
    expect(JSON.stringify(replies)).not.toContain('token');
  });

  it('does without captions when Instagram refuses them', async () => {
    vi.stubEnv('INSTAGRAM_TOKEN_MAIN', 'a');
    answer((url) =>
      url.searchParams.get('fields')?.includes('caption') ? Response.json({ error: { code: 100 } }, { status: 400 }) : good(url));
    expect((await readInstagram(at(0), true, file)).main.status).toBe('ok');
  });

  it('renews weekly, uses the new token, survives a failed renewal and prefers a newly pasted token', async () => {
    vi.stubEnv('INSTAGRAM_TOKEN_MAIN', 'first');
    let renewal = () => Response.json({ access_token: 'second' });
    const calls = answer((url) => (url.pathname === '/refresh_access_token' ? renewal() : good(url)));
    const used = () => calls.splice(0).map((u) => `${u.pathname === '/refresh_access_token' ? 'renew ' : ''}${u.searchParams.get('access_token')}`);

    await readInstagram(at(0), true, file);
    await readInstagram(at(6), true, file);
    expect(new Set(used())).toEqual(new Set(['first']));
    await readInstagram(at(8), true, file);
    expect(used()).toEqual(['renew first', 'second', 'second']);
    expect(await readFile(file, 'utf8')).toContain('second');

    renewal = () => Response.json({}, { status: 500 });
    expect((await readInstagram(at(16), true, file)).main.status).toBe('ok');
    expect(used()).toEqual(['renew second', 'second', 'second']);
    await readInstagram(at(16.5), true, file);
    expect(used()).toEqual(['second', 'second']);

    vi.stubEnv('INSTAGRAM_TOKEN_MAIN', 'pasted');
    await readInstagram(at(17), true, file);
    expect(used()).toEqual(['pasted', 'pasted']);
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
