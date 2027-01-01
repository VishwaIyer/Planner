import type { LucideIcon } from 'lucide-react';
import { ArrowUpRight } from 'lucide-react';
import Link from 'next/link';
import { useId, type ReactNode } from 'react';

interface PanelProps {
  title: string;
  icon: LucideIcon;
  /** In-app page this card opens into. */
  href?: string;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}

/** Smoked dashboard panel. Deliberately has no backdrop blur: it sits over a moving background. */
export function Panel({ title, icon: Icon, href, action, className = '', children }: PanelProps) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className={`dash-panel flex min-w-0 flex-col ${className}`}>
      <div className="flex min-h-[52px] items-center justify-between gap-2 pl-4 pr-1.5">
        <h2 id={headingId} className="flex min-w-0 items-center gap-2.5 text-[15px] text-text">
          <Icon className="h-4 w-4 shrink-0 text-muted" strokeWidth={1.5} aria-hidden="true" />
          <span className="truncate">{title}</span>
        </h2>
        <div className="flex shrink-0 items-center">
          {action}
          {href && (
            <Link href={href} aria-label={`Open ${title}`} className="dash-icon-button">
              <ArrowUpRight className="h-4 w-4" strokeWidth={1.5} />
            </Link>
          )}
        </div>
      </div>
      <div className="flex min-h-0 flex-1 flex-col px-4 pb-4">{children}</div>
    </section>
  );
}

/** Says what belongs in the card and offers one action. */
export function EmptyNote({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col items-start justify-center gap-3 py-4">
      <p className="max-w-md text-sm leading-relaxed text-muted">{children}</p>
      {action}
    </div>
  );
}
