import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import {
  INSTAGRAM_ACCOUNTS,
  parseInstagram,
  type InstagramAccount,
  type InstagramReplies,
  type InstagramReply,
} from '@/lib/domain/instagramFeed';

const API = 'https://graph.instagram.com';
const VERSION = 'v27.0';
const TOKEN_ENV: Record<InstagramAccount, string> = {
  main: 'INSTAGRAM_TOKEN_MAIN',
  chess: 'INSTAGRAM_TOKEN_CHESS',
  brewnova: 'INSTAGRAM_TOKEN_BREWNOVA',
};
const CACHE_MS = 10 * 60_000;
/** Tokens last 60 days and can be renewed once they are a day old. */
const RENEW_AFTER_MS = 7 * 24 * 60 * 60_000;
const RETRY_RENEW_MS = 24 * 60 * 60_000;

/**
 * Instagram replaces a token when it is renewed, so the newest ones are kept in this file.
 * Git ignores it (*.local). `from` identifies the token in .env.local it grew out of:
 * paste a different one there and the saved copy is dropped.
 */
const SAVED_FILE = path.join(process.cwd(), '.instagram-tokens.local');
const SavedSchema = z.record(z.object({ from: z.string(), token: z.string(), renewedAt: z.number(), triedAt: z.number() }));
type Saved = z.infer<typeof SavedSchema>;

class InstagramError extends Error {
  constructor(readonly code: 'bad_key' | 'unavailable') {
    super(code);
  }
}

/** Errors never carry the address, because Instagram puts the token in it. */
async function get(pathname: string, params: Record<string, string>): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(`${API}${pathname}?${new URLSearchParams(params)}`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    throw new InstagramError('unavailable');
  }
  const body: unknown = await res.json().catch(() => null);
  if (res.ok) return body;
  const code = z.object({ error: z.object({ code: z.number() }) }).safeParse(body);
  // 190 is Meta's code for a token that is wrong, expired or withdrawn.
  throw new InstagramError(res.status === 401 || (code.success && code.data.error.code === 190) ? 'bad_key' : 'unavailable');
}

async function readSaved(file: string): Promise<Saved> {
  try {
    return SavedSchema.parse(JSON.parse(await readFile(file, 'utf8')));
  } catch {
    return {};
  }
}

/** Returns the newest token for an account, renewing it about once a week. */
async function currentToken(account: InstagramAccount, pasted: string, saved: Saved, now: number) {
  const from = createHash('sha256').update(pasted).digest('hex').slice(0, 16);
  let entry = saved[account];
  if (entry?.from !== from) {
    entry = { from, token: pasted, renewedAt: now, triedAt: now };
    saved[account] = entry;
    return { token: entry.token, changed: true };
  }
  if (now - entry.renewedAt < RENEW_AFTER_MS || now - entry.triedAt < RETRY_RENEW_MS) {
    return { token: entry.token, changed: false };
  }
  entry.triedAt = now;
  try {
    const answer = z
      .object({ access_token: z.string().min(1) })
      .parse(await get('/refresh_access_token', { grant_type: 'ig_refresh_token', access_token: entry.token }));
    entry.token = answer.access_token;
    entry.renewedAt = now;
  } catch {
    // The present token still works until its 60 days are up; try again tomorrow.
  }
  return { token: entry.token, changed: true };
}

async function readAccount(token: string): Promise<InstagramReply> {
  try {
    const profile = await get(`/${VERSION}/me`, { fields: 'username,followers_count,media_count', access_token: token });
    const fields = 'id,media_type,media_url,thumbnail_url,permalink,timestamp,like_count,comments_count';
    const media = (list: string) => get(`/${VERSION}/me/media`, { fields: list, limit: '3', access_token: token });
    // Meta's docs disagree on whether captions are offered with this kind of sign-in, so do without if refused.
    const posts = await media(`caption,${fields}`).catch((err: unknown) => {
      if (err instanceof InstagramError && err.code === 'bad_key') throw err;
      return media(fields);
    });
    return parseInstagram(profile, posts);
  } catch (err) {
    return { status: err instanceof InstagramError ? err.code : 'unavailable' };
  }
}

let cached: { keys: string; at: number; replies: InstagramReplies } | null = null;

/** Reads the three accounts. One failing never hides the others. Never returns or logs a token. */
export async function readInstagram(now = new Date(), fresh = false, file = SAVED_FILE): Promise<InstagramReplies> {
  const pasted = INSTAGRAM_ACCOUNTS.map((a) => process.env[TOKEN_ENV[a]]?.trim() ?? '');
  const keys = pasted.join('|');
  const at = now.getTime();
  if (!fresh && cached?.keys === keys && at - cached.at < CACHE_MS) return cached.replies;

  const replies: InstagramReplies = {
    main: { status: 'not_connected' },
    chess: { status: 'not_connected' },
    brewnova: { status: 'not_connected' },
  };
  if (pasted.some(Boolean)) {
    const saved = await readSaved(file);
    let changed = false;
    await Promise.all(
      INSTAGRAM_ACCOUNTS.map(async (account, i) => {
        const key = pasted[i];
        if (!key) return;
        const current = await currentToken(account, key, saved, at);
        changed ||= current.changed;
        replies[account] = await readAccount(current.token);
      }),
    );
    if (changed) await writeFile(file, JSON.stringify(saved), { mode: 0o600 }).catch(() => undefined);
  }
  // A failed read isn't kept, so the next visit tries again.
  if (INSTAGRAM_ACCOUNTS.every((a) => replies[a].status !== 'unavailable')) cached = { keys, at, replies };
  return replies;
}
