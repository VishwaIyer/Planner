'use client';

import React, { useMemo, useState } from 'react';
import {
  Check,
  ExternalLink,
  Globe,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import type { TechLink } from '@/lib/schemas';
import { makeId, useSecondBrain } from '@/lib/store/useSecondBrain';
import { getDublinParts } from '@/lib/domain/time';

const READ_STATE_LABELS: Record<TechLink['readState'], string> = {
  unread: 'Unread',
  reading: 'Reading',
  read: 'Read',
};

function nextReadState(current: TechLink['readState']): TechLink['readState'] {
  if (current === 'unread') return 'reading';
  if (current === 'reading') return 'read';
  return 'unread';
}

function extractDomain(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

function hashDateKey(dateKey: string): number {
  let h = 0;
  for (let i = 0; i < dateKey.length; i++) {
    h = (h * 31 + dateKey.charCodeAt(i)) >>> 0;
  }
  return h;
}

export function LinksView() {
  const { state, actions } = useSecondBrain();
  const [urlInput, setUrlInput] = useState('');
  const [titleInput, setTitleInput] = useState('');
  const [faviconUrl, setFaviconUrl] = useState('');
  const [tagsRaw, setTagsRaw] = useState('');
  const [reason, setReason] = useState('');
  const [fetching, setFetching] = useState(false);
  const [fetchHint, setFetchHint] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [readFilter, setReadFilter] = useState<TechLink['readState'] | 'all'>('all');
  const [pickOffset, setPickOffset] = useState(0);

  const todayKey = useMemo(() => getDublinParts().dateKey, []);

  // Quiet "One for today" resurface pick from unread/reading links
  const unreadPool = useMemo(
    () => state.techLinks.filter((l) => l.readState !== 'read'),
    [state.techLinks]
  );

  const oneForToday = useMemo(() => {
    if (unreadPool.length === 0) return null;
    const idx = (hashDateKey(todayKey) + pickOffset) % unreadPool.length;
    return unreadPool[idx] ?? null;
  }, [unreadPool, todayKey, pickOffset]);

  const filteredLinks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return state.techLinks.filter((link) => {
      if (readFilter !== 'all' && link.readState !== readFilter) return false;
      if (!q) return true;
      return (
        link.title.toLowerCase().includes(q) ||
        link.domain.toLowerCase().includes(q) ||
        link.reason.toLowerCase().includes(q) ||
        link.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [state.techLinks, searchQuery, readFilter]);

  async function handleFetchUrl() {
    const raw = urlInput.trim();
    if (!raw) return;
    const normalized = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    setUrlInput(normalized);
    setFetching(true);
    setFetchHint(null);
    try {
      let res = await fetch('/api/metadata/link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: normalized }),
      });
      if (res.status === 405) {
        res = await fetch(`/api/metadata/link?url=${encodeURIComponent(normalized)}`);
      }
      if (!res.ok) throw new Error(`Status ${res.status}`);
      const payload = (await res.json()) as {
        title?: string;
        favicon?: string;
        faviconUrl?: string;
        data?: { title?: string; favicon?: string; faviconUrl?: string };
      };
      const data = payload.data ?? payload;
      if (data.title) setTitleInput(data.title);
      if (data.faviconUrl || data.favicon) {
        setFaviconUrl(data.faviconUrl ?? data.favicon ?? '');
      }
      setFetchHint('Title fetched.');
    } catch {
      if (!titleInput.trim()) {
        setTitleInput(extractDomain(normalized) || normalized);
      }
      setFetchHint('Could not fetch page title — enter a title manually.');
    } finally {
      setFetching(false);
    }
  }

  function handleSaveLink(e: React.FormEvent) {
    e.preventDefault();
    const raw = urlInput.trim();
    if (!raw) return;
    const normalized = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    const domain = extractDomain(normalized);
    const finalTitle = titleInput.trim() || domain || normalized;
    const tags = tagsRaw
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    actions.upsertTechLink({
      id: makeId('link'),
      url: normalized,
      title: finalTitle,
      faviconUrl: faviconUrl.trim(),
      domain,
      tags,
      reason: reason.trim(),
      readState: 'unread',
      addedAt: new Date().toISOString(),
      lastSurfacedAt: null,
    });

    setUrlInput('');
    setTitleInput('');
    setFaviconUrl('');
    setTagsRaw('');
    setReason('');
    setFetchHint(null);
  }

  return (
    <div className="mx-auto w-full max-w-5xl px-5 py-8 lg:px-10 lg:py-12">
      <header className="pb-8 hairline-b">
        <h1 className="font-title-wide text-[clamp(2rem,4vw,3.1rem)] leading-[1.06] text-text">
          Tech Links
        </h1>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted">
          Saved engineering posts, repos, and docs with the reason you kept them — plus one quiet resurface pick each day.
        </p>
      </header>

      {/* Paste URL & Save Form */}
      <form
        onSubmit={handleSaveLink}
        className="mt-6 space-y-4 border-b border-[var(--hairline)] bg-surface p-6"
      >
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            type="url"
            required
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder="Paste URL (https://...)"
            aria-label="URL to save"
            className="min-h-[44px] flex-1 border border-[var(--hairline-strong)] bg-ink px-3 text-sm text-text placeholder:text-muted/90"
          />
          <button
            type="button"
            onClick={handleFetchUrl}
            disabled={fetching || !urlInput.trim()}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 border border-[var(--hairline-strong)] bg-raised px-4 text-sm text-text hover:border-ember hover:text-ember disabled:opacity-50"
          >
            {fetching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Globe className="h-4 w-4" />}
            Fetch title
          </button>
        </div>
        {fetchHint && <p className="text-xs text-muted">{fetchHint}</p>}

        <div className="grid gap-3 lg:grid-cols-3">
          <input
            type="text"
            value={titleInput}
            onChange={(e) => setTitleInput(e.target.value)}
            placeholder="Title (auto-filled or manual)"
            aria-label="Link title"
            className="min-h-[44px] border border-[var(--hairline-strong)] bg-ink px-3 text-sm text-text placeholder:text-muted/90"
          />
          <input
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Why did you save this?"
            aria-label="Reason for saving"
            className="min-h-[44px] border border-[var(--hairline-strong)] bg-ink px-3 text-sm text-text placeholder:text-muted/90"
          />
          <div className="flex gap-2">
            <input
              type="text"
              value={tagsRaw}
              onChange={(e) => setTagsRaw(e.target.value)}
              placeholder="Tags (comma-separated)"
              aria-label="Tags"
              className="min-h-[44px] flex-1 border border-[var(--hairline-strong)] bg-ink px-3 text-sm text-text placeholder:text-muted/90"
            />
            <button
              type="submit"
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 bg-ember px-4 text-sm font-medium text-ink"
            >
              <Plus className="h-4 w-4" />
              Save
            </button>
          </div>
        </div>
      </form>

      {/* Quiet "One for today" Resurface Pick */}
      {oneForToday && (
        <section className="mt-8 border-l-2 border-ember bg-surface p-6">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-ember">One for today</p>
            {unreadPool.length > 1 && (
              <button
                type="button"
                onClick={() => setPickOffset((n) => n + 1)}
                className="inline-flex min-h-[44px] items-center gap-1.5 text-xs text-muted hover:text-text"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Another pick
              </button>
            )}
          </div>
          <h2 className="font-title-display mt-2 text-xl text-text">{oneForToday.title}</h2>
          <p className="mt-1 text-xs text-muted">{oneForToday.domain}</p>
          {oneForToday.reason && (
            <p className="mt-3 text-sm text-muted">&ldquo;{oneForToday.reason}&rdquo;</p>
          )}
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <a
              href={oneForToday.url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() =>
                actions.upsertTechLink({
                  ...oneForToday,
                  lastSurfacedAt: new Date().toISOString(),
                })
              }
              className="inline-flex min-h-[44px] items-center gap-1.5 border border-ember px-4 text-sm text-ember hover:bg-ember hover:text-ink"
            >
              Read now
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
            <button
              type="button"
              onClick={() =>
                actions.upsertTechLink({
                  ...oneForToday,
                  readState: 'read',
                  lastSurfacedAt: new Date().toISOString(),
                })
              }
              className="inline-flex min-h-[44px] items-center gap-1.5 border border-[var(--hairline-strong)] px-3.5 text-xs text-text hover:border-text/40"
            >
              <Check className="h-3.5 w-3.5" />
              Mark read
            </button>
          </div>
        </section>
      )}

      {/* Filter & Search */}
      {state.techLinks.length > 0 && (
        <div className="mt-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter links by title, domain, tag, or reason..."
              aria-label="Filter tech links"
              className="min-h-[44px] w-full border border-[var(--hairline-strong)] bg-surface pl-10 pr-4 text-sm text-text placeholder:text-muted/90"
            />
          </div>
          <div className="flex items-center gap-1">
            {(['all', 'unread', 'reading', 'read'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setReadFilter(st)}
                className={`min-h-[44px] border-b px-3 text-xs transition-colors ${
                  readFilter === st
                    ? 'border-ember text-text'
                    : 'border-transparent text-muted hover:text-text'
                }`}
              >
                {st === 'all' ? 'All' : READ_STATE_LABELS[st]}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Links List */}
      {state.techLinks.length === 0 ? (
        <section className="mx-auto flex max-w-2xl flex-col py-20">
          <h2 className="font-title-display text-2xl text-text">No saved links yet</h2>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            Paste any engineering article, documentation page, or GitHub repo above to keep it out of your browser tabs and resurface one forgotten link a day.
          </p>
        </section>
      ) : (
        <ul className="mt-6 hairline-t">
          {filteredLinks.map((link) => (
            <li
              key={link.id}
              className="flex flex-col gap-3 py-5 hairline-b sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex min-w-0 items-start gap-3">
                <div className="mt-1 flex h-6 w-6 shrink-0 items-center justify-center bg-surface text-muted">
                  {link.faviconUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={link.faviconUrl}
                      alt=""
                      className="h-4 w-4 object-contain"
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                      }}
                    />
                  ) : (
                    <Globe className="h-3.5 w-3.5" />
                  )}
                </div>
                <div className="min-w-0">
                  <a
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`font-title-display inline-flex items-center gap-1.5 text-base hover:text-ember ${
                      link.readState === 'read' ? 'text-muted' : 'text-text'
                    }`}
                  >
                    <span className="truncate">{link.title}</span>
                    <ExternalLink className="h-3.5 w-3.5 shrink-0 text-muted" />
                  </a>
                  {link.reason && <p className="mt-1 text-sm text-muted">{link.reason}</p>}
                  <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-muted">
                    <span>{link.domain}</span>
                    {link.tags.map((t) => (
                      <span key={t} className="text-text/70">
                        #{t}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2 pl-9 sm:pl-0">
                <button
                  type="button"
                  onClick={() =>
                    actions.upsertTechLink({
                      ...link,
                      readState: nextReadState(link.readState),
                    })
                  }
                  className={`min-h-[44px] border px-3 text-xs transition-colors ${
                    link.readState === 'read'
                      ? 'border-[var(--hairline)] text-muted'
                      : link.readState === 'reading'
                        ? 'border-ember text-ember'
                        : 'border-[var(--hairline-strong)] text-text hover:border-ember'
                  }`}
                >
                  {READ_STATE_LABELS[link.readState]}
                </button>
                <button
                  type="button"
                  onClick={() => actions.deleteTechLink(link.id)}
                  aria-label={`Delete ${link.title}`}
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-muted hover:text-ember"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
