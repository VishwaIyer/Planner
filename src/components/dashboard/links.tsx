'use client';

import * as Dialog from '@radix-ui/react-dialog';
import {
  BookOpen,
  Code2,
  Instagram,
  Linkedin,
  Link2,
  NotebookText,
  Pencil,
  Plus,
  Sparkles,
  X,
  Youtube,
  type LucideIcon,
} from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { QuickLinkSchema, type QuickLink } from '@/lib/schemas';
import { useSecondBrain } from '@/lib/store/useSecondBrain';

/** Accepts "youtube.com/@me" as well as a full address. */
export function normalizeUrl(input: string): string {
  const value = input.trim();
  if (value === '' || /^https?:\/\//i.test(value)) return value;
  return `https://${value}`;
}

function iconFor(link: QuickLink): LucideIcon {
  if (link.id.startsWith('ql-instagram')) return Instagram;
  if (link.id === 'ql-youtube') return Youtube;
  if (link.id === 'ql-linkedin') return Linkedin;
  if (link.id.startsWith('ql-notion')) return NotebookText;
  if (link.group === 'assistant') return Sparkles;
  if (link.group === 'coding') return Code2;
  if (link.group === 'notion') return BookOpen;
  return Link2;
}

export function DashDialog({
  open,
  onOpenChange,
  title,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  children: ReactNode;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-ink/80" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed left-1/2 top-1/2 z-50 max-h-[86dvh] w-[min(94vw,540px)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-xl border border-[rgba(243,236,228,0.16)] bg-raised p-5 text-text sm:p-6"
        >
          <div className="mb-4 flex items-center justify-between gap-3">
            <Dialog.Title className="font-title-display text-xl">{title}</Dialog.Title>
            <Dialog.Close aria-label="Close" className="dash-icon-button">
              <X className="h-4 w-4" strokeWidth={1.5} />
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** Pencil button that edits a fixed set of links in one go. */
export function EditLinksButton({ links, title }: { links: QuickLink[]; title: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Edit links: ${title}`}
        className="dash-icon-button"
      >
        <Pencil className="h-3.5 w-3.5" strokeWidth={1.5} />
      </button>
      <DashDialog open={open} onOpenChange={setOpen} title={`Edit links: ${title}`}>
        <LinksForm links={links} onDone={() => setOpen(false)} />
      </DashDialog>
    </>
  );
}

function LinksForm({ links, onDone }: { links: QuickLink[]; onDone: () => void }) {
  const { actions } = useSecondBrain();
  const [drafts, setDrafts] = useState(links);
  const [error, setError] = useState<string | null>(null);

  const patch = (id: string, change: Partial<QuickLink>) =>
    setDrafts((prev) => prev.map((l) => (l.id === id ? { ...l, ...change } : l)));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const next: QuickLink[] = [];
    for (const draft of drafts) {
      const parsed = QuickLinkSchema.safeParse({
        ...draft,
        label: draft.label.trim(),
        url: normalizeUrl(draft.url),
      });
      if (!parsed.success) {
        setError(`${draft.label || 'A link'}: check the name and address.`);
        return;
      }
      next.push(parsed.data);
    }
    next
      .filter((l) => {
        const before = links.find((x) => x.id === l.id);
        return before?.label !== l.label || before.url !== l.url;
      })
      .forEach(actions.upsertQuickLink);
    onDone();
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      {drafts.map((link) => (
        <fieldset key={link.id} className="grid grid-cols-1 gap-2 sm:grid-cols-[150px_1fr]">
          <legend className="sr-only">{link.label}</legend>
          <input
            value={link.label}
            maxLength={60}
            onChange={(e) => patch(link.id, { label: e.target.value })}
            aria-label={`Name for ${link.label}`}
            className="dash-input"
          />
          <input
            value={link.url}
            inputMode="url"
            placeholder="Paste the link"
            onChange={(e) => patch(link.id, { url: e.target.value })}
            aria-label={`Address for ${link.label}`}
            className="dash-input"
          />
        </fieldset>
      ))}
      {error && (
        <p role="alert" className="text-sm text-ember">
          {error}
        </p>
      )}
      <button type="submit" className="dash-primary">
        Save links
      </button>
    </form>
  );
}

/** Opens a saved link, or offers to add it when the address is still empty. */
export function LinkTile({ link }: { link: QuickLink }) {
  const [open, setOpen] = useState(false);
  const Icon = iconFor(link);
  if (link.url) {
    return (
      <a href={link.url} target="_blank" rel="noopener noreferrer" className="dash-tile text-text">
        <Icon className="h-4 w-4 shrink-0 text-muted" strokeWidth={1.5} aria-hidden="true" />
        <span className="truncate">{link.label}</span>
      </a>
    );
  }
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="dash-tile border-dashed text-muted hover:text-text"
      >
        <Plus className="h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
        <span className="truncate">
          <span className="sr-only">Add link for </span>
          {link.label}
        </span>
      </button>
      <DashDialog open={open} onOpenChange={setOpen} title={`Add link: ${link.label}`}>
        <LinksForm links={[link]} onDone={() => setOpen(false)} />
      </DashDialog>
    </>
  );
}
