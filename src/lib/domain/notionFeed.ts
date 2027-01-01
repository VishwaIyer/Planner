import { z } from 'zod';

export const FEED_KINDS = [
  'gita',
  'veda',
  'purana',
  'upanishad',
  'tech',
  'politics',
  'history_geo',
] as const;
export type FeedKind = (typeof FEED_KINDS)[number];

/** Anything that isn't a web address becomes empty, so it can never end up in a link. */
const webUrl = z
  .string()
  .nullish()
  .transform((v) => (v && /^https?:\/\//i.test(v) ? v : ''));

const FeedItemSchema = z.object({
  id: z.string(),
  kind: z.enum(FEED_KINDS),
  dateKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  title: z.string(),
  reference: z.string(),
  english: z.string(),
  explanation: z.string(),
  sourceUrl: webUrl,
});
export type FeedItem = z.infer<typeof FeedItemSchema>;

const LibraryItemSchema = z.object({ id: z.string(), title: z.string(), detail: z.string(), url: webUrl });
export type LibraryItem = z.infer<typeof LibraryItemSchema>;

export const NotionDataSchema = z.object({
  feed: z.array(FeedItemSchema),
  papers: z.array(LibraryItemSchema),
  projects: z.array(LibraryItemSchema),
  notes: z.array(LibraryItemSchema),
  /** What's inside the Personal Brand, ChessNova and BrewNova pages. */
  brand: z.array(LibraryItemSchema).default([]),
  chessnova: z.array(LibraryItemSchema).default([]),
  brewnova: z.array(LibraryItemSchema).default([]),
  /** Databases and pages the key can't see. */
  missing: z.array(z.string()),
});
export type NotionData = z.infer<typeof NotionDataSchema>;

export const NotionReplySchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('ok'), data: NotionDataSchema }),
  z.object({ status: z.literal('not_connected') }),
  z.object({ status: z.literal('bad_key') }),
  z.object({ status: z.literal('not_shared') }),
  z.object({ status: z.literal('unavailable') }),
]);
export type NotionReply = z.infer<typeof NotionReplySchema>;
export type NotionStatus = NotionReply['status'];

// ---------------------------------------------------------------- Reading Notion pages

const Text = z.array(z.object({ plain_text: z.string() }));
const PropertySchema = z.union([
  z.object({ type: z.literal('title'), title: Text }),
  z.object({ type: z.literal('rich_text'), rich_text: Text }),
  z.object({ type: z.literal('select'), select: z.object({ name: z.string() }).nullable() }),
  z.object({ type: z.literal('date'), date: z.object({ start: z.string() }).nullable() }),
  z.object({ type: z.literal('url'), url: z.string().nullable() }),
  z.object({ type: z.string() }).transform(() => null),
]);
const PageSchema = z.object({ id: z.string(), url: z.string(), properties: z.record(PropertySchema) });
const QuerySchema = z.object({ results: z.array(z.unknown()) });

function readText(page: z.infer<typeof PageSchema>, name: string): string {
  const p = page.properties[name];
  if (!p) return '';
  if ('title' in p) return p.title.map((t) => t.plain_text).join('').trim();
  if ('rich_text' in p) return p.rich_text.map((t) => t.plain_text).join('').trim();
  if ('select' in p) return p.select?.name ?? '';
  if ('date' in p) return p.date?.start ?? '';
  if ('url' in p) return p.url ?? '';
  return '';
}

function readPages(response: unknown) {
  return QuerySchema.parse(response).results.flatMap((r) => {
    const page = PageSchema.safeParse(r);
    return page.success ? [page.data] : [];
  });
}

const VERSE_KINDS = new Set(['gita', 'veda', 'purana', 'upanishad']);
const SENTENCE_BREAK = /(?<=[.!?)])(?<!\b(?:Dr|Mr|Mrs|Pt|St|[A-Z])\.)(?=\s+[A-Z("'])/;

/** Takes out a verse's notes on its Hindi translation, which isn't shown. Concepts are left whole. */
function withoutHindiNotes(kind: string, explanation: string): string {
  if (!VERSE_KINDS.has(kind)) return explanation;
  return explanation
    .split(SENTENCE_BREAK)
    .filter((s) => !/^\s*Hindi (translation|rendered)\b/.test(s) && !/[\u0900-\u097F]/.test(s))
    .join('')
    .trim();
}

/** Keeps the newest row of each kind, in English only: any Hindi or Sanskrit in Notion is left there. Expects rows newest first; half-filled rows are skipped. */
export function parseFeed(response: unknown): FeedItem[] {
  const newest = new Map<FeedKind, FeedItem>();
  for (const page of readPages(response)) {
    const item = FeedItemSchema.safeParse({
      id: page.id,
      kind: readText(page, 'Kind'),
      dateKey: readText(page, 'Date').slice(0, 10),
      title: readText(page, 'Title'),
      reference: readText(page, 'Reference'),
      english: readText(page, 'English'),
      explanation: withoutHindiNotes(readText(page, 'Kind'), readText(page, 'Explanation')),
      // The Vedas site opens in Hindi unless the address asks for English.
      sourceUrl: readText(page, 'Source').replace(/^(https:\/\/xn--j2b3a4c\.com\/)(?!en\/)/, '$1en/'),
    });
    if (!item.success || (!item.data.english && !item.data.explanation)) continue;
    if (!newest.has(item.data.kind)) newest.set(item.data.kind, item.data);
  }
  return [...newest.values()];
}

export function parseLibrary(response: unknown, detailProperty: string): LibraryItem[] {
  return readPages(response).map((page) =>
    LibraryItemSchema.parse({
      id: page.id,
      title: readText(page, 'Title') || 'Untitled',
      detail: readText(page, detailProperty),
      url: page.url,
    }),
  );
}

const ChildSchema = z.object({
  id: z.string(),
  last_edited_time: z.string().default(''),
  child_page: z.object({ title: z.string() }).optional(),
  child_database: z.object({ title: z.string() }).optional(),
});

/** The pages and databases directly inside a page, most recently edited first. */
export function parseChildren(response: unknown): LibraryItem[] {
  return QuerySchema.parse(response)
    .results.flatMap((r) => {
      const child = ChildSchema.safeParse(r);
      const inner = child.success ? (child.data.child_page ?? child.data.child_database) : undefined;
      // A view of a database that lives elsewhere has no title of its own.
      return child.success && inner && (child.data.child_page || inner.title.trim()) ? [{ ...child.data, title: inner.title }] : [];
    })
    .sort((a, b) => b.last_edited_time.localeCompare(a.last_edited_time))
    .slice(0, 4)
    .map((c) =>
      LibraryItemSchema.parse({
        id: c.id,
        title: c.title.trim() || 'Untitled',
        detail: '',
        url: `https://app.notion.com/p/${c.id.replaceAll('-', '')}`,
      }),
    );
}
