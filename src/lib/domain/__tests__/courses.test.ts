import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { readSavedState } from '@/lib/store/migrate';
import { createInitialSecondBrainState } from '@/lib/store/seedDefaults';
import { compactState } from '@/lib/store/storage';
import type { SecondBrainState } from '@/lib/schemas';
import { buildOutlines, CourseImportSchema, findTasks, getNextCourseTasks, mergeCourseImport } from '../courses';
import { exportStateToJson, exportStateToMarkdown, importStateFromJson } from '../exportImport';

const NOW = '2027-01-01T09:00:00Z';

const step = (id: string, patch = {}) => ({
  id, title: id, estimateMinutes: 45, estimated: false, done: false, dependencies: [], links: [],
  difficulty: null, pattern: '', problemUrl: '', sentTaskId: null, completedAt: null, ...patch,
});

/** What version 7 saved, with one step already sent to tasks and one finished. */
function versionSeven(): Record<string, unknown> {
  const { courses, settings, ...rest } = createInitialSecondBrainState(NOW);
  void courses;
  const { courseOrder, ...weights } = settings.plannerWeights;
  return {
    ...rest,
    version: 7,
    settings: { ...settings, plannerWeights: { ...weights, roadmapOrder: courseOrder + 1 } },
    tasks: [{ id: 'sent', title: 'Sent', createdAt: NOW, updatedAt: NOW, notes: 'mine', roadmapId: 'rm', roadmapStepId: 's2', roadmapOrder: 1 }],
    agentRecipes: [{ ...rest.agentRecipes[0]!, id: 'mine', promptTemplate: 'Do {{roadmap_step}}', variables: ['roadmap_step'] }],
    backlinks: [{ id: 'b', fromType: 'roadmap_step', fromId: 's1', fromTitle: 's1', toType: 'roadmap', toId: 'rm', toTitle: 'AI', createdAt: NOW }],
    roadmaps: [{
      id: 'rm', name: 'AI', goalId: 'goal-ai', category: 'ai', driveUrl: '', sourceFile: 'AI.html', notes: 'n', createdAt: NOW, updatedAt: NOW,
      phases: [
        { id: 'p2', title: 'Two', order: 1, steps: [step('s3', { estimateMinutes: 1200, estimated: true })] },
        { id: 'p1', title: 'One', order: 0, steps: [
          step('s1', { done: true, completedAt: NOW, pattern: 'Arrays', problemUrl: 'https://example.com/p', links: ['https://example.com/v'], difficulty: 'easy' }),
          step('s2', { sentTaskId: 'sent' }),
        ] },
      ],
    }],
  };
}

const read = (value: unknown): SecondBrainState => {
  const result = readSavedState(value);
  if (!result.ok) throw result.error;
  return result.state;
};

describe('upgrading roadmaps', () => {
  it('turns every step into a task and keeps its progress', () => {
    const state = read(versionSeven());
    const [outline] = buildOutlines(state.courses, state.tasks).courses;
    expect(outline?.sections.map((s) => [s.section.title, s.tasks.map((t) => t.id)])).toEqual([
      ['One', ['rm--s1', 'sent']], ['Two', ['rm--s3']],
    ]);
    expect(state.tasks.find((t) => t.id === 'rm--s1')).toMatchObject({
      status: 'done', completedAt: NOW, topic: 'Arrays', difficulty: 'easy', goalId: 'goal-ai',
      links: ['https://example.com/p', 'https://example.com/v'],
    });
    expect(state.tasks.find((t) => t.id === 'sent')).toMatchObject({ title: 'Sent', notes: 'mine', courseId: 'rm', courseOrder: 1 });
    expect(state.settings.plannerWeights.courseOrder).toBe(2.5);
    expect(state.agentRecipes.find((r) => r.id === 'mine')).toMatchObject({ promptTemplate: 'Do {{course_task}}', variables: ['course_task'] });
    expect(state.backlinks[0]).toMatchObject({ fromType: 'task', fromId: 'rm--s1', toType: 'course', toId: 'rm' });
    expect(JSON.stringify(state)).not.toMatch(/roadmap_step|roadmapId/);
  });

  it('never drops roadmaps it cannot read', () => {
    expect(readSavedState({ ...versionSeven(), roadmaps: [{ id: 'x' }] }).ok).toBe(false);
  });

  it('saves compactly and reads back the same', () => {
    const state = read(versionSeven());
    const compact = JSON.parse(JSON.stringify(compactState(state)));
    expect(compact.tasks[1]).not.toHaveProperty('rolloverCount');
    expect(read(compact)).toEqual(state);
    expect(importStateFromJson(exportStateToJson(state))).toMatchObject({ ok: true, state: { courses: state.courses } });
    expect(exportStateToMarkdown(state, { includeBudget: false })).toContain('### AI (1/3 tasks)');
  });
});

describe('courses', () => {
  const bundle = CourseImportSchema.parse({
    courses: [{ id: 'dsa', name: 'DSA', category: 'dsa', sections: [
      { id: 'p1', title: 'Part 1', tasks: [
        { id: 'a', title: 'Kadane’s Algorithm', topic: 'Arrays' },
        { id: 'b', title: 'Coin change', topic: 'Dynamic Programming' },
      ] },
      { id: 'p2', title: 'Part 2', tasks: [{ id: 'c', title: 'Target sum', topic: 'Dynamic Programming' }] },
    ] }],
  });
  const empty = { courses: [], tasks: [], guides: [] };

  it('searches title, topic, section and course, ignoring accents and quotes', () => {
    const data = mergeCourseImport(empty, bundle, NOW);
    const find = (q: string) => findTasks(buildOutlines(data.courses, data.tasks), q).map((h) => h.task.id);
    expect(find("kadane's")).toEqual(['dsa--a']);
    expect(find('programming DYNAMIC')).toEqual(['dsa--b', 'dsa--c']);
    expect(find('part 2 sum')).toEqual(['dsa--c']);
    expect(find('graph')).toEqual([]);
  });

  it('updates a course without losing your progress or adding copies', () => {
    const first = mergeCourseImport(empty, bundle, NOW);
    const mine = { ...first, tasks: first.tasks.map((t) => (t.id === 'dsa--a' ? { ...t, status: 'done' as const, notes: 'my note' } : t)) };
    const changed = structuredClone(bundle);
    changed.courses[0]!.sections[0]!.tasks[0]!.title = 'Kadane';
    changed.courses[0]!.sections.pop();
    const next = mergeCourseImport(mine, changed, NOW);
    expect(next.tasks).toHaveLength(3);
    expect(next.tasks[0]).toMatchObject({ title: 'Kadane', status: 'done', notes: 'my note' });
    const [outline] = buildOutlines(next.courses, next.tasks).courses;
    expect(outline?.sections.map((s) => s.section.title)).toEqual(['Part 1', 'Part 2']);
    expect(getNextCourseTasks(outline!, new Set(['dsa--b']), 5).map((t) => t.id)).toEqual(['dsa--c']);
  });
});

/** Vishwa's own files. They stay on the laptop, so this is skipped anywhere else. */
const BACKUP = 'seed/backup-before-tasks-2027-01-01.json';
const LIBRARY = 'library/import.json';
describe.skipIf(!existsSync(BACKUP) || !existsSync(LIBRARY))('the real backup', () => {
  it('keeps every course, section, step, link and hour, then takes in the library', () => {
    const raw = JSON.parse(readFileSync(BACKUP, 'utf8'));
    const state = read(raw);
    type Step = { title: string; estimateMinutes: number; links: string[]; problemUrl: string; done: boolean };
    type Saved = { id: string; name: string; notes: string; phases: Array<{ id: string; title: string; steps: Step[] }> };
    const before = (raw.roadmaps as Saved[]).map((r) => ({
      id: r.id, name: r.name, notes: r.notes,
      sections: r.phases.map((p) => ({
        id: p.id, title: p.title,
        tasks: p.steps.map((s) => [s.title, s.estimateMinutes, s.done, [...new Set([s.problemUrl, ...s.links].filter(Boolean))]]),
      })),
    }));
    const after = buildOutlines(state.courses, state.tasks).courses.map(({ course, sections }) => ({
      id: course.id, name: course.name, notes: course.notes,
      sections: sections.map(({ section, tasks }) => ({
        id: section.id, title: section.title,
        tasks: tasks.map((t) => [t.title, t.estimateMinutes, t.status === 'done', t.links]),
      })),
    }));
    expect(after).toEqual(before);
    expect(state.tasks).toHaveLength(3836);
    expect(state.guides).toHaveLength(raw.guides.length);

    const bundle = CourseImportSchema.parse(JSON.parse(readFileSync(LIBRARY, 'utf8')));
    const merged = { ...state, ...mergeCourseImport(state, bundle, NOW) };
    expect([merged.courses.length, merged.tasks.length, merged.guides.length]).toEqual([19, 4232, 22]);
    expect(new Set(merged.tasks.map((t) => t.id)).size).toBe(4232);
    const size = JSON.stringify(compactState(merged)).length;
    console.log('saved size, characters:', size);
    expect(size).toBeLessThan(2_500_000);
  });
});
