import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { safeFetchText, validateSafeExternalUrl } from '@/lib/domain/ssrf';
import { requireOwner } from '@/lib/server/requireOwner';

const LinkRequestSchema = z.object({
  url: z.string().trim().min(4).max(2000),
});

function decodeBasicEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

export async function POST(request: NextRequest) {
  const refused = requireOwner(request);
  if (refused) return refused;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  const parsed = LinkRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Provide a valid http/https URL.' }, { status: 400 });
  }

  const check = validateSafeExternalUrl(parsed.data.url);
  if (!check.ok) {
    return NextResponse.json({ error: check.reason }, { status: 400 });
  }

  try {
    const { text, finalUrl } = await safeFetchText(check.url.toString(), {
      timeoutMs: 6000,
      maxBytes: 256 * 1024,
    });

    const finalParsed = new URL(finalUrl);
    const ogTitle = text.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i)?.[1];
    const htmlTitle = text.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1];
    const iconHref = text.match(
      /<link[^>]+rel=["'][^"']*icon[^"']*["'][^>]+href=["']([^"']+)["']/i
    )?.[1];

    const title = decodeBasicEntities(ogTitle ?? htmlTitle ?? finalParsed.hostname);
    let faviconUrl = `${finalParsed.origin}/favicon.ico`;
    if (iconHref) {
      try {
        faviconUrl = new URL(iconHref, finalParsed).toString();
      } catch {
        // keep default favicon.ico
      }
    }

    return NextResponse.json({
      url: finalUrl,
      title: title || finalParsed.hostname,
      domain: finalParsed.hostname.replace(/^www\./, ''),
      faviconUrl,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to fetch link metadata.';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
