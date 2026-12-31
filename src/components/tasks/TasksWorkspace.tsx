'use client';

import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Columns3,
  List,
  Plus,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { parseQuickTask } from '@/lib/domain/quickAdd';
import { getDublinParts } from '@/lib/domain/time';
import type { Task, TaskStatus } from '@/lib/schemas';
import { useSecondBrain } from '@/lib/store/useSecondBrain';
import { TaskDetailDrawer } from './TaskDetailDrawer';

const BOARD_COLUMNS: Array<{ status: TaskStatus; label: string }> = [
  { status: 'pool', label: 'Pool' },
  { status: 'week', label: 'This week' },
  { status: 'today', label: 'Today' },
  { status: 'doing', label: 'Doing' },
  { status: 'done', label: 'Done' },
];

type ViewMode = 'board' | 'list';
type EffortFilter = 'all' | 'quick' | 'medium' | 'long';
type DueFilter = 'all' | 'overdue' | 'today' | 'upcoming' | 'none';

export function TasksWorkspace() {
  const { state, actions } = useSecondBrain();
  const [view, setView] = useState<ViewMode>('board');
  const [quickInput, setQuickInput] = useState('');
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<TaskStatus | null>(null);

  // List filters
  const [goalFilter, setGoalFilter] = useState<string>('all');
  const [roadmapFilter, setRoadmapFilter] = useState<string>('all');
  const [effortFilter, setEffortFilter] = useState<EffortFilter>('all');
  const [energyFilter, setEnergyFilter] = useState<'all' | 'deep' | 'light'>('all');
  const [dueFilter, setDueFilter] = useState<DueFilter>('all');
  const [searchFilter, setSearchFilter] = useState('');

  const todayKey = useMemo(() => getDublinParts(new Date()).dateKey, []);
  const goalMap = useMemo(
    () => new Map(state.goals.map((g) => [g.id, g])),
    [state.goals],
  );
  const roadmapMap = useMemo(
    () => new Map(state.roadmaps.map((r) => [r.id, r])),
    [state.roadmaps],
  );

  const quickPreview = useMemo(() => {
    if (!quickInput.trim()) return null;
    return parseQuickTask(quickInput, state.goals);
  }, [quickInput, state.goals]);

  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickInput.trim()) return;
    const parsed = parseQuickTask(quickInput, state.goals);
    actions.addTask({
      title: parsed.title,
      estimateMinutes: parsed.estimateMinutes,
      goalId: parsed.goalId,
      energy: parsed.energy,
      dueDateKey: parsed.dueDateKey,
      tags: parsed.tags,
      status: 'pool',
    });
    setQuickInput('');
  };

  const activeTasks = useMemo(
    () => state.tasks.filter((t) => t.status !== 'dropped'),
    [state.tasks],
  );

  const filteredTasks = useMemo(() => {
    const q = searchFilter.trim().toLowerCase();
    return activeTasks.filter((t) => {
      if (goalFilter !== 'all' && t.goalId !== goalFilter) return false;
      if (roadmapFilter !== 'all' && t.roadmapId !== roadmapFilter) return false;
      if (energyFilter !== 'all' && t.energy !== energyFilter) return false;
      if (effortFilter === 'quick' && t.estimateMinutes > 30) return false;
      if (effortFilter === 'medium' && (t.estimateMinutes <= 30 || t.estimateMinutes > 60))
        return false;
      if (effortFilter === 'long' && t.estimateMinutes <= 60) return false;
      if (dueFilter === 'overdue' && (!t.dueDateKey || t.dueDateKey >= todayKey))
        return false;
      if (dueFilter === 'today' && t.dueDateKey !== todayKey) return false;
      if (dueFilter === 'upcoming' && (!t.dueDateKey || t.dueDateKey <= todayKey))
        return false;
      if (dueFilter === 'none' && t.dueDateKey !== null) return false;
      if (q && !t.title.toLowerCase().includes(q) && !t.notes.toLowerCase().includes(q))
        return false;
      return true;
    });
  }, [
    activeTasks,
    goalFilter,
    roadmapFilter,
    effortFilter,
    energyFilter,
    dueFilter,
    searchFilter,
    todayKey,
  ]);

  const moveTaskByStep = (task: Task, direction: -1 | 1) => {
    const idx = BOARD_COLUMNS.findIndex((c) => c.status === task.status);
    if (idx === -1) return;
    const nextIdx = idx + direction;
    if (nextIdx < 0 || nextIdx >= BOARD_COLUMNS.length) return;
    const nextCol = BOARD_COLUMNS[nextIdx];
    if (nextCol) {
      actions.setTaskStatus(task.id, nextCol.status);
    }
  };

  return (
    <div className="mx-auto w-full max-w-7xl px-5 pb-14 pt-6 sm:px-8 lg:px-12 lg:pt-10">
      {/* Header */}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-title-display text-3xl text-text sm:text-4xl">Tasks</h1>
          <p className="mt-1.5 text-sm text-muted">
            One pool for every roadmap step and everything you add.
          </p>
        </div>

        <div
          role="group"
          aria-label="Tasks view mode"
          className="inline-flex rounded-md bg-surface p-1"
        >
          <button
            type="button"
            onClick={() => setView('board')}
            aria-pressed={view === 'board'}
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded px-3.5 text-xs transition-colors ${
              view === 'board' ? 'bg-raised text-text' : 'text-muted hover:text-text'
            }`}
          >
            <Columns3 className="h-3.5 w-3.5" strokeWidth={1.5} />
            <span>Board</span>
          </button>
          <button
            type="button"
            onClick={() => setView('list')}
            aria-pressed={view === 'list'}
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded px-3.5 text-xs transition-colors ${
              view === 'list' ? 'bg-raised text-text' : 'text-muted hover:text-text'
            }`}
          >
            <List className="h-3.5 w-3.5" strokeWidth={1.5} />
            <span>List</span>
          </button>
        </div>
      </header>

      {/* One-line Quick Add */}
      <form onSubmit={handleQuickAdd} className="mt-7">
        <label htmlFor="task-quick-add" className="sr-only">
          Add a task in one line
        </label>
        <div className="flex gap-2">
          <input
            id="task-quick-add"
            value={quickInput}
            onChange={(e) => setQuickInput(e.target.value)}
            placeholder="Edit reel for client 45m #video fri"
            className="min-h-[48px] flex-1 rounded-md border border-[rgba(243,236,228,0.14)] bg-surface px-4 text-sm text-text placeholder:text-muted/65 focus:border-ember focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex min-h-[48px] shrink-0 items-center gap-1.5 rounded-md bg-ember px-5 text-sm font-medium text-ink transition-opacity hover:opacity-90"
          >
            <Plus className="h-4 w-4" strokeWidth={2} />
            <span>Add</span>
          </button>
        </div>
        {quickPreview && (
          <p className="mt-2 font-num text-xs text-muted">
            Parsed: <span className="text-text">{quickPreview.title}</span> ·{' '}
            {quickPreview.estimateMinutes}m · {quickPreview.energy}
            {quickPreview.goalId && (
              <> · #{goalMap.get(quickPreview.goalId)?.shortTag ?? 'goal'}</>
            )}
            {quickPreview.dueDateKey && <> · due {quickPreview.dueDateKey}</>}
          </p>
        )}
      </form>

      {/* Empty state if zero tasks */}
      {activeTasks.length === 0 ? (
        <div className="mt-12 hairline-t pt-10">
          <p className="text-base text-text">Your task pool is empty.</p>
          <p className="mt-1.5 max-w-md text-sm text-muted">
            Type a one-line task above (like{' '}
            <code className="font-num text-text/90">
              Edit reel for client 45m #video fri
            </code>
            ) or send steps from your Roadmaps.
          </p>
        </div>
      ) : view === 'board' ? (
        /* Board View: Pool, This week, Today, Doing, Done */
        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-5">
          {BOARD_COLUMNS.map((col, colIndex) => {
            const colTasks = activeTasks.filter((t) => t.status === col.status);
            const isOver = dragOverCol === col.status;
            return (
              <section
                key={col.status}
                aria-label={`${col.label} column`}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverCol(col.status);
                }}
                onDragLeave={() => setDragOverCol(null)}
                onDrop={(e) => {
                  e.preventDefault();
                  const id = e.dataTransfer.getData('text/plain') || draggedTaskId;
                  if (id) actions.setTaskStatus(id, col.status);
                  setDraggedTaskId(null);
                  setDragOverCol(null);
                }}
                className={`flex min-h-[240px] flex-col hairline-t pt-3 transition-colors ${
                  isOver ? 'bg-surface/60' : ''
                }`}
              >
                <div className="mb-3 flex items-baseline justify-between px-1">
                  <h2 className="text-xs font-medium text-muted">{col.label}</h2>
                  <span className="font-num text-xs text-muted/70">
                    {colTasks.length}
                  </span>
                </div>

                {colTasks.length === 0 ? (
                  <p className="px-1 py-6 text-xs text-muted/60">Nothing here.</p>
                ) : (
                  <ul className="divide-y divide-[rgba(243,236,228,0.08)]">
                    {colTasks.map((task) => {
                      const goal = task.goalId ? goalMap.get(task.goalId) : undefined;
                      return (
                        <li
                          key={task.id}
                          draggable
                          onDragStart={(e) => {
                            setDraggedTaskId(task.id);
                            e.dataTransfer.setData('text/plain', task.id);
                            e.dataTransfer.effectAllowed = 'move';
                          }}
                          onDragEnd={() => {
                            setDraggedTaskId(null);
                            setDragOverCol(null);
                          }}
                          className="group py-3 transition-colors hover:bg-surface/40"
                        >
                          <button
                            type="button"
                            onClick={() => setSelectedTaskId(task.id)}
                            className="block w-full px-1 text-left text-sm leading-snug text-text hover:text-ember"
                          >
                            {task.title}
                          </button>

                          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 px-1 text-[11px] text-muted font-num">
                            {goal && <span>#{goal.shortTag}</span>}
                            <span>{task.estimateMinutes}m</span>
                            <span>{task.energy}</span>
                            {task.dueDateKey && <span>{task.dueDateKey}</span>}
                            {task.rolloverCount > 0 && (
                              <span
                                className={
                                  task.rolloverBlocked ? 'text-ember' : 'text-muted'
                                }
                              >
                                <AlertTriangle
                                  className="mr-0.5 inline h-3 w-3"
                                  strokeWidth={1.5}
                                />
                                {task.rolloverCount}x
                              </span>
                            )}
                          </div>

                          {/* Accessible keyboard column move controls */}
                          <div className="mt-2 flex items-center gap-1 px-1">
                            {colIndex > 0 && (
                              <button
                                type="button"
                                onClick={() => moveTaskByStep(task, -1)}
                                aria-label={`Move ${task.title} to ${BOARD_COLUMNS[colIndex - 1]?.label}`}
                                className="flex h-9 w-9 items-center justify-center rounded text-muted hover:bg-surface hover:text-text"
                              >
                                <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.5} />
                              </button>
                            )}
                            {colIndex < BOARD_COLUMNS.length - 1 && (
                              <button
                                type="button"
                                onClick={() => moveTaskByStep(task, 1)}
                                aria-label={`Move ${task.title} to ${BOARD_COLUMNS[colIndex + 1]?.label}`}
                                className="flex h-9 w-9 items-center justify-center rounded text-muted hover:bg-surface hover:text-text"
                              >
                                <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
                              </button>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      ) : (
        /* List View with filters */
        <div className="mt-8">
          <div className="flex flex-wrap items-center gap-2.5 hairline-b pb-4">
            <input
              value={searchFilter}
              onChange={(e) => setSearchFilter(e.target.value)}
              placeholder="Filter tasks..."
              aria-label="Filter tasks by keyword"
              className="min-h-[44px] w-full rounded-md border border-[rgba(243,236,228,0.14)] bg-surface px-3 text-sm text-text placeholder:text-muted/60 focus:border-ember focus:outline-none sm:w-52"
            />

            <select
              value={goalFilter}
              onChange={(e) => setGoalFilter(e.target.value)}
              aria-label="Filter by goal"
              className="min-h-[44px] rounded-md border border-[rgba(243,236,228,0.14)] bg-surface px-3 text-xs text-text focus:border-ember focus:outline-none"
            >
              <option value="all">All goals</option>
              {state.goals.map((g) => (
                <option key={g.id} value={g.id}>
                  #{g.shortTag}
                </option>
              ))}
            </select>

            <select
              value={roadmapFilter}
              onChange={(e) => setRoadmapFilter(e.target.value)}
              aria-label="Filter by roadmap"
              className="min-h-[44px] rounded-md border border-[rgba(243,236,228,0.14)] bg-surface px-3 text-xs text-text focus:border-ember focus:outline-none"
            >
              <option value="all">All roadmaps</option>
              {state.roadmaps.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>

            <select
              value={effortFilter}
              onChange={(e) => setEffortFilter(e.target.value as EffortFilter)}
              aria-label="Filter by effort"
              className="min-h-[44px] rounded-md border border-[rgba(243,236,228,0.14)] bg-surface px-3 text-xs text-text focus:border-ember focus:outline-none"
            >
              <option value="all">Any effort</option>
              <option value="quick">≤ 30m</option>
              <option value="medium">31–60m</option>
              <option value="long">&gt; 60m</option>
            </select>

            <select
              value={energyFilter}
              onChange={(e) =>
                setEnergyFilter(e.target.value as 'all' | 'deep' | 'light')
              }
              aria-label="Filter by energy"
              className="min-h-[44px] rounded-md border border-[rgba(243,236,228,0.14)] bg-surface px-3 text-xs text-text focus:border-ember focus:outline-none"
            >
              <option value="all">Any energy</option>
              <option value="deep">Deep</option>
              <option value="light">Light</option>
            </select>

            <select
              value={dueFilter}
              onChange={(e) => setDueFilter(e.target.value as DueFilter)}
              aria-label="Filter by due date"
              className="min-h-[44px] rounded-md border border-[rgba(243,236,228,0.14)] bg-surface px-3 text-xs text-text focus:border-ember focus:outline-none"
            >
              <option value="all">Any due date</option>
              <option value="overdue">Overdue</option>
              <option value="today">Due today</option>
              <option value="upcoming">Upcoming</option>
              <option value="none">No due date</option>
            </select>
          </div>

          {filteredTasks.length === 0 ? (
            <p className="py-10 text-sm text-muted">
              No tasks match the current filters.
            </p>
          ) : (
            <ul className="divide-y divide-[rgba(243,236,228,0.08)]">
              {filteredTasks.map((task) => {
                const goal = task.goalId ? goalMap.get(task.goalId) : undefined;
                const roadmap = task.roadmapId
                  ? roadmapMap.get(task.roadmapId)
                  : undefined;
                return (
                  <li
                    key={task.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3.5"
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedTaskId(task.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <span
                        className={`block truncate text-sm ${
                          task.status === 'done'
                            ? 'text-muted line-through'
                            : 'text-text hover:text-ember'
                        }`}
                      >
                        {task.title}
                      </span>
                      <span className="mt-0.5 flex flex-wrap items-center gap-x-2.5 text-xs text-muted font-num">
                        <span>{task.status}</span>
                        {goal && <span>#{goal.shortTag}</span>}
                        {roadmap && <span>{roadmap.name}</span>}
                        <span>{task.estimateMinutes}m</span>
                        <span>{task.energy}</span>
                        {task.dueDateKey && <span>due {task.dueDateKey}</span>}
                      </span>
                    </button>

                    <select
                      value={task.status}
                      onChange={(e) =>
                        actions.setTaskStatus(task.id, e.target.value as TaskStatus)
                      }
                      aria-label={`Change status for ${task.title}`}
                      className="min-h-[40px] rounded-md border border-[rgba(243,236,228,0.14)] bg-surface px-2.5 text-xs text-text focus:border-ember focus:outline-none"
                    >
                      {BOARD_COLUMNS.map((c) => (
                        <option key={c.status} value={c.status}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      <TaskDetailDrawer
        taskId={selectedTaskId}
        onClose={() => setSelectedTaskId(null)}
      />
    </div>
  );
}
