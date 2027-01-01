import { z } from 'zod';
import type { Course, Task } from '@/lib/schemas';
import { courseTaskId } from '@/lib/domain/courses';
import { newTask } from '@/lib/domain/tasks';

/**
 * Before version 8 the planner kept courses as "roadmaps" holding their own steps, apart from tasks.
 * This reads that older shape and turns every step into a task, so nothing else has to know about it.
 */
const StepSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  estimateMinutes: z.number().int().min(5).max(30_000).default(45),
  estimated: z.boolean().default(false),
  done: z.boolean().default(false),
  links: z.array(z.string()).default([]),
  difficulty: z.enum(['easy', 'medium', 'hard']).nullable().default(null),
  pattern: z.string().default(''),
  problemUrl: z.string().default(''),
  sentTaskId: z.string().nullable().default(null),
  completedAt: z.string().nullable().default(null),
});

const RoadmapSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  goalId: z.string().nullable().default(null),
  category: z.enum(['ai', 'dsa', 'tuf', 'backend', 'content', 'chess', 'other']).default('ai'),
  driveUrl: z.string().default(''),
  sourceFile: z.string().default(''),
  phases: z
    .array(
      z.object({
        id: z.string().min(1),
        title: z.string().min(1),
        order: z.number().int().min(0),
        steps: z.array(StepSchema).default([]),
      }),
    )
    .default([]),
  notes: z.string().default(''),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});

type Row = Record<string, unknown>;
const isRow = (v: unknown): v is Row => typeof v === 'object' && v !== null && !Array.isArray(v);
const rows = (v: unknown): Row[] => (Array.isArray(v) ? v.filter(isRow) : []);

const RENAMED_RECIPES: Record<string, { title?: string; description: string }> = {
  'recipe-roadmap-sprint': {
    title: 'Course Task to Concrete Sprint',
    description: 'Turn a dense course task into 25–60m executable tasks with a tiny portfolio artifact.',
  },
  'recipe-script-from-build': {
    description: 'Convert a finished project, course task, or paper into a tight 60-second script and B-roll shot list.',
  },
};

function renameRecipe(recipe: Row): Row {
  const text = (v: unknown) =>
    typeof v === 'string'
      ? v.replaceAll('{{roadmap_step}}', '{{course_task}}').replaceAll('Roadmap step: {{', 'Course task: {{')
      : v;
  const standard = RENAMED_RECIPES[String(recipe.id)];
  const untouched = (v: unknown) => typeof v === 'string' && /roadmap/i.test(v);
  return {
    ...recipe,
    title: standard?.title && untouched(recipe.title) ? standard.title : recipe.title,
    description: standard && untouched(recipe.description) ? standard.description : recipe.description,
    promptTemplate: text(recipe.promptTemplate),
    variables: Array.isArray(recipe.variables)
      ? recipe.variables.map((v) => (v === 'roadmap_step' ? 'course_task' : v))
      : recipe.variables,
  };
}

/** Throws a ZodError when the saved roadmaps can't be read, so the caller sets the data aside untouched. */
export function upgradeLegacyRoadmaps(raw: unknown): unknown {
  if (!isRow(raw) || !('roadmaps' in raw) || !Array.isArray(raw.tasks)) return raw;
  const { roadmaps: savedRoadmaps, ...rest } = raw;
  const roadmaps = z.array(RoadmapSchema).parse(savedRoadmaps);

  const taskIds = new Set(rows(raw.tasks).map((t) => String(t.id)));
  /** Steps you had already sent to your tasks: that task carries on as the course task. */
  const placeOfTask = new Map<string, Partial<Task>>();
  const taskOfStep = new Map<string, string>();
  const created: Task[] = [];

  const courses = roadmaps.map(({ phases, ...rm }): Course => {
    let courseOrder = 0;
    const ordered = [...phases].sort((a, b) => a.order - b.order);
    for (const phase of ordered) {
      for (const step of phase.steps) {
        const place: Partial<Task> = {
          courseId: rm.id,
          sectionId: phase.id,
          courseOrder: courseOrder++,
          estimateMinutes: step.estimateMinutes,
          estimated: step.estimated,
          difficulty: step.difficulty,
          topic: step.pattern,
          ...(step.done ? { status: 'done', completedAt: step.completedAt ?? rm.updatedAt } : {}),
        };
        if (step.sentTaskId && taskIds.has(step.sentTaskId)) {
          placeOfTask.set(step.sentTaskId, place);
          taskOfStep.set(step.id, step.sentTaskId);
          continue;
        }
        const id = courseTaskId(rm.id, step.id);
        taskOfStep.set(step.id, id);
        created.push(
          newTask(
            {
              ...place,
              id,
              title: step.title,
              goalId: rm.goalId,
              links: [...new Set([step.problemUrl, ...step.links].filter(Boolean))],
            },
            rm.createdAt,
          ),
        );
      }
    }
    return { ...rm, sections: ordered.map(({ id, title }, order) => ({ id, title, order })) };
  });

  const entity = (type: unknown, id: unknown) =>
    type === 'roadmap_step'
      ? { type: 'task', id: taskOfStep.get(String(id)) ?? id }
      : { type: type === 'roadmap' ? 'course' : type, id };
  const settings = isRow(raw.settings) ? { ...raw.settings } : raw.settings;
  if (isRow(settings) && isRow(settings.plannerWeights) && 'roadmapOrder' in settings.plannerWeights) {
    const { roadmapOrder, ...weights } = settings.plannerWeights;
    settings.plannerWeights = { courseOrder: roadmapOrder, ...weights };
  }

  return {
    ...rest,
    settings,
    courses,
    tasks: [
      ...raw.tasks.map((t: unknown) => (isRow(t) ? { ...t, ...placeOfTask.get(String(t.id)) } : t)),
      ...created,
    ],
    agentRecipes: Array.isArray(raw.agentRecipes)
      ? raw.agentRecipes.map((r: unknown) => (isRow(r) ? renameRecipe(r) : r))
      : raw.agentRecipes,
    backlinks: Array.isArray(raw.backlinks)
      ? raw.backlinks.map((b: unknown) => {
          if (!isRow(b)) return b;
          const from = entity(b.fromType, b.fromId);
          const to = entity(b.toType, b.toId);
          return { ...b, fromType: from.type, fromId: from.id, toType: to.type, toId: to.id };
        })
      : raw.backlinks,
    inbox: Array.isArray(raw.inbox)
      ? raw.inbox.map((item: unknown) => {
          if (!isRow(item) || !isRow(item.triagedTo)) return item;
          const to = entity(item.triagedTo.entityType, item.triagedTo.entityId);
          return { ...item, triagedTo: { entityType: to.type, entityId: to.id } };
        })
      : raw.inbox,
  };
}
