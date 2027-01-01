'use client';

import { ExternalLink, Lightbulb, Sunrise, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import type { FeedItem, FeedKind, NotionStatus } from '@/lib/domain/notionFeed';
import { useNotion } from '@/lib/store/useNotion';
import { DashDialog } from './links';
import { Panel } from './Panel';

interface Slot {
  kind: FeedKind;
  name: string;
  detail: string;
}

/** What to tell the reader when Notion isn't answering. Null when all is well. */
export function notionProblem(status: NotionStatus | 'loading'): string | null {
  switch (status) {
    case 'not_connected':
      return 'Notion isn’t connected yet.';
    case 'bad_key':
      return 'Notion didn’t accept the key. Copy it into .env.local again.';
    case 'not_shared':
      return 'The key works, but it can’t see your 2027 Planner page in Notion yet.';
    case 'unavailable':
      return 'Couldn’t reach Notion just now.';
    default:
      return null;
  }
}

function longDate(dateKey: string): string {
  return new Date(`${dateKey}T12:00:00Z`).toLocaleDateString('en-IE', {
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  });
}

function FeedSlot({ slot, item, todayKey }: { slot: Slot; item: FeedItem | undefined; todayKey: string }) {
  const [open, setOpen] = useState(false);
  if (!item) {
    return (
      <li className="hairline-t py-3">
        <h3 className="font-title-display text-lg text-text">{slot.name}</h3>
        <p className="mt-1 text-[13px] leading-relaxed text-muted">{slot.detail}</p>
      </li>
    );
  }
  const heading = item.reference || item.title;
  return (
    <li className="flex min-w-0 flex-col hairline-t py-3">
      <h3 className="font-title-display text-lg text-text">{slot.name}</h3>
      <p className="mt-0.5 break-words text-[13px] text-muted">
        {heading}
        {item.dateKey !== todayKey && ` · from ${longDate(item.dateKey)}`}
      </p>
      {item.hindi && (
        <p lang="hi" className="mt-2 line-clamp-4 break-words text-[15px] leading-relaxed text-text">
          {item.hindi}
        </p>
      )}
      {(item.english || item.explanation) && (
        <p className="mt-2 line-clamp-4 break-words text-sm leading-relaxed text-text/90">
          {item.english || item.explanation}
        </p>
      )}
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Read ${slot.name} in full`}
        className="dash-inline-link mt-auto min-h-[44px] self-start text-sm"
      >
        Read in full
      </button>
      <DashDialog open={open} onOpenChange={setOpen} title={item.title || heading}>
        <div className="space-y-4 break-words text-[15px] leading-relaxed">
          <p className="text-sm text-muted">
            {slot.name}
            {item.reference && `, ${item.reference}`} · {longDate(item.dateKey)}
          </p>
          {item.original && (
            <p dir="auto" className="whitespace-pre-line text-lg">
              {item.original}
            </p>
          )}
          {item.hindi && (
            <p lang="hi" className="whitespace-pre-line">
              {item.hindi}
            </p>
          )}
          {item.english && <p className="whitespace-pre-line">{item.english}</p>}
          {item.explanation && (
            <p className="whitespace-pre-line hairline-t pt-4 text-muted">{item.explanation}</p>
          )}
          {item.sourceUrl && (
            <a href={item.sourceUrl} target="_blank" rel="noopener noreferrer" className="dash-secondary gap-2">
              <ExternalLink className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
              Open the source
            </a>
          )}
        </div>
      </DashDialog>
    </li>
  );
}

function FeedCard({
  title,
  icon,
  slots,
  arrives,
  todayKey,
  className,
}: {
  title: string;
  icon: LucideIcon;
  slots: Slot[];
  arrives: string;
  todayKey: string;
  className?: string;
}) {
  const { status, data } = useNotion();
  const items = slots.map((s) => data?.feed.find((f) => f.kind === s.kind));
  const problem = notionProblem(status);
  const empty = items.every((i) => !i);
  const note = problem ?? (status === 'ok' && empty ? `Notion is connected. ${arrives}` : null);

  return (
    <Panel title={title} icon={icon} className={className}>
      <ul
        className={`grid flex-1 grid-cols-1 gap-x-5 ${slots.length === 4 ? 'sm:grid-cols-2' : 'sm:grid-cols-3'}`}
      >
        {slots.map((slot, i) => (
          <FeedSlot key={slot.kind} slot={slot} item={items[i]} todayKey={todayKey} />
        ))}
      </ul>
      {note && (
        <p className="mt-3 text-[13px] leading-relaxed text-muted">
          {note}{' '}
          <Link href="/settings#connections" className="dash-inline-link">
            See connections
          </Link>
        </p>
      )}
    </Panel>
  );
}

const VERSES: Slot[] = [
  { kind: 'gita', name: 'Bhagavad Gita', detail: 'One verse, in Hindi and English' },
  { kind: 'veda', name: 'Vedas', detail: 'One mantra, in Hindi and English' },
  { kind: 'purana', name: 'Puranas', detail: 'One verse, in Hindi and English' },
  { kind: 'upanishad', name: 'Upanishads', detail: 'One mantra, in Hindi and English' },
];

const CONCEPTS: Slot[] = [
  { kind: 'tech', name: 'Tech', detail: 'From your roadmaps and guides' },
  { kind: 'politics', name: 'Politics and IR', detail: 'India and the world' },
  { kind: 'history_geo', name: 'History and geography', detail: 'India and the world' },
];

export function GyanCard({ todayKey, className }: { todayKey: string; className?: string }) {
  return (
    <FeedCard
      title="Morning Gyan"
      icon={Sunrise}
      slots={VERSES}
      arrives="Verses show here once they’re added to Daily Gyan."
      todayKey={todayKey}
      className={className}
    />
  );
}

export function ConceptsCard({ todayKey, className }: { todayKey: string; className?: string }) {
  return (
    <FeedCard
      title="One concept a day"
      icon={Lightbulb}
      slots={CONCEPTS}
      arrives="Concepts show here once they’re added to Daily Gyan."
      todayKey={todayKey}
      className={className}
    />
  );
}
