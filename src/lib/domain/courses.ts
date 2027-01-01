import { z } from 'zod';
import { CourseSchema, GuideSchema, type Course, type CourseSection, type Guide, type Task } from '@/lib/schemas';
import { isOpen, newTask } from './tasks';

// ---------------------------------------------------------------- Reading

export interface SectionOutline {
  section: CourseSection;
  tasks: Task[];
  done: number;
}

export interface CourseOutline {
  course: Course;
  sections: SectionOutline[];
  total: number;
  done: number;
}

/** Chess courses live on the Chess page. Every other course is in Tasks. */
export const isChessCourse = (course: Course): boolean => course.category === 'chess';

export const courseHref = (course: Course): string =>
  `${isChessCourse(course) ? '/chess' : '/tasks'}?course=${encodeURIComponent(course.id)}`;

const byOrder = (a: Task, b: Task) => (a.courseOrder ?? Infinity) - (b.courseOrder ?? Infinity);

/** Every course with its sections and tasks in order, plus the tasks that belong to no course. */
export function buildOutlines(courses: Course[], tasks: Task[]): { courses: CourseOutline[]; own: Task[] } {
  const sections = new Map<string, Task[]>();
  const courseIds = new Set(courses.map((c) => c.id));
  const own: Task[] = [];
  for (const task of tasks) {
    if (task.status === 'dropped') continue;
    if (!task.courseId || !courseIds.has(task.courseId)) {
      own.push(task);
      continue;
    }
    const key = `${task.courseId}\n${task.sectionId ?? ''}`;
    const list = sections.get(key);
    if (list) list.push(task);
    else sections.set(key, [task]);
  }

  const outlines = courses.map((course): CourseOutline => {
    const list = [...course.sections]
      .sort((a, b) => a.order - b.order)
      .map((section): SectionOutline => {
        const key = `${course.id}\n${section.id}`;
        const inSection = (sections.get(key) ?? []).sort(byOrder);
        sections.delete(key);
        return { section, tasks: inSection, done: inSection.filter((t) => t.status === 'done').length };
      });
    return {
      course,
      sections: list,
      total: list.reduce((n, s) => n + s.tasks.length, 0),
      done: list.reduce((n, s) => n + s.done, 0),
    };
  });
  // A task whose section is gone is still yours to do, so it stays visible.
  for (const orphans of sections.values()) own.push(...orphans);
  return { courses: outlines, own };
}

/** The next unfinished tasks of a course, leaving out any that are already planned. */
export function getNextCourseTasks(outline: CourseOutline, plannedIds: ReadonlySet<string>, limit: number): Task[] {
  const next: Task[] = [];
  for (const { tasks } of outline.sections) {
    for (const task of tasks) {
      if (next.length >= limit) return next;
      if (isOpen(task) && !plannedIds.has(task.id)) next.push(task);
    }
  }
  return next;
}

/** Ignores case, accents and curly quotes, so "kadane's" finds "Kadane’s". */
const searchable = (text: string): string =>
  text.normalize('NFD').replace(/\p{M}/gu, '').replace(/[‘’]/g, "'").toLowerCase();

export interface TaskHit {
  task: Task;
  course: Course | null;
  section: CourseSection | null;
}

/** Every task whose title, topic, course, section or notes hold all the words, your own first. */
export function findTasks(
  outlines: { courses: CourseOutline[]; own: Task[] },
  query: string,
  keep: (task: Task) => boolean = () => true,
): TaskHit[] {
  const words = searchable(query).split(/\s+/).filter(Boolean);
  const all: TaskHit[] = [
    ...outlines.own.map((task) => ({ task, course: null, section: null })),
    ...outlines.courses.flatMap(({ course, sections }) =>
      sections.flatMap(({ section, tasks }) => tasks.map((task) => ({ task, course, section }))),
    ),
  ];
  return all.filter(({ task, course, section }) => {
    if (!keep(task)) return false;
    if (words.length === 0) return true;
    const text = searchable(`${task.title} ${task.topic} ${section?.title ?? ''} ${course?.name ?? ''} ${task.notes}`);
    return words.every((w) => text.includes(w));
  });
}

// ---------------------------------------------------------------- Importing

const ImportTaskSchema = z.object({
  id: z.string().min(1),
  title: z.string().trim().min(1),
  estimateMinutes: z.number().int().min(5).max(30_000).default(45),
  estimated: z.boolean().default(true),
  difficulty: z.enum(['easy', 'medium', 'hard']).nullable().default(null),
  topic: z.string().default(''),
  notes: z.string().default(''),
  links: z.array(z.string()).default([]),
});

export const CourseImportSchema = z.object({
  courses: z
    .array(
      CourseSchema.omit({ createdAt: true, updatedAt: true, sections: true }).extend({
        sections: z
          .array(z.object({ id: z.string().min(1), title: z.string().trim().min(1), tasks: z.array(ImportTaskSchema) }))
          .min(1),
      }),
    )
    .default([]),
  guides: z.array(GuideSchema.omit({ lastOpenedAt: true, createdAt: true })).default([]),
});
export type CourseImport = z.infer<typeof CourseImportSchema>;

export const courseTaskId = (courseId: string, itemId: string): string => `${courseId}--${itemId}`;

interface CourseData {
  courses: Course[];
  tasks: Task[];
  guides: Guide[];
}

/**
 * Adds courses, or brings ones you already have up to date. What you have done to a task
 * (ticks, notes, logged time, planned days) is never touched, and nothing is removed.
 */
export function mergeCourseImport(saved: CourseData, incoming: CourseImport, nowIso: string): CourseData {
  const courses = [...saved.courses];
  const tasks = [...saved.tasks];
  const guides = [...saved.guides];
  const indexById = new Map(tasks.map((t, i) => [t.id, i]));
  const placeKey = (courseId: string | null, sectionId: string | null, title: string) =>
    `${courseId}\n${sectionId}\n${title}`;
  const indexByPlace = new Map(tasks.map((t, i) => [placeKey(t.courseId, t.sectionId, t.title), i]));

  for (const { sections, ...details } of incoming.courses) {
    const at = courses.findIndex((c) => c.id === details.id);
    const before = courses[at];
    const incomingIds = new Set(sections.map((s) => s.id));
    const course: Course = {
      ...details,
      sections: [
        ...sections.map(({ id, title }, order) => ({ id, title, order })),
        ...(before?.sections ?? [])
          .filter((s) => !incomingIds.has(s.id))
          .map((s, i) => ({ ...s, order: sections.length + i })),
      ],
      createdAt: before?.createdAt ?? nowIso,
      updatedAt: nowIso,
    };
    if (before) courses[at] = course;
    else courses.push(course);

    let courseOrder = 0;
    for (const section of sections) {
      for (const item of section.tasks) {
        const id = courseTaskId(course.id, item.id);
        const fromFile = {
          title: item.title,
          courseId: course.id,
          sectionId: section.id,
          courseOrder: courseOrder++,
          estimateMinutes: item.estimateMinutes,
          estimated: item.estimated,
          difficulty: item.difficulty,
          topic: item.topic,
          links: item.links,
        };
        const index = indexById.get(id) ?? indexByPlace.get(placeKey(course.id, section.id, item.title));
        const existing = index === undefined ? undefined : tasks[index];
        if (index !== undefined && existing) {
          tasks[index] = { ...existing, ...fromFile, links: [...new Set([...item.links, ...existing.links])] };
        } else {
          indexById.set(id, tasks.length);
          tasks.push(newTask({ ...fromFile, id, goalId: course.goalId, notes: item.notes }, nowIso));
        }
      }
    }
  }

  for (const guide of incoming.guides) {
    const at = guides.findIndex((g) => g.id === guide.id);
    const before = guides[at];
    if (before) guides[at] = { ...before, ...guide };
    else guides.push({ ...guide, lastOpenedAt: null, createdAt: nowIso });
  }
  return { courses, tasks, guides };
}
