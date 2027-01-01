'use client';

import * as Dialog from '@radix-ui/react-dialog';
import {
  ArrowRight,
  Bot,
  CheckSquare,
  CornerDownLeft,
  Plus,
  Search,
  Timer,
  Wallet,
  X,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { parseQuickBudgetEntry, parseQuickTask } from '@/lib/domain/quickAdd';
import { getDublinParts } from '@/lib/domain/time';
import { NAV_GROUPS } from '@/lib/navigation';
import { courseHref } from '@/lib/domain/courses';
import { useSecondBrain } from '@/lib/store/useSecondBrain';

interface CommandResult {
  id: string;
  group: string;
  label: string;
  detail?: string;
  kind: 'nav' | 'action' | 'task' | 'timer' | 'recipe' | 'entity';
  onSelect: () => void;
}

interface CommandBarProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CommandBar({ open, onOpenChange }: CommandBarProps) {
  const router = useRouter();
  const { state, actions } = useSecondBrain();
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [feedback, setFeedback] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIndex(0);
      setFeedback(null);
    }
  }, [open]);

  const close = () => onOpenChange(false);

  const results = useMemo<CommandResult[]>(() => {
    const q = query.trim().toLowerCase();
    const items: CommandResult[] = [];

    // 1. Direct quick actions when user types
    if (query.trim().length > 0) {
      const expense = parseQuickBudgetEntry(query, state.budgetEntries);
      if (expense) {
        const fx =
          expense.currency === 'EUR' ? 1 : state.settings.defaultEurInrRate;
        const amountMinorEur =
          expense.currency === 'EUR'
            ? expense.amountMinor
            : Math.round(expense.amountMinor / fx);
        const symbol = expense.currency === 'INR' ? '₹' : '€';
        items.push({
          id: 'action-expense',
          group: 'Quick action',
          label: `Log expense ${symbol}${(expense.amountMinor / 100).toFixed(2)} — ${expense.description}`,
          detail: `${expense.suggestedCategory} · ${expense.currency}`,
          kind: 'action',
          onSelect: () => {
            const parts = getDublinParts(new Date());
            actions.addBudgetEntry({
              monthKey: parts.dateKey.slice(0, 7),
              dateKey: parts.dateKey,
              kind: 'expense',
              category: expense.suggestedCategory,
              description: expense.description,
              amountMinorEur,
              originalAmountMinor: expense.amountMinor,
              originalCurrency: expense.currency,
              fxRateToEur: fx,
              dedupeHash: null,
              sourceClientInvoiceId: null,
            });
            setFeedback(
              `Logged ${symbol}${(expense.amountMinor / 100).toFixed(2)} (${expense.suggestedCategory})`,
            );
            window.setTimeout(close, 500);
          },
        });
      }

      const parsedTask = parseQuickTask(query, state.goals);
      items.push({
        id: 'action-add-task',
        group: 'Quick action',
        label: `Add task: ${parsedTask.title}`,
        detail: `${parsedTask.estimateMinutes}m · ${parsedTask.energy}${parsedTask.dueDateKey ? ` · due ${parsedTask.dueDateKey}` : ''}`,
        kind: 'action',
        onSelect: () => {
          actions.addTask({
            title: parsedTask.title,
            estimateMinutes: parsedTask.estimateMinutes,
            goalId: parsedTask.goalId,
            energy: parsedTask.energy,
            dueDateKey: parsedTask.dueDateKey,
            tags: parsedTask.tags,
            status: 'pool',
          });
          setFeedback(`Added "${parsedTask.title}" to Task Pool`);
          window.setTimeout(close, 500);
        },
      });
    }

    // 2. Navigation routes
    for (const group of NAV_GROUPS) {
      for (const nav of group.items) {
        if (
          !q ||
          nav.label.toLowerCase().includes(q) ||
          group.label.toLowerCase().includes(q)
        ) {
          items.push({
            id: `nav-${nav.href}`,
            group: 'Jump to',
            label: nav.label,
            detail: group.label,
            kind: 'nav',
            onSelect: () => {
              router.push(nav.href);
              close();
            },
          });
        }
      }
    }

    // 3. Tasks + Start Timer
    const matchingTasks = state.tasks
      .filter((t) => t.status !== 'dropped')
      .filter(
        (t) =>
          !q ||
          t.title.toLowerCase().includes(q) ||
          t.tags.some((tag) => tag.includes(q)),
      )
      .slice(0, q ? 8 : 3);

    for (const task of matchingTasks) {
      items.push({
        id: `timer-${task.id}`,
        group: 'Focus timer',
        label: `Start timer: ${task.title}`,
        detail: `${task.estimateMinutes}m · ${task.status}`,
        kind: 'timer',
        onSelect: () => {
          router.push(`/?focus=${encodeURIComponent(task.id)}`);
          close();
        },
      });
    }

    // 4. Agent Recipes
    const matchingRecipes = state.agentRecipes
      .filter(
        (r) =>
          !q ||
          r.title.toLowerCase().includes(q) ||
          r.category.toLowerCase().includes(q) ||
          r.description.toLowerCase().includes(q),
      )
      .slice(0, q ? 6 : 2);

    for (const recipe of matchingRecipes) {
      items.push({
        id: `recipe-${recipe.id}`,
        group: 'Run agent recipe',
        label: recipe.title,
        detail: recipe.category,
        kind: 'recipe',
        onSelect: () => {
          router.push(`/agents?recipe=${encodeURIComponent(recipe.id)}`);
          close();
        },
      });
    }

    // 5. Cross-entity search when query is non-empty
    if (q) {
      for (const course of state.courses) {
        if (course.name.toLowerCase().includes(q)) {
          items.push({
            id: `course-${course.id}`,
            group: 'Courses',
            label: course.name,
            detail: `${course.sections.length} ${course.sections.length === 1 ? 'section' : 'sections'}`,
            kind: 'entity',
            onSelect: () => {
              router.push(courseHref(course));
              close();
            },
          });
        }
      }
      for (const guide of state.guides) {
        if (
          guide.name.toLowerCase().includes(q) ||
          guide.topic.toLowerCase().includes(q)
        ) {
          items.push({
            id: `guide-${guide.id}`,
            group: 'Guides',
            label: guide.name,
            detail: guide.topic || 'Guide',
            kind: 'entity',
            onSelect: () => {
              router.push('/guides');
              close();
            },
          });
        }
      }
      for (const paper of state.papers) {
        if (paper.title.toLowerCase().includes(q)) {
          items.push({
            id: `paper-${paper.id}`,
            group: 'Research papers',
            label: paper.title,
            detail: paper.stage.replace('_', ' '),
            kind: 'entity',
            onSelect: () => {
              router.push('/papers');
              close();
            },
          });
        }
      }
      for (const link of state.techLinks) {
        if (
          link.title.toLowerCase().includes(q) ||
          link.domain.toLowerCase().includes(q)
        ) {
          items.push({
            id: `link-${link.id}`,
            group: 'Tech links',
            label: link.title,
            detail: link.domain,
            kind: 'entity',
            onSelect: () => {
              router.push('/links');
              close();
            },
          });
        }
      }
      for (const content of state.contentItems) {
        if (content.title.toLowerCase().includes(q)) {
          items.push({
            id: `content-${content.id}`,
            group: 'Content studio',
            label: content.title,
            detail: `${content.pillar} · ${content.stage}`,
            kind: 'entity',
            onSelect: () => {
              router.push('/content');
              close();
            },
          });
        }
      }
      for (const client of state.clients) {
        if (
          client.name.toLowerCase().includes(q) ||
          client.company.toLowerCase().includes(q)
        ) {
          items.push({
            id: `client-${client.id}`,
            group: 'Clients',
            label: client.name,
            detail: client.stage.replace('_', ' '),
            kind: 'entity',
            onSelect: () => {
              router.push('/clients');
              close();
            },
          });
        }
      }
      for (const app of state.careerApplications) {
        if (
          app.company.toLowerCase().includes(q) ||
          app.role.toLowerCase().includes(q)
        ) {
          items.push({
            id: `career-${app.id}`,
            group: 'Career',
            label: `${app.company} — ${app.role}`,
            detail: app.stage,
            kind: 'entity',
            onSelect: () => {
              router.push('/career');
              close();
            },
          });
        }
      }
    }

    return items.slice(0, 24);
  }, [query, state, actions, router]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((i) => (results.length === 0 ? 0 : (i + 1) % results.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((i) =>
        results.length === 0 ? 0 : (i - 1 + results.length) % results.length,
      );
    } else if (e.key === 'Enter') {
      e.preventDefault();
      results[selectedIndex]?.onSelect();
    }
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-ink/80" />
        <Dialog.Content
          onKeyDown={handleKeyDown}
          aria-describedby={undefined}
          className="fixed left-1/2 top-[12vh] z-50 w-[min(92vw,620px)] -translate-x-1/2 overflow-hidden rounded-md border border-[rgba(255,214,160,0.21)] bg-raised text-text shadow-2xl"
        >
          <Dialog.Title className="sr-only">Command bar</Dialog.Title>

          <div className="flex items-center gap-3 hairline-b px-4 py-3">
            <Search className="h-4 w-4 shrink-0 text-muted" strokeWidth={1.5} />
            <input
              ref={inputRef}
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Jump anywhere, search, add task (45m #video fri), or log expense (12.50 lunch)..."
              className="min-h-[36px] flex-1 bg-transparent text-sm text-text placeholder:text-muted/90 focus:outline-none"
            />
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="Close command bar"
                className="flex h-11 w-11 items-center justify-center rounded-md text-muted hover:bg-surface hover:text-text"
              >
                <X className="h-4 w-4" strokeWidth={1.5} />
              </button>
            </Dialog.Close>
          </div>

          {feedback && (
            <div className="hairline-b bg-surface px-4 py-2 text-xs text-ember">
              {feedback}
            </div>
          )}

          <div className="max-h-[55vh] overflow-y-auto py-2">
            {results.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-muted">
                No matches found. Keep typing to add a new task.
              </p>
            ) : (
              <ul role="listbox" aria-label="Command results">
                {results.map((item, idx) => {
                  const active = idx === selectedIndex;
                  return (
                    <li key={item.id} role="option" aria-selected={active}>
                      <button
                        type="button"
                        onMouseEnter={() => setSelectedIndex(idx)}
                        onClick={item.onSelect}
                        className={`flex min-h-[44px] w-full items-center justify-between gap-3 px-4 py-2 text-left text-sm transition-colors ${
                          active ? 'bg-surface text-text' : 'text-text/85 hover:bg-surface/60'
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          {item.kind === 'timer' && (
                            <Timer className="h-4 w-4 shrink-0 text-ember" strokeWidth={1.5} />
                          )}
                          {item.kind === 'recipe' && (
                            <Bot className="h-4 w-4 shrink-0 text-muted" strokeWidth={1.5} />
                          )}
                          {item.kind === 'action' && item.id === 'action-expense' && (
                            <Wallet className="h-4 w-4 shrink-0 text-ember" strokeWidth={1.5} />
                          )}
                          {item.kind === 'action' && item.id === 'action-add-task' && (
                            <Plus className="h-4 w-4 shrink-0 text-ember" strokeWidth={1.5} />
                          )}
                          {item.kind === 'nav' && (
                            <ArrowRight className="h-4 w-4 shrink-0 text-muted" strokeWidth={1.5} />
                          )}
                          {item.kind === 'entity' && (
                            <CheckSquare className="h-4 w-4 shrink-0 text-muted" strokeWidth={1.5} />
                          )}
                          <span className="truncate">{item.label}</span>
                        </span>
                        <span className="shrink-0 text-xs text-muted">
                          {item.detail ?? item.group}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="flex items-center justify-between hairline-t bg-surface/60 px-4 py-2 text-[11px] text-muted">
            <span>↑↓ Navigate · Enter Select · Esc Close</span>
            <span className="inline-flex items-center gap-1 font-num">
              <CornerDownLeft className="h-3 w-3" strokeWidth={1.5} />
              Ctrl/Cmd + K
            </span>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
