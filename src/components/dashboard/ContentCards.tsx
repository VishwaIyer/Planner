'use client';

import { Clapperboard, Coffee } from 'lucide-react';
import Link from 'next/link';
import type { LibraryItem } from '@/lib/domain/notionFeed';
import type { ContentStage, QuickLink } from '@/lib/schemas';
import { useNotion } from '@/lib/store/useNotion';
import { useSecondBrain } from '@/lib/store/useSecondBrain';
import { notionProblem } from './FeedCards';
import { EditLinksButton, LinkTile } from './links';
import { Panel } from './Panel';

/** The link to a Notion page, with what's inside it. */
function NotionBlock({ link, items }: { link: QuickLink | undefined; items: LibraryItem[] | undefined }) {
  const { status } = useNotion();
  if (!link) return null;
  const problem = notionProblem(status);
  return (
    <div className="min-w-0">
      <LinkTile link={link} />
      {items && items.length > 0 ? (
        <ul className="mt-1 divide-y divide-[rgba(255,214,160,0.12)]">
          {items.map((item) => (
            <li key={item.id}>
              <a
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-[44px] items-center text-sm text-text hover:underline hover:underline-offset-4"
              >
                <span className="truncate">{item.title}</span>
              </a>
            </li>
          ))}
        </ul>
      ) : (
        status !== 'loading' && (
          <p className="mt-2 text-[13px] leading-relaxed text-muted">
            {problem ?? 'Pages you add inside it show here.'}{' '}
            {problem && (
              <Link href="/settings#connections" className="dash-inline-link">
                See connections
              </Link>
            )}
          </p>
        )
      )}
    </div>
  );
}

const STAGES: Array<{ value: ContentStage; label: string }> = [
  { value: 'idea', label: 'Ideas' },
  { value: 'script', label: 'Script' },
  { value: 'shoot', label: 'Shoot' },
  { value: 'edit', label: 'Edit' },
  { value: 'scheduled', label: 'Scheduled' },
  { value: 'published', label: 'Published' },
];

function Pipeline() {
  const { state } = useSecondBrain();
  if (state.contentItems.length === 0) {
    return (
      <p className="text-[13px] text-muted">
        No content in your pipeline yet.{' '}
        <Link href="/content" className="dash-inline-link">
          Add an idea
        </Link>
      </p>
    );
  }
  return (
    <dl className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-muted">
      {STAGES.map((s) => {
        const count = state.contentItems.filter((c) => c.stage === s.value).length;
        return count > 0 ? (
          <div key={s.value} className="flex gap-1.5">
            <dt>{s.label}</dt>
            <dd className="font-num text-text">{count}</dd>
          </div>
        ) : null;
      })}
    </dl>
  );
}

interface CardProps {
  className?: string;
  /** On the Content studio page itself, the pipeline is already below and the card needn't link to it. */
  onContentPage?: boolean;
}

/** An Instagram account with the Notion page it is planned in. */
function ChannelPair({
  title,
  instagram,
  notion,
  items,
}: {
  title: string;
  instagram: QuickLink | undefined;
  notion: QuickLink | undefined;
  items: LibraryItem[] | undefined;
}) {
  return (
    <section aria-label={title} className="min-w-0">
      <h3 className="mb-2 text-sm text-text">{title}</h3>
      <div className="grid grid-cols-1 gap-2">
        {instagram && <LinkTile link={instagram} />}
        <NotionBlock link={notion} items={items} />
      </div>
    </section>
  );
}

/** Your own channels, each beside its Notion page, then LinkedIn and the tools you make content with. */
export function MyContentCard({ className, onContentPage }: CardProps) {
  const { state } = useSecondBrain();
  const { data } = useNotion();
  const link = (id: string) => state.quickLinks.find((l) => l.id === id);
  const personal = link('ql-instagram-1');
  const brand = link('ql-notion-brand');
  const chess = link('ql-instagram-2');
  const chessnova = link('ql-notion-chessnova');
  const tools = ['ql-linkedin', 'ql-youtube', 'ql-claude', 'ql-gemini', 'ql-muse'].flatMap((id) => link(id) ?? []);
  const all = [personal, brand, chess, chessnova, ...tools].filter((l) => l !== undefined);

  return (
    <Panel
      title="My content"
      icon={Clapperboard}
      href={onContentPage ? undefined : '/content'}
      className={className}
      action={<EditLinksButton links={all} title="My content" />}
    >
      <div className="grid grid-cols-1 gap-x-4 gap-y-6 sm:grid-cols-2">
        <ChannelPair title="Personal brand" instagram={personal} notion={brand} items={data?.brand} />
        <ChannelPair title="ChessNova" instagram={chess} notion={chessnova} items={data?.chessnova} />
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2 hairline-t pt-4 sm:grid-cols-5">
        {tools.map((l) => (
          <LinkTile key={l.id} link={l} />
        ))}
      </div>
      {!onContentPage && (
        <div className="mt-auto pt-4">
          <Pipeline />
        </div>
      )}
    </Panel>
  );
}

export function BrewNovaCard({ className, onContentPage }: CardProps) {
  const { state } = useSecondBrain();
  const { data } = useNotion();
  const instagram = state.quickLinks.find((l) => l.id === 'ql-instagram-3');
  const notion = state.quickLinks.find((l) => l.id === 'ql-notion-brewnova');
  const all = [instagram, notion].filter((l) => l !== undefined);
  return (
    <Panel
      title="BrewNova"
      icon={Coffee}
      href={onContentPage ? undefined : '/content'}
      className={className}
      action={<EditLinksButton links={all} title="BrewNova" />}
    >
      <div className="grid grid-cols-1 gap-4">
        {instagram && <LinkTile link={instagram} />}
        <NotionBlock link={notion} items={data?.brewnova} />
      </div>
    </Panel>
  );
}
