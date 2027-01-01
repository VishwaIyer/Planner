'use client';

import * as Dialog from '@radix-ui/react-dialog';
import {
  AlertTriangle,
  Check,
  ExternalLink,
  Link2,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { getPlannedDays, shortDay } from '@/lib/domain/dayPlan';
import { computeEstimateInsights } from '@/lib/domain/estimates';
import { applyTaskRollover } from '@/lib/domain/rollover';
import type { Task, TaskStatus } from '@/lib/schemas';
import { makeId, useSecondBrain } from '@/lib/store/useSecondBrain';
import { RolloverBlockerModal } from '@/components/today/RolloverBlockerModal';

interface TaskDetailDrawerProps {
  taskId: string | null;
  onClose: () => void;
}

const STATUS_OPTIONS: Array<{ value: TaskStatus; label: string }> = [
  { value: 'pool', label: 'To do' },
  { value: 'doing', label: 'Doing now' },
  { value: 'done', label: 'Done' },
  { value: 'dropped', label: 'Dropped' },
];

export function TaskDetailDrawer({ taskId, onClose }: TaskDetailDrawerProps) {
  const { state, actions } = useSecondBrain();
  const [newSubtask, setNewSubtask] = useState('');
  const [newLink, setNewLink] = useState('');
  const [blockerOpen, setBlockerOpen] = useState(false);

  const task = useMemo<Task | null>(
    () => state.tasks.find((t) => t.id === taskId) ?? null,
    [state.tasks, taskId],
  );

  const backlinks = useMemo(() => {
    if (!task) return [];
    return state.backlinks.filter(
      (b) =>
        (b.fromType === 'task' && b.fromId === task.id) ||
        (b.toType === 'task' && b.toId === task.id),
    );
  }, [state.backlinks, task]);

  const course = state.courses.find((c) => c.id === task?.courseId);
  const section = course?.sections.find((x) => x.id === task?.sectionId);
  const plannedDays = task ? (getPlannedDays(state.dailyPlans).get(task.id) ?? []) : [];

  const estimateHint = useMemo(() => {
    if (!task?.goalId) return null;
    const insights = computeEstimateInsights(state.tasks, state.goals);
    return insights.find((i) => i.goalId === task.goalId)?.suggestion ?? null;
  }, [state.tasks, state.goals, task?.goalId]);

  if (!task) return null;

  const handleAddSubtask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubtask.trim()) return;
    actions.updateTask(task.id, {
      subtasks: [
        ...task.subtasks,
        { id: makeId('sub'), title: newSubtask.trim(), done: false },
      ],
    });
    setNewSubtask('');
  };

  const handleToggleSubtask = (subId: string) => {
    actions.updateTask(task.id, {
      subtasks: task.subtasks.map((s) =>
        s.id === subId ? { ...s, done: !s.done } : s,
      ),
    });
  };

  const handleRemoveSubtask = (subId: string) => {
    actions.updateTask(task.id, {
      subtasks: task.subtasks.filter((s) => s.id !== subId),
    });
  };

  const handleAddLink = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newLink.trim();
    if (!cleaned) return;
    actions.updateTask(task.id, {
      links: [...task.links, cleaned],
    });
    setNewLink('');
  };

  const handleIncrementRollover = () => {
    const rolled = applyTaskRollover(task);
    actions.updateTask(task.id, rolled);
    if (rolled.rolloverBlocked) {
      setBlockerOpen(true);
    }
  };

  return (
    <>
      <Dialog.Root
        open={Boolean(taskId)}
        onOpenChange={(open) => {
          if (!open) onClose();
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-ink/75" />
          <Dialog.Content
            aria-describedby={undefined}
            className="fixed inset-y-0 right-0 z-50 flex w-[min(100vw,520px)] flex-col hairline-l bg-raised text-text shadow-2xl"
          >
            <div className="flex items-center justify-between hairline-b px-6 py-4">
              <Dialog.Title className="font-title-display text-lg text-text">
                Task details
              </Dialog.Title>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    actions.deleteTask(task.id);
                    onClose();
                  }}
                  aria-label="Delete task"
                  className="flex h-11 w-11 items-center justify-center rounded-md text-muted hover:bg-surface hover:text-ember"
                >
                  <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                </button>
                <Dialog.Close asChild>
                  <button
                    type="button"
                    aria-label="Close task details"
                    className="flex h-11 w-11 items-center justify-center rounded-md text-muted hover:bg-surface hover:text-text"
                  >
                    <X className="h-4 w-4" strokeWidth={1.5} />
                  </button>
                </Dialog.Close>
              </div>
            </div>

            <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
              {/* Title */}
              <div>
                <label htmlFor="task-title-field" className="block text-xs text-muted">
                  Title
                </label>
                <input
                  id="task-title-field"
                  value={task.title}
                  onChange={(e) => actions.updateTask(task.id, { title: e.target.value })}
                  className="mt-1.5 min-h-[44px] w-full rounded-md border border-[rgba(255,214,160,0.21)] bg-surface px-3.5 text-base text-text focus:border-ember focus:outline-none"
                />
              </div>

              {(course || plannedDays.length > 0) && (
                <p className="text-[13px] leading-relaxed text-muted">
                  {course && `${course.name}, ${section?.title ?? ''}. `}
                  {plannedDays.length > 0 && `Planned for ${plannedDays.map(shortDay).join(', ')}.`}
                </p>
              )}

              {/* Rollover status */}
              {(task.rolloverBlocked || task.rolloverCount > 0) && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[rgba(255,214,160,0.18)] bg-surface px-4 py-3 text-xs">
                  <div className="flex items-center gap-2">
                    <AlertTriangle
                      className={`h-4 w-4 ${task.rolloverBlocked ? 'text-ember' : 'text-muted'}`}
                      strokeWidth={1.5}
                    />
                    <span className="font-num">
                      Rollovers: {task.rolloverCount}
                      {task.rolloverBlocked ? ' (blocked — decision required)' : ''}
                    </span>
                  </div>
                  {task.rolloverBlocked ? (
                    <button
                      type="button"
                      onClick={() => setBlockerOpen(true)}
                      className="min-h-[36px] rounded bg-ember px-3 text-xs font-medium text-ink"
                    >
                      Resolve
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleIncrementRollover}
                      className="min-h-[36px] rounded border border-[rgba(255,214,160,0.21)] px-2.5 text-xs text-muted hover:text-text"
                    >
                      +1 rollover
                    </button>
                  )}
                </div>
              )}

              {/* Metadata grid */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="task-status-field" className="block text-xs text-muted">
                    Status
                  </label>
                  <select
                    id="task-status-field"
                    value={task.status === 'week' || task.status === 'today' ? 'pool' : task.status}
                    onChange={(e) => {
                      // "To do" reopens it and keeps its planned days.
                      if (e.target.value === 'pool') actions.setTaskDone(task.id, false);
                      else actions.setTaskStatus(task.id, e.target.value as TaskStatus);
                    }}
                    className="mt-1.5 min-h-[44px] w-full rounded-md border border-[rgba(255,214,160,0.21)] bg-surface px-3 text-sm text-text focus:border-ember focus:outline-none"
                  >
                    {STATUS_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="task-goal-field" className="block text-xs text-muted">
                    Goal
                  </label>
                  <select
                    id="task-goal-field"
                    value={task.goalId ?? ''}
                    onChange={(e) =>
                      actions.updateTask(task.id, { goalId: e.target.value || null })
                    }
                    className="mt-1.5 min-h-[44px] w-full rounded-md border border-[rgba(255,214,160,0.21)] bg-surface px-3 text-sm text-text focus:border-ember focus:outline-none"
                  >
                    <option value="">None</option>
                    {state.goals.map((g) => (
                      <option key={g.id} value={g.id}>
                        #{g.priority} {g.shortTag}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="task-estimate-field" className="block text-xs text-muted">
                    Estimate (min) · Actual {task.actualMinutes}m
                  </label>
                  <input
                    id="task-estimate-field"
                    type="number"
                    min={5}
                    step={5}
                    value={task.estimateMinutes}
                    onChange={(e) =>
                      actions.updateTask(task.id, {
                        estimateMinutes: Math.max(5, Math.min(30_000, Math.round(Number(e.target.value)) || 45)),
                        estimated: false,
                      })
                    }
                    className="mt-1.5 min-h-[44px] w-full rounded-md border border-[rgba(255,214,160,0.21)] bg-surface px-3 font-num text-sm text-text focus:border-ember focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="task-energy-field" className="block text-xs text-muted">
                    Energy
                  </label>
                  <select
                    id="task-energy-field"
                    value={task.energy}
                    onChange={(e) =>
                      actions.updateTask(task.id, {
                        energy: e.target.value as 'deep' | 'light',
                      })
                    }
                    className="mt-1.5 min-h-[44px] w-full rounded-md border border-[rgba(255,214,160,0.21)] bg-surface px-3 text-sm text-text focus:border-ember focus:outline-none"
                  >
                    <option value="deep">Deep</option>
                    <option value="light">Light</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="task-due-field" className="block text-xs text-muted">
                    Due date
                  </label>
                  <input
                    id="task-due-field"
                    type="date"
                    value={task.dueDateKey ?? ''}
                    onChange={(e) =>
                      actions.updateTask(task.id, { dueDateKey: e.target.value || null })
                    }
                    className="mt-1.5 min-h-[44px] w-full rounded-md border border-[rgba(255,214,160,0.21)] bg-surface px-3 font-num text-sm text-text focus:border-ember focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="task-agent-field" className="block text-xs text-muted">
                    Assigned agent
                  </label>
                  <select
                    id="task-agent-field"
                    value={task.assignedAgentId ?? ''}
                    onChange={(e) =>
                      actions.updateTask(task.id, {
                        assignedAgentId: e.target.value || null,
                      })
                    }
                    className="mt-1.5 min-h-[44px] w-full rounded-md border border-[rgba(255,214,160,0.21)] bg-surface px-3 text-sm text-text focus:border-ember focus:outline-none"
                  >
                    <option value="">None</option>
                    {state.agents.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {estimateHint && (
                <p className="text-xs text-muted">{estimateHint}</p>
              )}

              {/* Rollover button if currently 0 */}
              {task.rolloverCount === 0 && task.status !== 'done' && task.status !== 'dropped' && (
                <div>
                  <button
                    type="button"
                    onClick={handleIncrementRollover}
                    className="min-h-[36px] text-xs text-muted underline decoration-muted/40 underline-offset-4 hover:text-text"
                  >
                    Mark as rolled over (+1)
                  </button>
                </div>
              )}

              {/* Subtasks */}
              <div className="hairline-t pt-5">
                <h3 className="text-xs font-medium text-muted">
                  Subtasks ({task.subtasks.filter((s) => s.done).length}/{task.subtasks.length})
                </h3>
                <ul className="mt-3 space-y-2">
                  {task.subtasks.map((sub) => (
                    <li key={sub.id} className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => handleToggleSubtask(sub.id)}
                        className="flex min-h-[38px] min-w-0 flex-1 items-center gap-2.5 text-left text-sm"
                      >
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border ${
                            sub.done
                              ? 'border-ember-dim bg-ember-dim text-text'
                              : 'border-[rgba(255,214,160,0.3)] text-transparent'
                          }`}
                        >
                          <Check className="h-3 w-3" strokeWidth={2.2} />
                        </span>
                        <span className={sub.done ? 'text-muted line-through' : 'text-text'}>
                          {sub.title}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveSubtask(sub.id)}
                        aria-label={`Remove subtask ${sub.title}`}
                        className="flex h-9 w-9 items-center justify-center text-muted hover:text-text"
                      >
                        <X className="h-3.5 w-3.5" strokeWidth={1.5} />
                      </button>
                    </li>
                  ))}
                </ul>
                <form onSubmit={handleAddSubtask} className="mt-3 flex gap-2">
                  <input
                    value={newSubtask}
                    onChange={(e) => setNewSubtask(e.target.value)}
                    placeholder="Add subtask..."
                    className="min-h-[44px] flex-1 rounded-md border border-[rgba(255,214,160,0.21)] bg-surface px-3 text-sm text-text placeholder:text-muted/90 focus:border-ember focus:outline-none"
                  />
                  <button
                    type="submit"
                    aria-label="Add subtask"
                    className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md border border-[rgba(255,214,160,0.21)] text-muted hover:bg-surface hover:text-text"
                  >
                    <Plus className="h-4 w-4" strokeWidth={1.5} />
                  </button>
                </form>
              </div>

              {/* Notes */}
              <div className="hairline-t pt-5">
                <label htmlFor="task-notes-field" className="block text-xs font-medium text-muted">
                  Notes
                </label>
                <textarea
                  id="task-notes-field"
                  rows={4}
                  value={task.notes}
                  onChange={(e) => actions.updateTask(task.id, { notes: e.target.value })}
                  placeholder="Context, criteria, links to Drive files..."
                  className="mt-2 w-full rounded-md border border-[rgba(255,214,160,0.21)] bg-surface p-3 text-sm text-text placeholder:text-muted/90 focus:border-ember focus:outline-none"
                />
              </div>

              {/* Links */}
              <div className="hairline-t pt-5">
                <h3 className="text-xs font-medium text-muted">Links</h3>
                {task.links.length > 0 && (
                  <ul className="mt-2.5 space-y-1.5">
                    {task.links.map((href, idx) => (
                      <li key={`${href}-${idx}`} className="flex items-center justify-between gap-2 text-xs">
                        <a
                          href={href}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex min-w-0 items-center gap-1.5 truncate text-text/90 underline decoration-muted/40 underline-offset-4 hover:text-ember"
                        >
                          <ExternalLink className="h-3 w-3 shrink-0" strokeWidth={1.5} />
                          <span className="truncate">{href}</span>
                        </a>
                        <button
                          type="button"
                          onClick={() =>
                            actions.updateTask(task.id, {
                              links: task.links.filter((_, i) => i !== idx),
                            })
                          }
                          aria-label="Remove link"
                          className="flex h-8 w-8 shrink-0 items-center justify-center text-muted hover:text-text"
                        >
                          <X className="h-3.5 w-3.5" strokeWidth={1.5} />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                <form onSubmit={handleAddLink} className="mt-3 flex gap-2">
                  <input
                    type="url"
                    value={newLink}
                    onChange={(e) => setNewLink(e.target.value)}
                    placeholder="https://..."
                    className="min-h-[44px] flex-1 rounded-md border border-[rgba(255,214,160,0.21)] bg-surface px-3 text-sm text-text placeholder:text-muted/90 focus:border-ember focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="min-h-[44px] rounded-md border border-[rgba(255,214,160,0.21)] px-3 text-xs text-muted hover:bg-surface hover:text-text"
                  >
                    Add
                  </button>
                </form>
              </div>

              {/* Backlinks */}
              <div className="hairline-t pt-5">
                <h3 className="flex items-center gap-1.5 text-xs font-medium text-muted">
                  <Link2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                  <span>Backlinks ({backlinks.length})</span>
                </h3>
                {backlinks.length === 0 ? (
                  <p className="mt-2 text-xs text-muted/90">
                    No connections yet. Linked content ideas, or proof items appear here.
                  </p>
                ) : (
                  <ul className="mt-2.5 space-y-2 text-xs">
                    {backlinks.map((bl) => {
                      const otherTitle =
                        bl.fromId === task.id ? bl.toTitle : bl.fromTitle;
                      const otherType =
                        bl.fromId === task.id ? bl.toType : bl.fromType;
                      return (
                        <li
                          key={bl.id}
                          className="flex items-baseline justify-between gap-2 text-text/90"
                        >
                          <span className="truncate">{otherTitle}</span>
                          <span className="shrink-0 text-muted">
                            {otherType.replace('_', ' ')}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      <RolloverBlockerModal
        task={task}
        open={blockerOpen}
        onOpenChange={setBlockerOpen}
      />
    </>
  );
}
