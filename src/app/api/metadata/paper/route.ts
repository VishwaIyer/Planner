import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { safeFetchText, validateSafeExternalUrl } from '@/lib/domain/ssrf';
import { requireOwner } from '@/lib/server/requireOwner';

const PaperRequestSchema = z.object({
  query: z.string().trim().min(2).max(500),
});

function extractTag(xml: string, tag: string): string {
  const match = xml.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, 'i'));
  return (match?.[1] ?? '').replace(/\s+/g, ' ').trim();
}

function extractAllTags(xml: string, tag: string): string[] {
  const regex = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, 'gi');
  const results: string[] = [];
  for (const m of xml.matchAll(regex)) {
    const val = (m[1] ?? '').replace(/\s+/g, ' ').trim();
    if (val) results.push(val);
  }
  return results;
}

function extractArxivId(query: string): string | null {
  const direct = query.match(/^(?:arxiv:)?(\d{4}\.\d{4,5}(?:v\d+)?)$/i);
  if (direct?.[1]) return direct[1];
  const fromUrl = query.match(/arxiv\.org\/(?:abs|pdf)\/(\d{4}\.\d{4,5}(?:v\d+)?)/i);
  if (fromUrl?.[1]) return fromUrl[1];
  return null;
}

function extractDoi(query: string): string | null {
  const match = query.match(/(10\.\d{4,9}\/[-._;()/:A-Z0-9]+)/i);
  return match?.[1] ?? null;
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

  const parsed = PaperRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Provide an arXiv ID, DOI, or paper URL.' }, { status: 400 });
  }

  const query = parsed.data.query;

  try {
    // 1. arXiv ID or arXiv URL
    const arxivId = extractArxivId(query);
    if (arxivId) {
      const apiUrl = `https://export.arxiv.org/api/query?id_list=${encodeURIComponent(arxivId)}`;
      const { text } = await safeFetchText(apiUrl, { timeoutMs: 7000, maxBytes: 256 * 1024 });
      const entry = extractTag(text, 'entry');
      if (!entry) {
        return NextResponse.json({ error: 'Paper not found on arXiv.' }, { status: 404 });
      }
      const title = extractTag(entry, 'title');
      const abstract = extractTag(entry, 'summary');
      const published = extractTag(entry, 'published');
      const year = published ? Number(published.slice(0, 4)) || null : null;
      const authorBlocks = extractAllTags(entry, 'author');
      const authors = authorBlocks.map((b) => extractTag(b, 'name')).filter(Boolean);

      return NextResponse.json({
        title: title || `arXiv:${arxivId}`,
        authors,
        abstract,
        year,
        arxivId,
        doi: '',
        url: `https://arxiv.org/abs/${arxivId}`,
      });
    }

    // 2. DOI lookup via Crossref API
    const doi = extractDoi(query);
    if (doi) {
      const apiUrl = `https://api.crossref.org/works/${encodeURIComponent(doi)}`;
      const { text } = await safeFetchText(apiUrl, { timeoutMs: 7000, maxBytes: 256 * 1024 });
      const data = JSON.parse(text) as {
        message?: {
          title?: string[];
          abstract?: string;
          URL?: string;
          author?: Array<{ given?: string; family?: string }>;
          published?: { 'date-parts'?: number[][] };
        };
      };
      const msg = data.message;
      const title = msg?.title?.[0] ?? doi;
      const authors = (msg?.author ?? [])
        .map((a) => [a.given, a.family].filter(Boolean).join(' '))
        .filter(Boolean);
      const abstract = (msg?.abstract ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      const year = msg?.published?.['date-parts']?.[0]?.[0] ?? null;

      return NextResponse.json({
        title,
        authors,
        abstract,
        year,
        arxivId: '',
        doi,
        url: msg?.URL ?? `https://doi.org/${doi}`,
      });
    }

    // 3. Generic safe URL fallback
    const urlCheck = validateSafeExternalUrl(query);
    if (!urlCheck.ok) {
      return NextResponse.json({ error: urlCheck.reason }, { status: 400 });
    }

    const { text, finalUrl } = await safeFetchText(urlCheck.url.toString(), {
      timeoutMs: 6000,
      maxBytes: 256 * 1024,
    });
    const titleMatch =
      text.match(/<meta[^>]+name=["']citation_title["'][^>]+content=["']([^"']+)["']/i) ??
      text.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i) ??
      text.match(/<title[^>]*>([^<]+)<\/title>/i);
    const descMatch =
      text.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i) ??
      text.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i);

    return NextResponse.json({
      title: (titleMatch?.[1] ?? urlCheck.url.hostname).trim(),
      authors: [],
      abstract: (descMatch?.[1] ?? '').trim(),
      year: null,
      arxivId: '',
      doi: '',
      url: finalUrl,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to fetch paper metadata.';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
