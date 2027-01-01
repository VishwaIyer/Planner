import { NextResponse } from 'next/server';

const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;

/**
 * Call first in every API route: returns a refusal, or null when the request may continue.
 *
 * Until Google sign-in exists, only this laptop is answered. The server listens on 127.0.0.1, the
 * Host check stops other sites that point their name at this machine, and the fetch-site check stops
 * other pages open in the same browser. Anywhere else, including a deployed copy, is refused.
 */
export function requireOwner(request: Request): NextResponse | null {
  const host = request.headers.get('host') ?? '';
  const site = request.headers.get('sec-fetch-site');
  const local = !process.env.VERCEL && LOCAL_HOST.test(host);
  const samePage = site === null || site === 'same-origin' || site === 'none';
  if (local && samePage) return null;
  return NextResponse.json({ error: 'Not allowed.' }, { status: 403 });
}
