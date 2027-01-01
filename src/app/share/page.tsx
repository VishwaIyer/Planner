'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useSecondBrain } from '@/lib/store/useSecondBrain';

function ShareTargetHandler() {
  const searchParams = useSearchParams();
  const { hydrated, actions } = useSecondBrain();
  const savedRef = useRef(false);
  const [savedSummary, setSavedSummary] = useState<string | null>(null);

  const title = searchParams.get('title') ?? '';
  const text = searchParams.get('text') ?? '';
  const url = searchParams.get('url') ?? '';

  useEffect(() => {
    if (!hydrated || savedRef.current) return;
    if (!title && !text && !url) return;

    savedRef.current = true;
    actions.addInboxItem({
      title: title || url || text.slice(0, 80),
      text,
      url,
      source: 'share',
    });
    setSavedSummary(title || url || text.slice(0, 80));
  }, [hydrated, title, text, url, actions]);

  return (
    <main className="mx-auto max-w-xl px-6 py-16">
      <h1 className="text-3xl font-light tracking-tight text-text">Captured to Inbox</h1>
      <div className="mt-6 border-t border-[rgba(255,214,160,0.16)] pt-6">
        {savedSummary ? (
          <p className="text-base text-muted">
            Saved <span className="text-text">{savedSummary}</span> into your Inbox for one-tap triage.
          </p>
        ) : (
          <p className="text-base text-muted">
            Share any link, video, or note from Android into 2027 Second Brain and it will land here.
          </p>
        )}
        <div className="mt-8 flex flex-wrap gap-4">
          <Link
            href="/inbox"
            className="inline-flex min-h-[44px] items-center bg-ember px-5 py-2.5 text-sm font-medium text-ink transition-opacity hover:opacity-90"
          >
            Open Inbox
          </Link>
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center border border-[rgba(255,214,160,0.24)] px-5 py-2.5 text-sm text-text transition-colors hover:bg-raised"
          >
            Back to Today
          </Link>
        </div>
      </div>
    </main>
  );
}

export default function SharePage() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto max-w-xl px-6 py-16">
          <p className="text-muted">Receiving shared item…</p>
        </main>
      }
    >
      <ShareTargetHandler />
    </Suspense>
  );
}
