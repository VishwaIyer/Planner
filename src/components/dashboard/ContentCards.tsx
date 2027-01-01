'use client';

import { Clapperboard, Coffee, Instagram } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import type { InstagramAccount, InstagramPost, InstagramReply } from '@/lib/domain/instagramFeed';
import type { LibraryItem } from '@/lib/domain/notionFeed';
import type { ContentStage, QuickLink } from '@/lib/schemas';
import { useInstagram } from '@/lib/store/useInstagram';
import { useNotion } from '@/lib/store/useNotion';
import { useSecondBrain } from '@/lib/store/useSecondBrain';
import { notionProblem } from './FeedCards';
import { EditLinksButton, LinkTile } from './links';
import { Panel } from './Panel';

const compact = new Intl.NumberFormat('en-IE', { notation: 'compact', maximumFractionDigits: 1 });

export function instagramProblem(status: InstagramReply['status'] | 'loading'): string | null {
  switch (status) {
    case 'not_connected':
      return 'Not connected yet.';
    case 'bad_key':
      return 'Instagram didn’t accept the token. It may have expired; make a new one.';
    case 'unavailable':
      return 'Couldn’t reach Instagram just now.';
    default:
      return null;
  }
}

function PostTile({ post }: { post: InstagramPost }) {
  const [broken, setBroken] = useState(false);
  const numbers = [
    post.likes !== null && `${compact.format(post.likes)} ${post.likes === 1 ? 'like' : 'likes'}`,
    post.comments !== null && `${compact.format(post.comments)} ${post.comments === 1 ? 'comment' : 'comments'}`,
  ].filter(Boolean);
  const body = (
    <>
      <span className="flex aspect-square items-center justify-center overflow-hidden rounded-lg bg-ink">
        {post.picture && !broken ? (
          // eslint-disable-next-line @next/next/no-img-element -- Instagram's addresses change and expire
          <img
            src={post.picture}
            alt=""
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setBroken(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <Instagram className="h-5 w-5 text-muted" strokeWidth={1.5} aria-hidden="true" />
        )}
      </span>
      <span className="mt-1.5 block truncate text-[13px] text-text">{post.caption || 'Open post'}</span>
      {numbers.length > 0 && <span className="block text-xs leading-snug text-muted">{numbers.join(', ')}</span>}
    </>
  );
  return post.url ? (
    <a
      href={post.url}
      target="_blank"
      rel="noopener noreferrer"
      className="block min-w-0 hover:underline hover:underline-offset-4"
    >
      {body}
    </a>
  ) : (
    <div className="min-w-0">{body}</div>
  );
}

/** One Instagram account: its link always works, and live numbers join it once connected. */
function InstagramBlock({ account, link }: { account: InstagramAccount; link: QuickLink | undefined }) {
  const { status, data } = useInstagram()[account];
  if (!link) return null;
  const problem = instagramProblem(status);
  const tile = data ? { ...link, url: `https://www.instagram.com/${data.username}/` } : link;
  return (
    <div className="min-w-0">
      <LinkTile link={tile} />
      {data && (
        <>
          <p className="mt-2 flex flex-wrap items-baseline gap-x-3 text-[13px] text-muted">
            <span className="text-text">@{data.username}</span>
            {data.followers !== null && (
              <span>
                <span className="font-num text-text">{compact.format(data.followers)}</span> followers
              </span>
            )}
            {data.postCount !== null && (
              <span>
                <span className="font-num text-text">{compact.format(data.postCount)}</span> posts
              </span>
            )}
          </p>
          {data.posts.length > 0 ? (
            <div className="mt-3 grid grid-cols-3 gap-2">
              {data.posts.map((post) => (
                <PostTile key={post.id} post={post} />
              ))}
            </div>
          ) : (
            <p className="mt-2 text-[13px] text-muted">Your latest posts show here.</p>
          )}
        </>
      )}
      {problem && (
        <p className="mt-2 text-[13px] leading-relaxed text-muted">
          {problem}{' '}
          {data ? (
            'Showing the last copy.'
          ) : (
            <Link href="/settings#connections" className="dash-inline-link">
              Connect it
            </Link>
          )}
        </p>
      )}
    </div>
  );
}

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

/** Your own channels: the tech, AI and lifestyle Instagram, the chess one, LinkedIn and Personal Brand OS. */
export function MyContentCard({ className, onContentPage }: CardProps) {
  const { state } = useSecondBrain();
  const { data } = useNotion();
  const link = (id: string) => state.quickLinks.find((l) => l.id === id);
  const main = link('ql-instagram-1');
  const chess = link('ql-instagram-2');
  const linkedin = link('ql-linkedin');
  const brand = link('ql-notion-brand');
  const tools = ['ql-youtube', 'ql-claude', 'ql-gemini', 'ql-muse'].flatMap((id) => link(id) ?? []);
  const all = [main, chess, linkedin, brand, ...tools].filter((l) => l !== undefined);

  return (
    <Panel
      title="My content"
      icon={Clapperboard}
      href={onContentPage ? undefined : '/content'}
      className={className}
      action={<EditLinksButton links={all} title="My content" />}
    >
      <div className="grid grid-cols-1 gap-x-5 gap-y-4 sm:grid-cols-2">
        <InstagramBlock account="main" link={main} />
        <InstagramBlock account="chess" link={chess} />
        {linkedin && (
          <div className="min-w-0">
            <LinkTile link={linkedin} />
            <p className="mt-2 text-[13px] leading-relaxed text-muted">Opens your profile. LinkedIn doesn’t share personal posts with other apps.</p>
          </div>
        )}
        <NotionBlock link={brand} items={data?.brand} />
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2 hairline-t pt-4 sm:grid-cols-4">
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
        <InstagramBlock account="brewnova" link={instagram} />
        <NotionBlock link={notion} items={data?.brewnova} />
      </div>
    </Panel>
  );
}
