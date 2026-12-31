import Link from 'next/link';

interface EmptySectionProps {
  title: string;
  phase: number;
  description: string;
  actionLabel?: string;
  actionHref?: string;
}

/**
 * Quiet-cinematic empty state for sections scheduled in later phases.
 * States plainly what goes here and offers one clear action.
 */
export function EmptySection({
  title,
  phase,
  description,
  actionLabel = 'Return to Today',
  actionHref = '/',
}: EmptySectionProps) {
  return (
    <section className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center px-6 py-20 lg:px-12">
      <p className="font-num text-xs text-muted">Phase {phase}</p>
      <h1 className="font-title-wide mt-3 text-[clamp(2rem,5vw,3.5rem)] leading-[1.06] text-text">
        {title}
      </h1>
      <p className="mt-5 max-w-xl text-base leading-relaxed text-muted">
        {description}
      </p>
      <div className="mt-9">
        <Link
          href={actionHref}
          className="inline-flex min-h-[44px] items-center border-b border-ember pb-1 text-sm text-text transition-colors hover:text-ember"
        >
          {actionLabel}
        </Link>
      </div>
    </section>
  );
}
