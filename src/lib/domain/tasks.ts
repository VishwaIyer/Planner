import type { Task } from '@/lib/schemas';

/** A complete task from whatever is known about it. */
export function newTask(input: Partial<Task> & { id: string; title: string }, nowIso: string): Task {
  const known = Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined));
  return {
    id: input.id,
    title: input.title,
    goalId: null,
    courseId: null,
    sectionId: null,
    courseOrder: null,
    estimateMinutes: 45,
    estimated: false,
    difficulty: null,
    topic: '',
    actualMinutes: 0,
    energy: 'deep',
    dueDateKey: null,
    status: 'pool',
    subtasks: [],
    notes: '',
    links: [],
    rolloverCount: 0,
    rolloverBlocked: false,
    doFirstDateKey: null,
    droppedReason: null,
    assignedAgentId: null,
    isTopThree: false,
    tags: [],
    createdAt: nowIso,
    completedAt: null,
    updatedAt: nowIso,
    ...known,
  } as Task;
}

export const isOpen = (task: Task): boolean => task.status !== 'done' && task.status !== 'dropped';
