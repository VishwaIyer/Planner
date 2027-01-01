'use client';

import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  CheckCircle2,
  Circle,
  ExternalLink,
  FileJson,
  FolderOpen,
  Plus,
  Send,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { z } from 'zod';
import {
  GuideSchema,
  RoadmapSchema,
  RoadmapStepSchema,
  type Guide,
  type Roadmap,
  type RoadmapPhase,
  type RoadmapStep,
} from '@/lib/schemas';
import { makeId, useSecondBrain } from '@/lib/store/useSecondBrain';
import { libraryUrl } from '@/lib/domain/library';
import { formatMinutesCompact } from '@/lib/domain/time';

const CATEGORY_LABELS: Record<Roadmap['category'], string> = {
  ai: 'AI / ML',
  dsa: 'DSA',
  tuf: 'TakeUForward',
  backend: 'Backend',
  content: 'Content',
  chess: 'Chess',
  other: 'Other',
};

const FlexibleStepImportSchema = z.object({
  id: z.string().min(1).optional(),
  title: z.string().min(1),
  estimateMinutes: RoadmapStepSchema.shape.estimateMinutes.removeDefault().optional(),
  estimated: z.boolean().optional(),
  done: z.boolean().optional(),
  dependencies: z.array(z.string()).optional(),
  links: z.array(z.string()).optional(),
  difficulty: z.enum(['easy', 'medium', 'hard']).nullable().optional(),
  pattern: z.string().optional(),
  problemUrl: z.string().optional(),
});

const FlexiblePhaseImportSchema = z.object({
  id: z.string().min(1).optional(),
  title: z.string().min(1),
  order: z.number().int().min(0).optional(),
  steps: z.array(FlexibleStepImportSchema).default([]),
});

const FlexibleRoadmapImportSchema = z.object({
  id: z.string().min(1).optional(),
  name: z.string().min(1),
  goalId: z.string().nullable().optional(),
  category: z.enum(['ai', 'dsa', 'tuf', 'backend', 'content', 'chess', 'other']).optional(),
  driveUrl: z.string().optional(),
  sourceFile: z.string().optional(),
  notes: z.string().optional(),
  phases: z.array(FlexiblePhaseImportSchema).default([]),
});

const FlexibleRoadmapBundleSchema = z.union([
  z.array(FlexibleRoadmapImportSchema),
  z.object({
    roadmaps: z.array(FlexibleRoadmapImportSchema),
    guides: z.array(GuideSchema.omit({ lastOpenedAt: true, createdAt: true })).default([]),
  }),
  FlexibleRoadmapImportSchema,
]);

function computeRoadmapStats(roadmap: Roadmap) {
  let totalSteps = 0;
  let doneSteps = 0;
  let totalMinutes = 0;
  let nextStep: { phase: RoadmapPhase; step: RoadmapStep } | null = null;

  const sortedPhases = [...roadmap.phases].sort((a, b) => a.order - b.order);
  for (const phase of sortedPhases) {
    for (const step of phase.steps) {
      totalSteps += 1;
      totalMinutes += step.estimateMinutes;
      if (step.done) {
        doneSteps += 1;
      } else if (!nextStep) {
        nextStep = { phase, step };
      }
    }
  }

  const percent = totalSteps === 0 ? 0 : Math.round((doneSteps / totalSteps) * 100);
  return { totalSteps, doneSteps, totalMinutes, percent, nextStep };
}

function buildTufStarterRoadmap(goalId: string | null): Roadmap {
  const now = new Date().toISOString();
  return {
    id: 'rm-tuf-dsa-2027',
    name: 'TakeUForward / DSA & Java Contest Prep',
    goalId,
    category: 'tuf',
    driveUrl: '',
    sourceFile: 'template:tuf-dsa-contest-2027',
    notes: 'Opt-in starter template aligned with the 14 March 2027 Java programming contest.',
    createdAt: now,
    updatedAt: now,
    phases: [
      {
        id: 'tuf-p1',
        title: 'Phase 1 — Arrays, Hashing & Two Pointers',
        order: 0,
        steps: [
          {
            id: 'tuf-p1-s1',
            title: 'Prefix sums, subarray sum equals K & Kadane variants',
            estimateMinutes: 60,
            estimated: true,
            done: false,
            dependencies: [],
            links: ['https://takeuforward.org/strivers-a2z-dsa-course/strivers-a2z-dsa-course-sheet-2/'],
            difficulty: 'medium',
            pattern: 'Prefix Sum / Sliding Window',
            problemUrl: '',
            sentTaskId: null,
            completedAt: null,
          },
          {
            id: 'tuf-p1-s2',
            title: 'Two pointers & Dutch National Flag / 3Sum / 4Sum',
            estimateMinutes: 60,
            estimated: true,
            done: false,
            dependencies: [],
            links: [],
            difficulty: 'medium',
            pattern: 'Two Pointers',
            problemUrl: '',
            sentTaskId: null,
            completedAt: null,
          },
        ],
      },
      {
        id: 'tuf-p2',
        title: 'Phase 2 — Binary Search, Trees & Graphs',
        order: 1,
        steps: [
          {
            id: 'tuf-p2-s1',
            title: 'Binary search on answer (monotonic predicates in Java)',
            estimateMinutes: 75,
            estimated: true,
            done: false,
            dependencies: [],
            links: [],
            difficulty: 'medium',
            pattern: 'Binary Search on Answer',
            problemUrl: '',
            sentTaskId: null,
            completedAt: null,
          },
          {
            id: 'tuf-p2-s2',
            title: 'Shortest paths: BFS, 0-1 BFS, Dijkstra with PriorityQueue',
            estimateMinutes: 90,
            estimated: true,
            done: false,
            dependencies: [],
            links: [],
            difficulty: 'hard',
            pattern: 'Shortest Path',
            problemUrl: '',
            sentTaskId: null,
            completedAt: null,
          },
        ],
      },
      {
        id: 'tuf-p3',
        title: 'Phase 3 — Dynamic Programming & Timed Contest Drills',
        order: 2,
        steps: [
          {
            id: 'tuf-p3-s1',
            title: '1D/2D DP: knapsack, LIS, grid paths & space optimization',
            estimateMinutes: 90,
            estimated: true,
            done: false,
            dependencies: [],
            links: [],
            difficulty: 'hard',
            pattern: 'Dynamic Programming',
            problemUrl: '',
            sentTaskId: null,
            completedAt: null,
          },
          {
            id: 'tuf-p3-s2',
            title: '2-hour simulated Java contest (fast I/O + edge-case review)',
            estimateMinutes: 120,
            estimated: true,
            done: false,
            dependencies: [],
            links: [],
            difficulty: 'hard',
            pattern: 'Contest Simulation',
            problemUrl: '',
            sentTaskId: null,
            completedAt: null,
          },
        ],
      },
    ],
  };
}

function mergeImportedRoadmap(
  incoming: z.infer<typeof FlexibleRoadmapImportSchema>,
  existingList: Roadmap[]
): { roadmap: Roadmap; isUpdate: boolean } {
  const now = new Date().toISOString();
  // An exact id wins, so two roadmaps made from one document stay apart.
  const sameId = existingList.find((r) => incoming.id && r.id === incoming.id);
  const match = sameId ?? existingList.find(
    (r) =>
      (incoming.sourceFile && r.sourceFile && r.sourceFile === incoming.sourceFile) ||
      r.name.trim().toLowerCase() === incoming.name.trim().toLowerCase()
  );

  const existingStepsById = new Map<string, RoadmapStep>();
  const existingStepsByTitle = new Map<string, RoadmapStep>();
  if (match) {
    for (const p of match.phases) {
      for (const s of p.steps) {
        existingStepsById.set(s.id, s);
        existingStepsByTitle.set(s.title.trim().toLowerCase(), s);
      }
    }
  }

  const phases: RoadmapPhase[] = incoming.phases.map((p, pIdx) => ({
    id: p.id ?? makeId('phase'),
    title: p.title.trim(),
    order: p.order ?? pIdx,
    steps: p.steps.map((s) => {
      const prev =
        (s.id ? existingStepsById.get(s.id) : undefined) ??
        existingStepsByTitle.get(s.title.trim().toLowerCase());
      const missingEstimate = s.estimateMinutes === undefined;
      return {
        id: prev?.id ?? s.id ?? makeId('step'),
        title: s.title.trim(),
        estimateMinutes: s.estimateMinutes ?? prev?.estimateMinutes ?? 45,
        estimated: s.estimated ?? (missingEstimate ? true : false),
        done: prev ? prev.done : (s.done ?? false),
        dependencies: s.dependencies ?? prev?.dependencies ?? [],
        links: s.links ?? prev?.links ?? [],
        difficulty: s.difficulty ?? prev?.difficulty ?? null,
        pattern: s.pattern ?? prev?.pattern ?? '',
        problemUrl: s.problemUrl ?? prev?.problemUrl ?? '',
        sentTaskId: prev?.sentTaskId ?? null,
        completedAt: prev?.completedAt ?? null,
      };
    }),
  }));

  const validated = RoadmapSchema.parse({
    id: match?.id ?? incoming.id ?? makeId('rm'),
    name: incoming.name.trim(),
    goalId: incoming.goalId ?? match?.goalId ?? null,
    category: incoming.category ?? match?.category ?? 'ai',
    driveUrl: incoming.driveUrl ?? match?.driveUrl ?? '',
    sourceFile: incoming.sourceFile ?? match?.sourceFile ?? '',
    notes: incoming.notes ?? match?.notes ?? '',
    phases,
    createdAt: match?.createdAt ?? now,
    updatedAt: now,
  });

  return { roadmap: validated, isUpdate: Boolean(match) };
}

export function RoadmapsView() {
  const { state, actions } = useSecondBrain();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showNewForm, setShowNewForm] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  // New roadmap form state
  const [newName, setNewName] = useState('');
  const [newGoalId, setNewGoalId] = useState<string>(state.goals[0]?.id ?? '');
  const [newCategory, setNewCategory] = useState<Roadmap['category']>('ai');
  const [newDriveUrl, setNewDriveUrl] = useState('');
  const [newNotes, setNewNotes] = useState('');

  // Inline add phase / step state
  const [newPhaseTitle, setNewPhaseTitle] = useState('');
  const [addingStepPhaseId, setAddingStepPhaseId] = useState<string | null>(null);
  const [newStepTitle, setNewStepTitle] = useState('');
  const [newStepMinutes, setNewStepMinutes] = useState('45');
  const [newStepUrl, setNewStepUrl] = useState('');

  // JSON importer state
  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [importPreview, setImportPreview] = useState<
    Array<{ roadmap: Roadmap; isUpdate: boolean }>
  >([]);
  const [importGuides, setImportGuides] = useState<Guide[]>([]);
  /** Phases you opened or closed by hand. Otherwise only the phase with the next step is open. */
  const [phaseOpen, setPhaseOpen] = useState<Record<string, boolean>>({});
  const detailRef = useRef<HTMLElement>(null);

  const activeRoadmap = useMemo(() => {
    if (selectedId) {
      return state.roadmaps.find((r) => r.id === selectedId) ?? state.roadmaps[0] ?? null;
    }
    return state.roadmaps[0] ?? null;
  }, [state.roadmaps, selectedId]);

  const yearlyCapacityHours = useMemo(() => {
    const weeklyMins = state.settings.weekdayCapacitiesMinutes.reduce((a, b) => a + b, 0);
    return Math.round((weeklyMins * 52) / 60);
  }, [state.settings.weekdayCapacitiesMinutes]);

  const totalExistingRoadmapHours = useMemo(() => {
    const mins = state.roadmaps.reduce(
      (sum, rm) => sum + computeRoadmapStats(rm).totalMinutes,
      0
    );
    return Math.round(mins / 60);
  }, [state.roadmaps]);

  const goalMap = useMemo(
    () => new Map(state.goals.map((g) => [g.id, g])),
    [state.goals]
  );

  function flash(msg: string) {
    setStatusNotice(msg);
    setTimeout(() => setStatusNotice((cur) => (cur === msg ? null : cur)), 3500);
  }

  function handleCreateRoadmap(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    const now = new Date().toISOString();
    const created: Roadmap = {
      id: makeId('rm'),
      name: newName.trim(),
      goalId: newGoalId || null,
      category: newCategory,
      driveUrl: newDriveUrl.trim(),
      sourceFile: '',
      phases: [],
      notes: newNotes.trim(),
      createdAt: now,
      updatedAt: now,
    };
    actions.upsertRoadmap(created);
    setSelectedId(created.id);
    setNewName('');
    setNewDriveUrl('');
    setNewNotes('');
    setShowNewForm(false);
    flash(`Created roadmap "${created.name}".`);
  }

  function handleLoadTufTemplate() {
    const existing = state.roadmaps.find((r) => r.id === 'rm-tuf-dsa-2027');
    if (existing) {
      setSelectedId(existing.id);
      flash('TakeUForward / DSA & Contest template is already in your library.');
      return;
    }
    const aiJobGoal = state.goals[0]?.id ?? null;
    const tuf = buildTufStarterRoadmap(aiJobGoal);
    actions.upsertRoadmap(tuf);
    setSelectedId(tuf.id);
    flash('Added TakeUForward / DSA & Contest starter roadmap.');
  }

  function handleAddPhase(e: React.FormEvent) {
    e.preventDefault();
    if (!activeRoadmap || !newPhaseTitle.trim()) return;
    const nextPhase: RoadmapPhase = {
      id: makeId('phase'),
      title: newPhaseTitle.trim(),
      order: activeRoadmap.phases.length,
      steps: [],
    };
    actions.upsertRoadmap({
      ...activeRoadmap,
      phases: [...activeRoadmap.phases, nextPhase],
      updatedAt: new Date().toISOString(),
    });
    setNewPhaseTitle('');
  }

  function handleAddStep(e: React.FormEvent, phaseId: string) {
    e.preventDefault();
    if (!activeRoadmap || !newStepTitle.trim()) return;
    const mins = Math.max(5, Math.min(1440, parseInt(newStepMinutes, 10) || 45));
    const step: RoadmapStep = {
      id: makeId('step'),
      title: newStepTitle.trim(),
      estimateMinutes: mins,
      estimated: false,
      done: false,
      dependencies: [],
      links: [],
      difficulty: null,
      pattern: '',
      problemUrl: newStepUrl.trim(),
      sentTaskId: null,
      completedAt: null,
    };
    actions.upsertRoadmap({
      ...activeRoadmap,
      phases: activeRoadmap.phases.map((p) =>
        p.id === phaseId ? { ...p, steps: [...p.steps, step] } : p
      ),
      updatedAt: new Date().toISOString(),
    });
    setNewStepTitle('');
    setNewStepMinutes('45');
    setNewStepUrl('');
    setAddingStepPhaseId(null);
  }

  function handleTurnStepIntoContent(roadmap: Roadmap, phase: RoadmapPhase, step: RoadmapStep) {
    const now = new Date().toISOString();
    const contentId = makeId('content');
    actions.upsertContentItem({
      id: contentId,
      title: `What I learned: ${step.title}`,
      pillar: 'tech',
      stage: 'idea',
      hook: `Breakdown of ${step.title} from ${roadmap.name} (${phase.title}).`,
      format: 'short_reel',
      platforms: ['LinkedIn', 'Instagram'],
      script: '',
      shotList: '',
      driveUrl: roadmap.driveUrl,
      publishDateKey: null,
      result: '',
      parentContentId: null,
      createdAt: now,
      updatedAt: now,
    });
    actions.addBacklink({
      fromType: 'roadmap_step',
      fromId: step.id,
      fromTitle: step.title,
      toType: 'content',
      toId: contentId,
      toTitle: `What I learned: ${step.title}`,
      relation: 'turned_into_content',
    });
    flash(`Created content idea from "${step.title}".`);
  }

  const activeNextPhaseId = activeRoadmap ? computeRoadmapStats(activeRoadmap).nextStep?.phase.id : undefined;
  const openTaskIds = useMemo(
    () => new Set(state.tasks.filter((t) => t.status !== 'done' && t.status !== 'dropped').map((t) => t.id)),
    [state.tasks]
  );

  function selectRoadmap(id: string) {
    setSelectedId(id);
    // On a phone the roadmap itself is below the whole list.
    if (window.innerWidth < 1024) {
      requestAnimationFrame(() => detailRef.current?.scrollIntoView({ block: 'start' }));
    }
  }

  async function handleLibraryImport() {
    try {
      const res = await fetch('/api/library/import.json');
      if (!res.ok) throw new Error();
      parseImport(await res.text());
    } catch {
      setImportError('There’s no import.json in this laptop’s library folder.');
    }
  }

  function handleParseImport(raw: string) {
    setImportText(raw);
    parseImport(raw);
  }

  function parseImport(raw: string) {
    setImportError(null);
    setImportGuides([]);
    if (!raw.trim()) {
      setImportPreview([]);
      return;
    }
    try {
      const json = JSON.parse(raw);
      const parsed = FlexibleRoadmapBundleSchema.safeParse(json);
      if (!parsed.success) {
        setImportPreview([]);
        setImportError(
          parsed.error.issues
            .slice(0, 3)
            .map((i) => `${i.path.join('.') || 'root'}: ${i.message}`)
            .join('; ')
        );
        return;
      }
      const list = Array.isArray(parsed.data)
        ? parsed.data
        : 'roadmaps' in parsed.data
          ? parsed.data.roadmaps
          : [parsed.data];
      const merged = list.map((item) => mergeImportedRoadmap(item, state.roadmaps));
      setImportPreview(merged);
      if (!Array.isArray(parsed.data) && 'guides' in parsed.data) {
        const now = new Date().toISOString();
        setImportGuides(
          parsed.data.guides.map((g) => {
            const saved = state.guides.find((x) => x.id === g.id);
            return { ...g, lastOpenedAt: saved?.lastOpenedAt ?? null, createdAt: saved?.createdAt ?? now };
          })
        );
      }
    } catch (err) {
      setImportPreview([]);
      setImportError(err instanceof Error ? err.message : 'Invalid JSON');
    }
  }

  function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        handleParseImport(reader.result);
      }
    };
    reader.readAsText(file);
  }

  function handleConfirmImport() {
    if (importPreview.length === 0) return;
    // New ones go to the top, so the last one added is listed first.
    for (const item of [...importPreview].reverse()) actions.upsertRoadmap(item.roadmap);
    for (const guide of [...importGuides].reverse()) actions.upsertGuide(guide);
    setSelectedId(importPreview[0]?.roadmap.id ?? null);
    flash(
      `Imported ${importPreview.length} roadmap${importPreview.length === 1 ? '' : 's'}${
        importGuides.length > 0 ? ` and ${importGuides.length} guides` : ''
      }. Progress you’d already made is kept.`
    );
    setImportText('');
    setImportPreview([]);
    setImportGuides([]);
    setImportError(null);
    setShowImport(false);
  }

  const importTotalHours = useMemo(() => {
    const mins = importPreview.reduce(
      (sum, item) => sum + computeRoadmapStats(item.roadmap).totalMinutes,
      0
    );
    return Math.round(mins / 60);
  }, [importPreview]);

  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-8 lg:px-10 lg:py-12">
      {/* Header */}
      <header className="flex flex-col gap-5 pb-8 hairline-b md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="font-title-wide text-[clamp(2rem,4vw,3.1rem)] leading-[1.06] text-text">
            Roadmaps
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
            Your learning plans, phase by phase. Drag their next steps into a day from Today.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => {
              setShowImport((v) => !v);
              setShowNewForm(false);
            }}
            className="inline-flex min-h-[44px] items-center gap-2 border border-[var(--hairline-strong)] bg-surface px-4 text-sm text-text transition-colors hover:border-text/40"
          >
            <FileJson className="h-4 w-4 text-muted" />
            Import JSON
          </button>
          <button
            type="button"
            onClick={handleLoadTufTemplate}
            className="inline-flex min-h-[44px] items-center gap-2 border border-[var(--hairline-strong)] bg-surface px-4 text-sm text-text transition-colors hover:border-ember hover:text-ember"
          >
            <Sparkles className="h-4 w-4 text-muted" />
            TakeUForward / DSA Starter
          </button>
          <button
            type="button"
            onClick={() => {
              setShowNewForm((v) => !v);
              setShowImport(false);
            }}
            className="inline-flex min-h-[44px] items-center gap-2 bg-ember px-4 text-sm font-medium text-ink transition-opacity hover:opacity-90"
          >
            <Plus className="h-4 w-4" />
            New roadmap
          </button>
        </div>
      </header>

      {statusNotice && (
        <div
          role="status"
          className="mt-5 flex items-center justify-between border-l-2 border-ember bg-surface px-4 py-3 text-sm text-text"
        >
          <span>{statusNotice}</span>
          <button
            type="button"
            onClick={() => setStatusNotice(null)}
            aria-label="Dismiss notice"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-muted hover:text-text"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* New Roadmap Form */}
      {showNewForm && (
        <form
          onSubmit={handleCreateRoadmap}
          className="mt-6 space-y-4 border-b border-[var(--hairline)] bg-surface p-6"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-title-display text-lg text-text">Create roadmap</h2>
            <button
              type="button"
              onClick={() => setShowNewForm(false)}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-muted hover:text-text"
              aria-label="Close form"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <label className="block space-y-1.5 text-sm">
              <span className="text-muted">Roadmap name</span>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. LLM Systems & Evaluation"
                className="min-h-[44px] w-full border border-[var(--hairline-strong)] bg-ink px-3 text-text placeholder:text-muted/90"
              />
            </label>
            <label className="block space-y-1.5 text-sm">
              <span className="text-muted">Linked 2027 goal</span>
              <select
                value={newGoalId}
                onChange={(e) => setNewGoalId(e.target.value)}
                className="min-h-[44px] w-full border border-[var(--hairline-strong)] bg-ink px-3 text-text"
              >
                <option value="">Unassigned</option>
                {state.goals.map((g) => (
                  <option key={g.id} value={g.id}>
                    #{g.priority} {g.title}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1.5 text-sm">
              <span className="text-muted">Category</span>
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as Roadmap['category'])}
                className="min-h-[44px] w-full border border-[var(--hairline-strong)] bg-ink px-3 text-text"
              >
                {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1.5 text-sm">
              <span className="text-muted">Google Drive link (paste-a-link)</span>
              <input
                type="url"
                value={newDriveUrl}
                onChange={(e) => setNewDriveUrl(e.target.value)}
                placeholder="https://drive.google.com/..."
                className="min-h-[44px] w-full border border-[var(--hairline-strong)] bg-ink px-3 text-text placeholder:text-muted/90"
              />
            </label>
          </div>
          <label className="block space-y-1.5 text-sm">
            <span className="text-muted">Notes</span>
            <textarea
              rows={2}
              value={newNotes}
              onChange={(e) => setNewNotes(e.target.value)}
              placeholder="Scope, milestones, or source notes"
              className="w-full border border-[var(--hairline-strong)] bg-ink p-3 text-text placeholder:text-muted/90"
            />
          </label>
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setShowNewForm(false)}
              className="min-h-[44px] px-4 text-sm text-muted hover:text-text"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[44px] bg-ember px-5 text-sm font-medium text-ink"
            >
              Save roadmap
            </button>
          </div>
        </form>
      )}

      {/* JSON Roadmap Importer */}
      {showImport && (
        <section className="mt-6 space-y-4 border-b border-[var(--hairline)] bg-surface p-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-title-display text-lg text-text">JSON Roadmap Importer</h2>
              <p className="mt-1 text-xs text-muted">
                Validates with Zod. Re-importing the same roadmap updates steps without duplicating tasks or losing completed progress.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowImport(false)}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-muted hover:text-text"
              aria-label="Close importer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleLibraryImport}
              className="inline-flex min-h-[44px] items-center gap-2 border border-[var(--hairline-strong)] bg-ink px-4 text-sm text-text hover:border-text/40"
            >
              <FolderOpen className="h-4 w-4 text-muted" aria-hidden="true" />
              Add from my library
            </button>
            <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 border border-[var(--hairline-strong)] bg-ink px-4 text-sm text-text hover:border-text/40">
              <Upload className="h-4 w-4 text-muted" />
              Upload .json file
              <input
                type="file"
                accept=".json,application/json"
                onChange={handleFileUpload}
                className="sr-only"
              />
            </label>
            <button
              type="button"
              onClick={() =>
                handleParseImport(
                  JSON.stringify(
                    {
                      name: 'Example AI Engineering Track',
                      category: 'ai',
                      driveUrl: '',
                      phases: [
                        {
                          title: 'Phase 1 — Foundations',
                          steps: [
                            { title: 'Build RAG evaluation harness', estimateMinutes: 90 },
                            { title: 'Benchmark embedding models' },
                          ],
                        },
                      ],
                    },
                    null,
                    2
                  )
                )
              }
              className="min-h-[44px] px-3 text-xs text-muted underline underline-offset-4 hover:text-text"
            >
              Load example JSON structure
            </button>
          </div>

          <textarea
            rows={7}
            value={importText}
            onChange={(e) => handleParseImport(e.target.value)}
            placeholder='Paste roadmap JSON here: { "name": "...", "phases": [{ "title": "...", "steps": [{ "title": "...", "estimateMinutes": 60 }] }] }'
            className="w-full border border-[var(--hairline-strong)] bg-ink p-3 font-mono text-xs text-text placeholder:text-muted/90"
          />

          {importError && (
            <p className="border-l-2 border-ember pl-3 text-sm text-ember">
              Validation error: {importError}
            </p>
          )}

          {importPreview.length > 0 && (
            <div className="space-y-3">
              <div className="overflow-x-auto border-t border-[var(--hairline)]">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="hairline-b text-xs text-muted">
                      <th className="py-2.5 pr-4 font-normal">Name</th>
                      <th className="py-2.5 pr-4 font-normal">Mode</th>
                      <th className="py-2.5 pr-4 font-normal">Phases</th>
                      <th className="py-2.5 pr-4 font-normal">Steps</th>
                      <th className="py-2.5 text-right font-normal">Total hours</th>
                    </tr>
                  </thead>
                  <tbody>
                    {importPreview.map(({ roadmap, isUpdate }) => {
                      const stats = computeRoadmapStats(roadmap);
                      return (
                        <tr key={roadmap.id} className="hairline-b">
                          <td className="py-2.5 pr-4 text-text">{roadmap.name}</td>
                          <td className="py-2.5 pr-4 text-xs text-muted">
                            {isUpdate ? 'Update (preserves progress)' : 'New roadmap'}
                          </td>
                          <td className="font-num py-2.5 pr-4 text-muted">
                            {roadmap.phases.length}
                          </td>
                          <td className="font-num py-2.5 pr-4 text-muted">{stats.totalSteps}</td>
                          <td className="font-num py-2.5 text-right text-text">
                            {(stats.totalMinutes / 60).toFixed(1)}h
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <p className="text-xs text-muted">
                Capacity check:{' '}
                <span className="font-num text-text">
                  {totalExistingRoadmapHours + importTotalHours}h
                </span>{' '}
                total roadmap hours vs{' '}
                <span className="font-num text-text">{yearlyCapacityHours}h</span> yearly focused capacity.
                {totalExistingRoadmapHours + importTotalHours > yearlyCapacityHours && (
                  <span className="ml-2 text-ember">
                    Exceeds yearly capacity — trim scope or drop lower-priority tracks.
                  </span>
                )}
              </p>

              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setImportText('');
                    setImportPreview([]);
                  }}
                  className="min-h-[44px] px-4 text-sm text-muted hover:text-text"
                >
                  Clear
                </button>
                <button
                  type="button"
                  onClick={handleConfirmImport}
                  className="min-h-[44px] bg-ember px-5 text-sm font-medium text-ink"
                >
                  Import {importPreview.length} roadmap{importPreview.length === 1 ? '' : 's'}
                  {importGuides.length > 0 && ` and ${importGuides.length} guides`}
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Main Content */}
      {state.roadmaps.length === 0 ? (
        <section className="mx-auto flex max-w-2xl flex-col py-20">
          <h2 className="font-title-display text-2xl text-text">No roadmaps imported yet</h2>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            Your structured learning roadmaps live here — each with a Google Drive link, phases, step estimates, and one-tap transfer into the Task Pool.
          </p>
          <div className="mt-7 flex flex-wrap gap-4">
            <button
              type="button"
              onClick={() => setShowImport(true)}
              className="inline-flex min-h-[44px] items-center border-b border-ember pb-1 text-sm text-text hover:text-ember"
            >
              Import roadmap JSON
            </button>
            <button
              type="button"
              onClick={handleLoadTufTemplate}
              className="inline-flex min-h-[44px] items-center border-b border-[var(--hairline-strong)] pb-1 text-sm text-muted hover:text-text"
            >
              Add TakeUForward / DSA &amp; Contest starter
            </button>
          </div>
        </section>
      ) : (
        <div className="mt-8 grid gap-10 lg:grid-cols-12">
          {/* Library List */}
          <aside className="min-w-0 lg:col-span-5">
            <p className="font-num mb-3 text-xs text-muted">
              {state.roadmaps.length} roadmap{state.roadmaps.length === 1 ? '' : 's'} ·{' '}
              {totalExistingRoadmapHours}h total
            </p>
            <ul className="hairline-t">
              {state.roadmaps.map((rm) => {
                const stats = computeRoadmapStats(rm);
                const goal = rm.goalId ? goalMap.get(rm.goalId) : null;
                const isSelected = activeRoadmap?.id === rm.id;
                return (
                  <li key={rm.id} className="hairline-b">
                    <button
                      type="button"
                      onClick={() => selectRoadmap(rm.id)}
                      className={`w-full px-3 py-5 text-left transition-colors ${
                        isSelected
                          ? 'border-l-2 border-ember bg-surface'
                          : 'border-l-2 border-transparent hover:bg-surface/60'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="font-title-display truncate text-lg text-text">
                            {rm.name}
                          </h3>
                          <p className="mt-1 text-xs text-muted">
                            {goal ? `#${goal.priority} ${goal.title}` : CATEGORY_LABELS[rm.category]}
                          </p>
                        </div>
                        <span className="font-num shrink-0 text-sm text-text">
                          {stats.percent}%
                        </span>
                      </div>

                      {/* Hairline progress bar */}
                      <div className="mt-3 h-px w-full bg-[var(--hairline)]">
                        <div
                          className="h-px bg-ember transition-all"
                          style={{ width: `${stats.percent}%` }}
                        />
                      </div>

                      <div className="mt-3 flex items-center justify-between gap-2 text-xs text-muted">
                        <span className="truncate">
                          {stats.nextStep
                            ? `Next: ${stats.nextStep.step.title}`
                            : stats.totalSteps > 0
                              ? 'All steps complete'
                              : 'No steps added yet'}
                        </span>
                        <span className="font-num shrink-0">
                          {stats.doneSteps}/{stats.totalSteps}
                        </span>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          </aside>

          {/* Detail Panel */}
          {activeRoadmap && (
            <section ref={detailRef} className="min-w-0 scroll-mt-20 lg:col-span-7 lg:pl-6 lg:hairline-l">
              <div className="flex flex-wrap items-start justify-between gap-4 pb-6 hairline-b">
                <div>
                  <p className="text-xs text-muted">
                    {CATEGORY_LABELS[activeRoadmap.category]}
                    {activeRoadmap.goalId && goalMap.get(activeRoadmap.goalId)
                      ? ` · ${goalMap.get(activeRoadmap.goalId)?.title}`
                      : ''}
                  </p>
                  <h2 className="font-title-wide mt-1 text-2xl text-text">
                    {activeRoadmap.name}
                  </h2>
                  {activeRoadmap.notes && (
                    <p className="mt-2 text-sm text-muted">{activeRoadmap.notes}</p>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {libraryUrl(activeRoadmap.sourceFile) && (
                    <a
                      href={libraryUrl(activeRoadmap.sourceFile)!}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[44px] items-center gap-1.5 border border-[var(--hairline-strong)] px-3.5 text-sm text-text hover:border-ember hover:text-ember"
                    >
                      Original
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  )}
                  {activeRoadmap.driveUrl && (
                    <a
                      href={activeRoadmap.driveUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[44px] items-center gap-1.5 border border-[var(--hairline-strong)] px-3.5 text-sm text-text hover:border-ember hover:text-ember"
                    >
                      Drive file
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      actions.deleteRoadmap(activeRoadmap.id);
                      setSelectedId(null);
                      flash(`Deleted "${activeRoadmap.name}".`);
                    }}
                    aria-label="Delete roadmap"
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-muted hover:text-ember"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Drive paste-a-link bar */}
              <div className="flex flex-col gap-2 py-4 hairline-b sm:flex-row sm:items-center">
                <label
                  htmlFor="roadmap-drive-url"
                  className="shrink-0 text-xs text-muted sm:w-32"
                >
                  Google Drive link
                </label>
                <input
                  id="roadmap-drive-url"
                  type="url"
                  value={activeRoadmap.driveUrl}
                  onChange={(e) =>
                    actions.upsertRoadmap({
                      ...activeRoadmap,
                      driveUrl: e.target.value,
                      updatedAt: new Date().toISOString(),
                    })
                  }
                  placeholder="Paste Google Drive link..."
                  className="min-h-[44px] flex-1 border border-[var(--hairline)] bg-ink px-3 text-sm text-text placeholder:text-muted/90"
                />
              </div>

              {/* Phases & Steps */}
              <div className="mt-6 space-y-3">
                {[...activeRoadmap.phases]
                  .sort((a, b) => a.order - b.order)
                  .map((phase) => {
                    const phaseDone = phase.steps.filter((s) => s.done).length;
                    const isOpen =
                      phaseOpen[phase.id] ?? (phase.id === activeNextPhaseId || phase.steps.length === 0);
                    return (
                      <div key={phase.id}>
                        <h3 className="hairline-b">
                          <button
                            type="button"
                            aria-expanded={isOpen}
                            onClick={() => setPhaseOpen((prev) => ({ ...prev, [phase.id]: !isOpen }))}
                            className="flex min-h-[44px] w-full items-center gap-2 text-left text-text"
                          >
                            <ChevronDown
                              className={`h-4 w-4 shrink-0 text-muted transition-transform ${isOpen ? '' : '-rotate-90'}`}
                              aria-hidden="true"
                            />
                            <span className="font-title-display min-w-0 flex-1 text-base">{phase.title}</span>
                            <span className="font-num text-xs text-muted">
                              {phaseDone}/{phase.steps.length}
                            </span>
                          </button>
                        </h3>

                        {isOpen && (
                        <>
                        <ul className="divide-y divide-[var(--hairline)]">
                          {phase.steps.map((step) => (
                            <li
                              key={step.id}
                              className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                            >
                              <div className="flex min-w-0 items-start gap-3">
                                <button
                                  type="button"
                                  onClick={() =>
                                    actions.toggleRoadmapStep(
                                      activeRoadmap.id,
                                      phase.id,
                                      step.id
                                    )
                                  }
                                  aria-label={
                                    step.done
                                      ? `Mark "${step.title}" incomplete`
                                      : `Mark "${step.title}" complete`
                                  }
                                  className="mt-0.5 inline-flex min-h-[44px] min-w-[44px] -ml-2.5 items-center justify-center text-muted hover:text-ember"
                                >
                                  {step.done ? (
                                    <CheckCircle2 className="h-5 w-5 text-ember" />
                                  ) : (
                                    <Circle className="h-5 w-5" />
                                  )}
                                </button>
                                <div className="min-w-0 break-words pt-2">
                                  <p
                                    className={`text-sm leading-snug ${
                                      step.done ? 'text-muted line-through' : 'text-text'
                                    }`}
                                  >
                                    {step.title}
                                  </p>
                                  <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-muted">
                                    <span className="font-num">
                                      {formatMinutesCompact(step.estimateMinutes)}
                                      {step.estimated ? ' (est.)' : ''}
                                    </span>
                                    {step.difficulty && <span>{step.difficulty}</span>}
                                    {step.pattern && <span>{step.pattern}</span>}
                                    {(step.problemUrl || step.links[0]) && (
                                      <a
                                        href={step.problemUrl || step.links[0]}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1 text-text/80 hover:text-ember"
                                      >
                                        Resource
                                        <ArrowUpRight className="h-3 w-3" />
                                      </a>
                                    )}
                                  </div>
                                </div>
                              </div>

                              <div className="flex shrink-0 flex-wrap items-center gap-2 pl-9 sm:pl-0">
                                {step.done && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleTurnStepIntoContent(activeRoadmap, phase, step)
                                    }
                                    className="inline-flex min-h-[44px] items-center gap-1.5 border border-ember/60 px-3 text-xs text-ember hover:bg-ember hover:text-ink"
                                  >
                                    Turn into content
                                  </button>
                                )}

                                {step.sentTaskId && openTaskIds.has(step.sentTaskId) ? (
                                  <span className="inline-flex min-h-[44px] items-center gap-1.5 px-2.5 text-xs text-muted">
                                    <Check className="h-3.5 w-3.5 text-ember" />
                                    In Task Pool
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const created = actions.sendRoadmapStepToTask(
                                        activeRoadmap.id,
                                        phase.id,
                                        step.id
                                      );
                                      if (created) {
                                        flash(`Sent "${step.title}" to Task Pool.`);
                                      }
                                    }}
                                    className="inline-flex min-h-[44px] items-center gap-1.5 border border-[var(--hairline-strong)] px-3 text-xs text-text hover:border-ember hover:text-ember"
                                  >
                                    <Send className="h-3.5 w-3.5" />
                                    Send to Task Pool
                                  </button>
                                )}
                              </div>
                            </li>
                          ))}
                        </ul>

                        {/* Inline Add Step */}
                        {addingStepPhaseId === phase.id ? (
                          <form
                            onSubmit={(e) => handleAddStep(e, phase.id)}
                            className="mt-3 flex flex-col gap-2 bg-surface p-3 sm:flex-row"
                          >
                            <input
                              type="text"
                              required
                              value={newStepTitle}
                              onChange={(e) => setNewStepTitle(e.target.value)}
                              placeholder="Step title"
                              className="min-h-[44px] flex-1 border border-[var(--hairline-strong)] bg-ink px-3 text-sm text-text"
                            />
                            <input
                              type="number"
                              min={5}
                              max={1440}
                              value={newStepMinutes}
                              onChange={(e) => setNewStepMinutes(e.target.value)}
                              aria-label="Estimate minutes"
                              className="font-num min-h-[44px] w-24 border border-[var(--hairline-strong)] bg-ink px-3 text-sm text-text"
                            />
                            <input
                              type="url"
                              value={newStepUrl}
                              onChange={(e) => setNewStepUrl(e.target.value)}
                              placeholder="Link (optional)"
                              className="min-h-[44px] w-full border border-[var(--hairline-strong)] bg-ink px-3 text-sm text-text sm:w-44"
                            />
                            <button
                              type="submit"
                              className="min-h-[44px] bg-ember px-4 text-sm font-medium text-ink"
                            >
                              Add
                            </button>
                            <button
                              type="button"
                              onClick={() => setAddingStepPhaseId(null)}
                              className="min-h-[44px] px-3 text-xs text-muted hover:text-text"
                            >
                              Cancel
                            </button>
                          </form>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setAddingStepPhaseId(phase.id)}
                            className="mt-2 inline-flex min-h-[44px] items-center gap-1.5 text-xs text-muted hover:text-text"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            Add step
                          </button>
                        )}
                        </>
                        )}
                      </div>
                    );
                  })}

                {/* Add Phase */}
                <form
                  onSubmit={handleAddPhase}
                  className="flex flex-col gap-2 pt-4 hairline-t sm:flex-row"
                >
                  <input
                    type="text"
                    value={newPhaseTitle}
                    onChange={(e) => setNewPhaseTitle(e.target.value)}
                    placeholder="Add a new phase (e.g. Phase 4 — System Design)"
                    className="min-h-[44px] flex-1 border border-[var(--hairline-strong)] bg-ink px-3 text-sm text-text placeholder:text-muted/90"
                  />
                  <button
                    type="submit"
                    className="min-h-[44px] border border-[var(--hairline-strong)] bg-surface px-4 text-sm text-text hover:border-ember hover:text-ember"
                  >
                    Add phase
                  </button>
                </form>
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
