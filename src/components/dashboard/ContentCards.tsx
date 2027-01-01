'use client';

import { Camera, Crown, Sprout, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import type { LibraryItem } from '@/lib/domain/notionFeed';
import { useNotion } from '@/lib/store/useNotion';
import { useSecondBrain } from '@/lib/store/useSecondBrain';
import { notionProblem } from './FeedCards';
import { EditLinksButton, LinkTile } from './links';
import { Panel } from './Panel';

/** What's inside the account's Notion page. */
function NotionPages({ items }: { items: LibraryItem[] | undefined }) {
  const { status } = useNotion();
  if (items && items.length > 0) {
    return (
      <ul className="mt-2 divide-y divide-[rgba(255,214,160,0.12)]">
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
    );
  }
  if (status === 'loading') return null;
  const problem = notionProblem(status);
  return (
    <p className="mt-3 text-[13px] leading-relaxed text-muted">
      {problem ?? 'Pages you add inside the Notion page show here.'}{' '}
      {problem && (
        <Link href="/settings#connections" className="dash-inline-link">
          See connections
        </Link>
      )}
    </p>
  );
}

interface Account {
  title: string;
  icon: LucideIcon;
  /** The links on the card, in order. Empty ones can be filled in there. */
  links: string[];
  /** The Notion page whose contents are listed under the links. */
  inside?: 'brand' | 'chessnova';
}

const ACCOUNTS = {
  vagabond: {
    title: 'The Artistic Vagabond',
    icon: Camera,
    links: ['ql-instagram-1', 'ql-notion-vagabond', 'ql-claude-vagabond', 'ql-muse-vagabond', 'ql-linkedin'],
  },
  chess: {
    title: 'Chess with a Hoodie',
    icon: Crown,
    links: ['ql-instagram-2', 'ql-notion-chessnova', 'ql-claude-chess', 'ql-muse-chess'],
    inside: 'chessnova',
  },
  vishi: {
    title: 'Grow with Vishi',
    icon: Sprout,
    links: ['ql-instagram-3', 'ql-notion-brand', 'ql-claude-vishi', 'ql-muse-vishi', 'ql-gemini'],
    inside: 'brand',
  },
} satisfies Record<string, Account>;

interface Props {
  account: keyof typeof ACCOUNTS;
  className?: string;
  /** On the Content studio page itself, the card needn't link to it. */
  onContentPage?: boolean;
}

/** One Instagram account, with everything used to make content for it. */
export function AccountCard({ account, className, onContentPage }: Props) {
  const { state } = useSecondBrain();
  const { data } = useNotion();
  const { title, icon, links: ids, inside }: Account = ACCOUNTS[account];
  const links = ids.flatMap((id) => state.quickLinks.find((l) => l.id === id) ?? []);
  return (
    <Panel
      title={title}
      icon={icon}
      href={onContentPage ? undefined : '/content'}
      className={className}
      action={<EditLinksButton links={links} title={title} />}
    >
      <div className="grid grid-cols-2 gap-2">
        {links.map((l, i) => (
          <div key={l.id} className={`min-w-0 ${i === links.length - 1 && i % 2 === 0 ? 'col-span-2' : ''}`}>
            <LinkTile link={l} />
          </div>
        ))}
      </div>
      {inside && <NotionPages items={data?.[inside]} />}
    </Panel>
  );
}
