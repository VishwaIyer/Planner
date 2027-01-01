'use client';

import { AlertTriangle, ArrowLeft, ArrowRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import { isChessCourse } from '@/lib/domain/courses';
import type { Task, TaskStatus } from '@/lib/schemas';
import { useSecondBrain } from '@/lib/store/useSecondBrain';

const BOARD_COLUMNS: Array<{ status: TaskStatus; label: string }> = [
  { status: 'pool', label: 'To do' },
  { status: 'today', label: 'Today' },
  { status: 'doing', label: 'Doing' },
  { status: 'done', label: 'Done' },
];

const LIMIT = 50;

/** Your own tasks, and the course tasks you have moved to today or finished. The rest would swamp the board, and chess has its own page. */
export function TaskBoard({ onOpen }: { onOpen: (taskId: string) => void }) {
  const { state, actions } = useSecondBrain();
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<TaskStatus | null>(null);
  const goalMap = useMemo(() => new Map(state.goals.map((g) => [g.id, g])), [state.goals]);
  const columns = useMemo(() => {
    const map = new Map<TaskStatus, Task[]>(BOARD_COLUMNS.map((c) => [c.status, []]));
    const chess = new Set(state.courses.filter(isChessCourse).map((c) => c.id));
    for (const task of state.tasks) {
      if (task.courseId && (task.status === 'pool' || chess.has(task.courseId))) continue;
      map.get(task.status === 'week' ? 'pool' : task.status)?.push(task);
    }
    map.get('done')?.sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? ''));
    return map;
  }, [state.courses, state.tasks]);

  const moveTaskByStep = (task: Task, direction: -1 | 1) => {
    const idx = BOARD_COLUMNS.findIndex((c) => c.status === (task.status === 'week' ? 'pool' : task.status));
    if (idx === -1) return;
    const nextIdx = idx + direction;
    if (nextIdx < 0 || nextIdx >= BOARD_COLUMNS.length) return;
    const nextCol = BOARD_COLUMNS[nextIdx];
    if (nextCol) {
      actions.setTaskStatus(task.id, nextCol.status);
    }
  };

  return (
    <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-4">
      {BOARD_COLUMNS.map((col, colIndex) => {
        const colTasks = columns.get(col.status) ?? [];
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
              <span className="font-num text-xs text-muted/90">
                {colTasks.length}
              </span>
            </div>

            {colTasks.length === 0 ? (
              <p className="px-1 py-6 text-xs text-muted/90">Nothing here.</p>
            ) : (
              <ul className="divide-y divide-[rgba(243,236,228,0.08)]">
                {colTasks.slice(0, LIMIT).map((task) => {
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
                        onClick={() => onOpen(task.id)}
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
                            className="flex h-11 w-11 items-center justify-center rounded text-muted hover:bg-surface hover:text-text"
                          >
                            <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.5} />
                          </button>
                        )}
                        {colIndex < BOARD_COLUMNS.length - 1 && (
                          <button
                            type="button"
                            onClick={() => moveTaskByStep(task, 1)}
                            aria-label={`Move ${task.title} to ${BOARD_COLUMNS[colIndex + 1]?.label}`}
                            className="flex h-11 w-11 items-center justify-center rounded text-muted hover:bg-surface hover:text-text"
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
            {colTasks.length > LIMIT && (
              <p className="px-1 pt-3 text-xs text-muted">The latest {LIMIT} show here. Courses lists them all.</p>
            )}
          </section>
        );
      })}
    </div>
  );
}
