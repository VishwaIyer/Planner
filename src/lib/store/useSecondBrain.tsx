'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type {
  Agent,
  AgentMission,
  AgentRecipe,
  AgentReplyPayload,
  Backlink,
  BudgetEntry,
  BudgetGoal,
  BudgetMonth,
  BudgetSubscription,
  CareerApplication,
  ChessMistake,
  ChessRating,
  ChessTrainingLog,
  Client,
  ContentItem,
  CourseTrack,
  DailyPlan,
  EntityType,
  FitnessLog,
  FixedPoint,
  FoodLog,
  Goal,
  Guide,
  Habit,
  InboxItem,
  MealPlanItem,
  MonthCloseSummary,
  Paper,
  ProofMapItem,
  QuarterGoal,
  QuickLink,
  Roadmap,
  SecondBrainState,
  Settings,
  Task,
  TaskStatus,
  TechLink,
  TimeLog,
  WeeklyReview,
  WorkoutTemplate,
} from '@/lib/schemas';
import {
  exportStateToJson,
  exportStateToMarkdown,
  importStateFromJson,
} from '@/lib/domain/exportImport';
import { addTaskToPlan, ensureDayPlan, minutesForDay, movePlanBlock, syncRoadmapStepDone } from '@/lib/domain/dayPlan';
import { habitLogId } from '@/lib/domain/habits';
import { getDublinParts } from '@/lib/domain/time';
import { createInitialSecondBrainState } from './seedDefaults';
import {
  clearRejectedCopy,
  isFirebaseConfigured,
  loadPersistedState,
  savePersistedState,
  type SyncStatus,
} from './storage';

const MAX_UNDO_STACK = 15;

export function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function upsertById<T extends { id: string }>(list: T[], item: T): T[] {
  const idx = list.findIndex((x) => x.id === item.id);
  if (idx === -1) return [item, ...list];
  const next = list.slice();
  next[idx] = item;
  return next;
}

export interface SecondBrainActions {
  // Undo & persistence
  undo: () => void;
  exportJson: () => string;
  exportMarkdown: (options?: { includeBudget?: boolean }) => string;
  restoreJson: (rawJson: string) => { ok: true } | { ok: false; error: string };
  resetToDefaults: () => void;

  // Settings, Goals, Fixed Points
  updateSettings: (patch: Partial<Settings>) => void;
  reorderGoals: (orderedGoalIds: string[]) => void;
  upsertGoal: (goal: Goal) => void;
  upsertFixedPoint: (fp: FixedPoint) => void;
  deleteFixedPoint: (id: string) => void;

  // Tasks, Daily Plans, Time Logs
  addTask: (input: Partial<Task> & { title: string }) => Task;
  updateTask: (id: string, patch: Partial<Task>) => void;
  deleteTask: (id: string) => void;
  setTaskStatus: (id: string, status: TaskStatus) => void;
  logTime: (input: Omit<TimeLog, 'id'>) => TimeLog;
  setDailyPlan: (plan: DailyPlan) => void;
  approveDailyPlan: (dateKey: string) => void;
  togglePlanBlockDone: (dateKey: string, taskId: string) => void;
  /** Adds a task to a day by hand, optionally sending other tasks back to the pool to make room. */
  addTaskToDay: (input: { taskId: string; dateKey: string; capacityMinutes: number; reason: string; moveToPool?: string[] }) => void;
  /** Takes a task off a day and returns it to the pool unless it's already finished. */
  removeTaskFromDay: (taskId: string, dateKey: string) => void;
  movePlanBlock: (dateKey: string, fromTaskId: string, toTaskId: string, capacityMinutes: number) => void;

  // Inbox
  addInboxItem: (input: Partial<InboxItem> & { title?: string; text?: string; url?: string }) => InboxItem;
  triageInboxItem: (id: string, entityType: EntityType, entityId: string) => void;
  deleteInboxItem: (id: string) => void;

  // Learn: Roadmaps, Guides, Papers, Tech Links
  upsertRoadmap: (roadmap: Roadmap) => void;
  deleteRoadmap: (id: string) => void;
  toggleRoadmapStep: (roadmapId: string, phaseId: string, stepId: string) => void;
  sendRoadmapStepToTask: (roadmapId: string, phaseId: string, stepId: string) => Task | null;
  upsertGuide: (guide: Guide) => void;
  deleteGuide: (id: string) => void;
  touchGuideOpened: (id: string) => void;
  upsertPaper: (paper: Paper) => void;
  deletePaper: (id: string) => void;
  markPaperRecallDone: (paperId: string, slot: 'day3' | 'day14' | 'day45') => void;
  upsertTechLink: (link: TechLink) => void;
  deleteTechLink: (id: string) => void;

  // Body: Workout Templates & Fitness Logs
  upsertWorkoutTemplate: (template: WorkoutTemplate) => void;
  deleteWorkoutTemplate: (id: string) => void;
  importWorkoutTemplates: (templates: WorkoutTemplate[]) => void;
  addFitnessLog: (log: Omit<FitnessLog, 'id' | 'createdAt'>) => FitnessLog;
  deleteFitnessLog: (id: string) => void;

  // Body: Habits & Food
  upsertHabit: (habit: Habit) => void;
  deleteHabit: (id: string) => void;
  toggleHabit: (habitId: string, dateKey: string) => void;
  upsertMealPlanItem: (item: MealPlanItem) => void;
  deleteMealPlanItem: (id: string) => void;
  importMealPlan: (items: MealPlanItem[]) => void;
  addFoodLog: (log: Omit<FoodLog, 'id' | 'createdAt'>) => FoodLog;
  deleteFoodLog: (id: string) => void;
  setWaterGlasses: (dateKey: string, glasses: number) => void;

  // Dashboard links
  upsertQuickLink: (link: QuickLink) => void;
  deleteQuickLink: (id: string) => void;
  upsertCourseTrack: (track: CourseTrack) => void;
  deleteCourseTrack: (id: string) => void;

  // Create: Content Studio, Clients, Career, Proof Map
  upsertContentItem: (item: ContentItem) => void;
  deleteContentItem: (id: string) => void;
  makeContentCuts: (parentContentId: string, count?: number) => Task[];
  upsertClient: (client: Client) => void;
  deleteClient: (id: string) => void;
  markClientInvoicePaid: (clientId: string, projectId: string, invoiceId: string, paidDateKey?: string) => void;
  upsertCareerApplication: (app: CareerApplication) => void;
  deleteCareerApplication: (id: string) => void;
  upsertProofMapItem: (item: ProofMapItem) => void;
  deleteProofMapItem: (id: string) => void;

  // Money: Budget
  upsertBudgetMonth: (month: BudgetMonth) => void;
  addBudgetEntry: (entry: Omit<BudgetEntry, 'id' | 'createdAt'>) => BudgetEntry;
  deleteBudgetEntry: (id: string) => void;
  importBudgetEntries: (entries: Array<Omit<BudgetEntry, 'id' | 'createdAt'>>) => { added: number; skipped: number };
  upsertBudgetSubscription: (sub: BudgetSubscription) => void;
  deleteBudgetSubscription: (id: string) => void;
  upsertBudgetGoal: (goal: BudgetGoal) => void;
  deleteBudgetGoal: (id: string) => void;
  closeBudgetMonth: (monthKey: string, summary: MonthCloseSummary) => void;

  // Play: Chess
  addChessRating: (rating: Omit<ChessRating, 'id'>) => ChessRating;
  deleteChessRating: (id: string) => void;
  addChessTraining: (log: Omit<ChessTrainingLog, 'id'>) => ChessTrainingLog;
  deleteChessTraining: (id: string) => void;
  upsertChessMistake: (mistake: ChessMistake) => void;
  deleteChessMistake: (id: string) => void;

  // Command: Agents
  upsertAgent: (agent: Agent) => void;
  deleteAgent: (id: string) => void;
  upsertAgentRecipe: (recipe: AgentRecipe) => void;
  deleteAgentRecipe: (id: string) => void;
  upsertAgentMission: (mission: AgentMission) => void;
  deleteAgentMission: (id: string) => void;
  applyAgentReply: (missionId: string, payload: AgentReplyPayload) => { tasksCreated: number; contentCreated: number };

  // Film: Weekly Reviews, Quarter Goals, Backlinks
  upsertWeeklyReview: (review: WeeklyReview) => void;
  upsertQuarterGoal: (qg: QuarterGoal) => void;
  deleteQuarterGoal: (id: string) => void;
  addBacklink: (input: Omit<Backlink, 'id' | 'createdAt'>) => Backlink;
  deleteBacklink: (id: string) => void;
}

export interface SecondBrainContextValue {
  state: SecondBrainState;
  hydrated: boolean;
  canUndo: boolean;
  syncStatus: SyncStatus;
  /** Saved data the app could not read, kept untouched until the owner dismisses it. */
  unreadableCopy: string | null;
  dismissUnreadableCopy: () => void;
  /** True when changes are held in memory only, to avoid overwriting data that couldn't be copied. */
  savingPaused: boolean;
  actions: SecondBrainActions;
}

const SecondBrainContext = createContext<SecondBrainContextValue | null>(null);

export function SecondBrainProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<SecondBrainState>(() => createInitialSecondBrainState());
  const [hydrated, setHydrated] = useState(false);
  const [unreadableCopy, setUnreadableCopy] = useState<string | null>(null);
  const [safeToSave, setSafeToSave] = useState(false);
  const undoStackRef = useRef<SecondBrainState[]>([]);
  const [undoDepth, setUndoDepth] = useState(0);

  const [syncStatus] = useState<SyncStatus>(() => ({
    mode: isFirebaseConfigured() ? 'firebase' : 'local',
    connected: false,
    userEmail: null,
    lastSyncedAt: null,
    error: null,
  }));

  useEffect(() => {
    let active = true;
    loadPersistedState().then((loaded) => {
      if (!active) return;
      if (loaded.state) setState(loaded.state);
      setUnreadableCopy(loaded.rejectedRaw);
      setSafeToSave(loaded.safeToSave);
      setHydrated(true);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!hydrated || !safeToSave) return;
    void savePersistedState(state);
  }, [state, hydrated, safeToSave]);

  const dismissUnreadableCopy = useCallback(() => {
    clearRejectedCopy();
    setUnreadableCopy(null);
    setSafeToSave(true);
  }, []);

  const mutate = useCallback((updater: (prev: SecondBrainState) => SecondBrainState) => {
    setState((prev) => {
      const next = updater(prev);
      if (next === prev) return prev;
      undoStackRef.current = [...undoStackRef.current.slice(-(MAX_UNDO_STACK - 1)), prev];
      setUndoDepth(undoStackRef.current.length);
      return {
        ...next,
        updatedAt: new Date().toISOString(),
      };
    });
  }, []);

  const actions = useMemo<SecondBrainActions>(() => {
    return {
      undo: () => {
        const stack = undoStackRef.current;
        if (stack.length === 0) return;
        const previous = stack[stack.length - 1];
        if (!previous) return;
        undoStackRef.current = stack.slice(0, -1);
        setUndoDepth(undoStackRef.current.length);
        setState(previous);
      },

      exportJson: () => exportStateToJson(state),

      exportMarkdown: (options) => exportStateToMarkdown(state, options),

      restoreJson: (rawJson) => {
        const parsed = importStateFromJson(rawJson);
        if (!parsed.ok) return parsed;
        mutate(() => parsed.state);
        return { ok: true };
      },

      resetToDefaults: () => {
        mutate(() => createInitialSecondBrainState());
      },

      updateSettings: (patch) => {
        mutate((prev) => ({
          ...prev,
          settings: { ...prev.settings, ...patch },
        }));
      },

      reorderGoals: (orderedGoalIds) => {
        mutate((prev) => {
          const map = new Map(prev.goals.map((g) => [g.id, g]));
          const reordered: Goal[] = [];
          orderedGoalIds.forEach((id, idx) => {
            const g = map.get(id);
            if (g) {
              reordered.push({ ...g, priority: idx + 1 });
              map.delete(id);
            }
          });
          for (const leftover of map.values()) {
            reordered.push({ ...leftover, priority: reordered.length + 1 });
          }
          return { ...prev, goals: reordered };
        });
      },

      upsertGoal: (goal) => {
        mutate((prev) => ({ ...prev, goals: upsertById(prev.goals, goal) }));
      },

      upsertFixedPoint: (fp) => {
        mutate((prev) => ({ ...prev, fixedPoints: upsertById(prev.fixedPoints, fp) }));
      },

      deleteFixedPoint: (id) => {
        mutate((prev) => ({
          ...prev,
          fixedPoints: prev.fixedPoints.filter((fp) => fp.id !== id),
        }));
      },

      addTask: (input) => {
        const now = new Date().toISOString();
        const task: Task = {
          id: input.id ?? makeId('task'),
          title: input.title.trim(),
          goalId: input.goalId ?? null,
          roadmapId: input.roadmapId ?? null,
          roadmapStepId: input.roadmapStepId ?? null,
          roadmapOrder: input.roadmapOrder ?? null,
          estimateMinutes: input.estimateMinutes ?? 45,
          actualMinutes: input.actualMinutes ?? 0,
          energy: input.energy ?? 'deep',
          dueDateKey: input.dueDateKey ?? null,
          status: input.status ?? 'pool',
          subtasks: input.subtasks ?? [],
          notes: input.notes ?? '',
          links: input.links ?? [],
          rolloverCount: input.rolloverCount ?? 0,
          rolloverBlocked: input.rolloverBlocked ?? false,
          doFirstDateKey: input.doFirstDateKey ?? null,
          droppedReason: input.droppedReason ?? null,
          assignedAgentId: input.assignedAgentId ?? null,
          isTopThree: input.isTopThree ?? false,
          tags: input.tags ?? [],
          createdAt: input.createdAt ?? now,
          completedAt: input.completedAt ?? null,
          updatedAt: now,
        };
        mutate((prev) => ({ ...prev, tasks: [task, ...prev.tasks] }));
        return task;
      },

      updateTask: (id, patch) => {
        const now = new Date().toISOString();
        mutate((prev) => ({
          ...prev,
          roadmaps: patch.status
            ? syncRoadmapStepDone(prev.roadmaps, prev.tasks.find((t) => t.id === id), patch.status === 'done', now)
            : prev.roadmaps,
          tasks: prev.tasks.map((t) =>
            t.id === id
              ? {
                  ...t,
                  ...patch,
                  updatedAt: now,
                  completedAt:
                    patch.status === 'done'
                      ? (patch.completedAt ?? t.completedAt ?? now)
                      : patch.status
                        ? null
                        : t.completedAt,
                }
              : t
          ),
        }));
      },

      deleteTask: (id) => {
        mutate((prev) => ({ ...prev, tasks: prev.tasks.filter((t) => t.id !== id) }));
      },

      setTaskStatus: (id, status) => {
        const now = new Date().toISOString();
        mutate((prev) => ({
          ...prev,
          roadmaps: syncRoadmapStepDone(prev.roadmaps, prev.tasks.find((t) => t.id === id), status === 'done', now),
          tasks: prev.tasks.map((t) =>
            t.id === id
              ? {
                  ...t,
                  status,
                  updatedAt: now,
                  completedAt: status === 'done' ? now : null,
                }
              : t
          ),
        }));
      },

      logTime: (input) => {
        const log: TimeLog = { ...input, id: makeId('tlog') };
        mutate((prev) => ({
          ...prev,
          timeLogs: [log, ...prev.timeLogs],
          tasks: input.taskId
            ? prev.tasks.map((t) =>
                t.id === input.taskId
                  ? { ...t, actualMinutes: t.actualMinutes + input.durationMinutes, updatedAt: new Date().toISOString() }
                  : t
              )
            : prev.tasks,
        }));
        return log;
      },

      setDailyPlan: (plan) => {
        mutate((prev) => ({
          ...prev,
          dailyPlans: { ...prev.dailyPlans, [plan.dateKey]: plan },
        }));
      },

      approveDailyPlan: (dateKey) => {
        mutate((prev) => {
          const existing = prev.dailyPlans[dateKey];
          if (!existing) return prev;
          const plannedIds = new Set(existing.blocks.map((b) => b.taskId));
          const topIds = new Set(existing.blocks.filter((b) => b.isTopThree).map((b) => b.taskId));
          return {
            ...prev,
            dailyPlans: {
              ...prev.dailyPlans,
              [dateKey]: { ...existing, approved: true },
            },
            tasks: prev.tasks.map((t) =>
              plannedIds.has(t.id)
                ? {
                    ...t,
                    status: t.status === 'done' ? 'done' : 'today',
                    isTopThree: topIds.has(t.id),
                    updatedAt: new Date().toISOString(),
                  }
                : t
            ),
          };
        });
      },

      togglePlanBlockDone: (dateKey, taskId) => {
        const now = new Date().toISOString();
        mutate((prev) => {
          const existing = prev.dailyPlans[dateKey];
          if (!existing) return prev;
          const alreadyDone = existing.completedBlockIds.includes(taskId);
          const nextCompleted = alreadyDone
            ? existing.completedBlockIds.filter((x) => x !== taskId)
            : [...existing.completedBlockIds, taskId];
          return {
            ...prev,
            dailyPlans: {
              ...prev.dailyPlans,
              [dateKey]: { ...existing, completedBlockIds: nextCompleted },
            },
            roadmaps: syncRoadmapStepDone(prev.roadmaps, prev.tasks.find((t) => t.id === taskId), !alreadyDone, now),
            tasks: prev.tasks.map((t) =>
              t.id === taskId
                ? {
                    ...t,
                    status: alreadyDone ? 'today' : 'done',
                    completedAt: alreadyDone ? null : now,
                    updatedAt: now,
                  }
                : t
            ),
          };
        });
      },

      addTaskToDay: ({ taskId, dateKey, capacityMinutes, reason, moveToPool = [] }) => {
        const now = new Date().toISOString();
        mutate((prev) => {
          const task = prev.tasks.find((t) => t.id === taskId);
          if (!task) return prev;
          const base = ensureDayPlan(prev.dailyPlans[dateKey], prev.tasks, dateKey, capacityMinutes, now);
          const out = new Set(moveToPool);
          const plan = addTaskToPlan(
            { ...base, blocks: base.blocks.filter((b) => !out.has(b.taskId)) },
            task,
            reason
          );
          return {
            ...prev,
            dailyPlans: { ...prev.dailyPlans, [dateKey]: plan },
            tasks: prev.tasks.map((t) => {
              if (t.id === taskId) return { ...t, status: 'today' as const, updatedAt: now };
              if (out.has(t.id)) return { ...t, status: 'pool' as const, updatedAt: now };
              return t;
            }),
          };
        });
      },

      removeTaskFromDay: (taskId, dateKey) => {
        const now = new Date().toISOString();
        mutate((prev) => {
          const plan = prev.dailyPlans[dateKey];
          return {
            ...prev,
            dailyPlans: plan
              ? {
                  ...prev.dailyPlans,
                  [dateKey]: { ...plan, blocks: plan.blocks.filter((b) => b.taskId !== taskId) },
                }
              : prev.dailyPlans,
            tasks: prev.tasks.map((t) =>
              t.id === taskId && (t.status === 'today' || t.status === 'doing')
                ? { ...t, status: 'pool' as const, updatedAt: now }
                : t
            ),
          };
        });
      },

      movePlanBlock: (dateKey, fromTaskId, toTaskId, capacityMinutes) => {
        mutate((prev) => {
          const base = ensureDayPlan(
            prev.dailyPlans[dateKey],
            prev.tasks,
            dateKey,
            capacityMinutes,
            new Date().toISOString()
          );
          const next = movePlanBlock(base, fromTaskId, toTaskId);
          if (next === base) return prev;
          return { ...prev, dailyPlans: { ...prev.dailyPlans, [dateKey]: next } };
        });
      },

      addInboxItem: (input) => {
        const item: InboxItem = {
          id: input.id ?? makeId('inbox'),
          title: input.title ?? '',
          text: input.text ?? '',
          url: input.url ?? '',
          source: input.source ?? 'capture',
          createdAt: input.createdAt ?? new Date().toISOString(),
          triagedTo: input.triagedTo ?? null,
        };
        mutate((prev) => ({ ...prev, inbox: [item, ...prev.inbox] }));
        return item;
      },

      triageInboxItem: (id, entityType, entityId) => {
        mutate((prev) => ({
          ...prev,
          inbox: prev.inbox.map((item) =>
            item.id === id ? { ...item, triagedTo: { entityType, entityId } } : item
          ),
        }));
      },

      deleteInboxItem: (id) => {
        mutate((prev) => ({ ...prev, inbox: prev.inbox.filter((x) => x.id !== id) }));
      },

      upsertRoadmap: (roadmap) => {
        mutate((prev) => ({ ...prev, roadmaps: upsertById(prev.roadmaps, roadmap) }));
      },

      deleteRoadmap: (id) => {
        mutate((prev) => ({ ...prev, roadmaps: prev.roadmaps.filter((x) => x.id !== id) }));
      },

      toggleRoadmapStep: (roadmapId, phaseId, stepId) => {
        const now = new Date().toISOString();
        mutate((prev) => ({
          ...prev,
          roadmaps: prev.roadmaps.map((rm) => {
            if (rm.id !== roadmapId) return rm;
            return {
              ...rm,
              updatedAt: now,
              phases: rm.phases.map((p) => {
                if (p.id !== phaseId) return p;
                return {
                  ...p,
                  steps: p.steps.map((s) =>
                    s.id === stepId
                      ? { ...s, done: !s.done, completedAt: !s.done ? now : null }
                      : s
                  ),
                };
              }),
            };
          }),
        }));
      },

      sendRoadmapStepToTask: (roadmapId, phaseId, stepId) => {
        const rm = state.roadmaps.find((r) => r.id === roadmapId);
        const phase = rm?.phases.find((p) => p.id === phaseId);
        const step = phase?.steps.find((s) => s.id === stepId);
        if (!rm || !phase || !step) return null;

        const now = new Date().toISOString();
        const task: Task = {
          id: makeId('task'),
          title: step.title,
          goalId: rm.goalId,
          roadmapId: rm.id,
          roadmapStepId: step.id,
          roadmapOrder: phase.order * 100 + phase.steps.findIndex((s) => s.id === stepId),
          estimateMinutes: minutesForDay(step),
          actualMinutes: 0,
          energy: 'deep',
          dueDateKey: null,
          status: 'pool',
          subtasks: [],
          notes: `From ${rm.name} — ${phase.title}`,
          links: step.problemUrl ? [step.problemUrl, ...step.links] : step.links,
          rolloverCount: 0,
          rolloverBlocked: false,
          doFirstDateKey: null,
          droppedReason: null,
          assignedAgentId: null,
          isTopThree: false,
          tags: [rm.category],
          createdAt: now,
          completedAt: null,
          updatedAt: now,
        };

        mutate((prev) => ({
          ...prev,
          tasks: [task, ...prev.tasks],
          roadmaps: prev.roadmaps.map((r) =>
            r.id === roadmapId
              ? {
                  ...r,
                  phases: r.phases.map((p) =>
                    p.id === phaseId
                      ? {
                          ...p,
                          steps: p.steps.map((s) =>
                            s.id === stepId ? { ...s, sentTaskId: task.id } : s
                          ),
                        }
                      : p
                  ),
                }
              : r
          ),
          backlinks: [
            {
              id: makeId('bl'),
              fromType: 'roadmap_step',
              fromId: step.id,
              fromTitle: step.title,
              toType: 'task',
              toId: task.id,
              toTitle: task.title,
              relation: 'spawned_task',
              createdAt: now,
            },
            ...prev.backlinks,
          ],
        }));

        return task;
      },

      upsertGuide: (guide) => {
        mutate((prev) => ({ ...prev, guides: upsertById(prev.guides, guide) }));
      },

      deleteGuide: (id) => {
        mutate((prev) => ({ ...prev, guides: prev.guides.filter((x) => x.id !== id) }));
      },

      touchGuideOpened: (id) => {
        const now = new Date().toISOString();
        mutate((prev) => ({
          ...prev,
          guides: prev.guides.map((g) => (g.id === id ? { ...g, lastOpenedAt: now } : g)),
        }));
      },

      upsertPaper: (paper) => {
        mutate((prev) => ({ ...prev, papers: upsertById(prev.papers, paper) }));
      },

      deletePaper: (id) => {
        mutate((prev) => ({ ...prev, papers: prev.papers.filter((x) => x.id !== id) }));
      },

      markPaperRecallDone: (paperId, slot) => {
        mutate((prev) => ({
          ...prev,
          papers: prev.papers.map((p) =>
            p.id === paperId
              ? { ...p, recallCompleted: { ...p.recallCompleted, [slot]: true }, updatedAt: new Date().toISOString() }
              : p
          ),
        }));
      },

      upsertTechLink: (link) => {
        mutate((prev) => ({ ...prev, techLinks: upsertById(prev.techLinks, link) }));
      },

      deleteTechLink: (id) => {
        mutate((prev) => ({ ...prev, techLinks: prev.techLinks.filter((x) => x.id !== id) }));
      },

      upsertWorkoutTemplate: (template) => {
        mutate((prev) => ({
          ...prev,
          workoutTemplates: upsertById(prev.workoutTemplates, template),
        }));
      },

      deleteWorkoutTemplate: (id) => {
        mutate((prev) => ({
          ...prev,
          workoutTemplates: prev.workoutTemplates.filter((x) => x.id !== id),
        }));
      },

      importWorkoutTemplates: (templates) => {
        mutate((prev) => {
          let next = prev.workoutTemplates;
          for (const t of templates) {
            next = upsertById(next, t);
          }
          return { ...prev, workoutTemplates: next };
        });
      },

      addFitnessLog: (input) => {
        const log: FitnessLog = {
          ...input,
          id: makeId('fit'),
          createdAt: new Date().toISOString(),
        };
        mutate((prev) => ({ ...prev, fitnessLogs: [log, ...prev.fitnessLogs] }));
        return log;
      },

      deleteFitnessLog: (id) => {
        mutate((prev) => ({ ...prev, fitnessLogs: prev.fitnessLogs.filter((x) => x.id !== id) }));
      },

      upsertHabit: (habit) => {
        mutate((prev) => ({
          ...prev,
          habits: prev.habits.some((h) => h.id === habit.id)
            ? upsertById(prev.habits, habit)
            : [...prev.habits, habit],
        }));
      },

      deleteHabit: (id) => {
        mutate((prev) => ({
          ...prev,
          habits: prev.habits.filter((h) => h.id !== id),
          habitLogs: prev.habitLogs.filter((l) => l.habitId !== id),
        }));
      },

      toggleHabit: (habitId, dateKey) => {
        const id = habitLogId(habitId, dateKey);
        mutate((prev) => ({
          ...prev,
          habitLogs: prev.habitLogs.some((l) => l.id === id)
            ? prev.habitLogs.filter((l) => l.id !== id)
            : [...prev.habitLogs, { id, habitId, dateKey }],
        }));
      },

      upsertMealPlanItem: (item) => {
        mutate((prev) => ({ ...prev, mealPlan: upsertById(prev.mealPlan, item) }));
      },

      deleteMealPlanItem: (id) => {
        mutate((prev) => ({ ...prev, mealPlan: prev.mealPlan.filter((x) => x.id !== id) }));
      },

      importMealPlan: (items) => {
        mutate((prev) => ({ ...prev, mealPlan: items.reduce(upsertById, prev.mealPlan) }));
      },

      addFoodLog: (input) => {
        const log: FoodLog = { ...input, id: makeId('food'), createdAt: new Date().toISOString() };
        mutate((prev) => ({ ...prev, foodLogs: [log, ...prev.foodLogs] }));
        return log;
      },

      deleteFoodLog: (id) => {
        mutate((prev) => ({ ...prev, foodLogs: prev.foodLogs.filter((x) => x.id !== id) }));
      },

      setWaterGlasses: (dateKey, glasses) => {
        const clamped = Math.max(0, Math.min(40, Math.round(glasses)));
        mutate((prev) => ({ ...prev, waterGlasses: { ...prev.waterGlasses, [dateKey]: clamped } }));
      },

      upsertQuickLink: (link) => {
        mutate((prev) => ({
          ...prev,
          quickLinks: prev.quickLinks.some((l) => l.id === link.id)
            ? upsertById(prev.quickLinks, link)
            : [...prev.quickLinks, link],
        }));
      },

      deleteQuickLink: (id) => {
        mutate((prev) => ({ ...prev, quickLinks: prev.quickLinks.filter((x) => x.id !== id) }));
      },

      upsertCourseTrack: (track) => {
        mutate((prev) => ({
          ...prev,
          courseTracks: prev.courseTracks.some((c) => c.id === track.id)
            ? upsertById(prev.courseTracks, track)
            : [...prev.courseTracks, track],
        }));
      },

      deleteCourseTrack: (id) => {
        mutate((prev) => ({ ...prev, courseTracks: prev.courseTracks.filter((x) => x.id !== id) }));
      },

      upsertContentItem: (item) => {
        mutate((prev) => ({ ...prev, contentItems: upsertById(prev.contentItems, item) }));
      },

      deleteContentItem: (id) => {
        mutate((prev) => ({ ...prev, contentItems: prev.contentItems.filter((x) => x.id !== id) }));
      },

      makeContentCuts: (parentContentId, count = 3) => {
        const parent = state.contentItems.find((c) => c.id === parentContentId);
        if (!parent) return [];
        const now = new Date().toISOString();
        const created: Task[] = [];
        for (let i = 1; i <= count; i++) {
          created.push({
            id: makeId('task'),
            title: `Cut #${i}: ${parent.title}`,
            goalId: 'goal-video',
            roadmapId: null,
            roadmapStepId: null,
            roadmapOrder: null,
            estimateMinutes: 30,
            actualMinutes: 0,
            energy: 'light',
            dueDateKey: parent.publishDateKey,
            status: 'pool',
            subtasks: [],
            notes: `Short-form cut derived from "${parent.title}".`,
            links: parent.driveUrl ? [parent.driveUrl] : [],
            rolloverCount: 0,
            rolloverBlocked: false,
            doFirstDateKey: null,
            droppedReason: null,
            assignedAgentId: null,
            isTopThree: false,
            tags: ['video', 'cuts'],
            createdAt: now,
            completedAt: null,
            updatedAt: now,
          });
        }
        mutate((prev) => ({
          ...prev,
          tasks: [...created, ...prev.tasks],
          backlinks: [
            ...created.map((t) => ({
              id: makeId('bl'),
              fromType: 'content' as const,
              fromId: parent.id,
              fromTitle: parent.title,
              toType: 'task' as const,
              toId: t.id,
              toTitle: t.title,
              relation: 'short_cut',
              createdAt: now,
            })),
            ...prev.backlinks,
          ],
        }));
        return created;
      },

      upsertClient: (client) => {
        mutate((prev) => ({ ...prev, clients: upsertById(prev.clients, client) }));
      },

      deleteClient: (id) => {
        mutate((prev) => ({ ...prev, clients: prev.clients.filter((x) => x.id !== id) }));
      },

      markClientInvoicePaid: (clientId, projectId, invoiceId, paidDateKey) => {
        const todayKey = paidDateKey ?? getDublinParts().dateKey;
        const monthKey = todayKey.slice(0, 7);
        const now = new Date().toISOString();

        mutate((prev) => {
          const client = prev.clients.find((c) => c.id === clientId);
          const project = client?.projects.find((p) => p.id === projectId);
          const invoice = project?.invoices.find((i) => i.id === invoiceId);
          if (!client || !project || !invoice) return prev;

          // Idempotent sync: check if an entry already exists for this invoice
          const existingEntry = prev.budgetEntries.find(
            (e) => e.sourceClientInvoiceId === invoice.id
          );
          const entryId = existingEntry?.id ?? makeId('bentry');
          const amountMinorEur =
            invoice.currency === 'EUR'
              ? invoice.amountMinor
              : Math.round(invoice.amountMinor / invoice.fxRateToEur);

          const nextBudgetEntries = existingEntry
            ? prev.budgetEntries
            : [
                {
                  id: entryId,
                  monthKey,
                  dateKey: todayKey,
                  kind: 'income' as const,
                  category: 'Client income',
                  description: `${client.name} — ${project.title} (${invoice.label})`,
                  amountMinorEur,
                  originalAmountMinor: invoice.amountMinor,
                  originalCurrency: invoice.currency,
                  fxRateToEur: invoice.fxRateToEur,
                  dedupeHash: `client-invoice:${invoice.id}`,
                  sourceClientInvoiceId: invoice.id,
                  createdAt: now,
                },
                ...prev.budgetEntries,
              ];

          return {
            ...prev,
            budgetEntries: nextBudgetEntries,
            clients: prev.clients.map((c) =>
              c.id !== clientId
                ? c
                : {
                    ...c,
                    updatedAt: now,
                    projects: c.projects.map((p) =>
                      p.id !== projectId
                        ? p
                        : {
                            ...p,
                            invoices: p.invoices.map((inv) =>
                              inv.id !== invoiceId
                                ? inv
                                : {
                                    ...inv,
                                    paid: true,
                                    paidDateKey: inv.paidDateKey ?? todayKey,
                                    syncedBudgetEntryId: entryId,
                                  }
                            ),
                          }
                    ),
                  }
            ),
          };
        });
      },

      upsertCareerApplication: (app) => {
        mutate((prev) => ({
          ...prev,
          careerApplications: upsertById(prev.careerApplications, app),
        }));
      },

      deleteCareerApplication: (id) => {
        mutate((prev) => ({
          ...prev,
          careerApplications: prev.careerApplications.filter((x) => x.id !== id),
        }));
      },

      upsertProofMapItem: (item) => {
        mutate((prev) => ({ ...prev, proofMap: upsertById(prev.proofMap, item) }));
      },

      deleteProofMapItem: (id) => {
        mutate((prev) => ({ ...prev, proofMap: prev.proofMap.filter((x) => x.id !== id) }));
      },

      upsertBudgetMonth: (month) => {
        mutate((prev) => ({
          ...prev,
          budgetMonths: { ...prev.budgetMonths, [month.monthKey]: month },
        }));
      },

      addBudgetEntry: (input) => {
        const entry: BudgetEntry = {
          ...input,
          id: makeId('bentry'),
          createdAt: new Date().toISOString(),
        };
        mutate((prev) => ({ ...prev, budgetEntries: [entry, ...prev.budgetEntries] }));
        return entry;
      },

      deleteBudgetEntry: (id) => {
        mutate((prev) => ({
          ...prev,
          budgetEntries: prev.budgetEntries.filter((x) => x.id !== id),
        }));
      },

      importBudgetEntries: (entries) => {
        const existingHashes = new Set(
          state.budgetEntries.map((e) => e.dedupeHash).filter((h): h is string => Boolean(h))
        );
        const toAdd: BudgetEntry[] = [];
        let skipped = 0;
        const now = new Date().toISOString();

        for (const item of entries) {
          if (item.dedupeHash && existingHashes.has(item.dedupeHash)) {
            skipped += 1;
            continue;
          }
          if (item.dedupeHash) existingHashes.add(item.dedupeHash);
          toAdd.push({
            ...item,
            id: makeId('bentry'),
            createdAt: now,
          });
        }

        if (toAdd.length > 0) {
          mutate((prev) => ({
            ...prev,
            budgetEntries: [...toAdd, ...prev.budgetEntries],
          }));
        }

        return { added: toAdd.length, skipped };
      },

      upsertBudgetSubscription: (sub) => {
        mutate((prev) => ({
          ...prev,
          budgetSubscriptions: upsertById(prev.budgetSubscriptions, sub),
        }));
      },

      deleteBudgetSubscription: (id) => {
        mutate((prev) => ({
          ...prev,
          budgetSubscriptions: prev.budgetSubscriptions.filter((x) => x.id !== id),
        }));
      },

      upsertBudgetGoal: (goal) => {
        mutate((prev) => ({ ...prev, budgetGoals: upsertById(prev.budgetGoals, goal) }));
      },

      deleteBudgetGoal: (id) => {
        mutate((prev) => ({ ...prev, budgetGoals: prev.budgetGoals.filter((x) => x.id !== id) }));
      },

      closeBudgetMonth: (monthKey, summary) => {
        mutate((prev) => {
          const existing = prev.budgetMonths[monthKey] ?? {
            monthKey,
            incomePlannedMinorEur: 0,
            categories: [],
            closed: false,
            closeSummary: null,
          };
          return {
            ...prev,
            budgetMonths: {
              ...prev.budgetMonths,
              [monthKey]: { ...existing, closed: true, closeSummary: summary },
            },
          };
        });
      },

      addChessRating: (input) => {
        const rating: ChessRating = { ...input, id: makeId('crating') };
        mutate((prev) => ({ ...prev, chessRatings: [rating, ...prev.chessRatings] }));
        return rating;
      },

      deleteChessRating: (id) => {
        mutate((prev) => ({ ...prev, chessRatings: prev.chessRatings.filter((x) => x.id !== id) }));
      },

      addChessTraining: (input) => {
        const log: ChessTrainingLog = { ...input, id: makeId('ctrain') };
        mutate((prev) => ({ ...prev, chessTraining: [log, ...prev.chessTraining] }));
        return log;
      },

      deleteChessTraining: (id) => {
        mutate((prev) => ({ ...prev, chessTraining: prev.chessTraining.filter((x) => x.id !== id) }));
      },

      upsertChessMistake: (mistake) => {
        mutate((prev) => ({ ...prev, chessMistakes: upsertById(prev.chessMistakes, mistake) }));
      },

      deleteChessMistake: (id) => {
        mutate((prev) => ({ ...prev, chessMistakes: prev.chessMistakes.filter((x) => x.id !== id) }));
      },

      upsertAgent: (agent) => {
        mutate((prev) => ({ ...prev, agents: upsertById(prev.agents, agent) }));
      },

      deleteAgent: (id) => {
        mutate((prev) => ({ ...prev, agents: prev.agents.filter((x) => x.id !== id) }));
      },

      upsertAgentRecipe: (recipe) => {
        mutate((prev) => ({ ...prev, agentRecipes: upsertById(prev.agentRecipes, recipe) }));
      },

      deleteAgentRecipe: (id) => {
        mutate((prev) => ({ ...prev, agentRecipes: prev.agentRecipes.filter((x) => x.id !== id) }));
      },

      upsertAgentMission: (mission) => {
        mutate((prev) => ({ ...prev, agentMissions: upsertById(prev.agentMissions, mission) }));
      },

      deleteAgentMission: (id) => {
        mutate((prev) => ({ ...prev, agentMissions: prev.agentMissions.filter((x) => x.id !== id) }));
      },

      applyAgentReply: (missionId, payload) => {
        const now = new Date().toISOString();
        const newTasks: Task[] = payload.tasks.map((t) => ({
          id: makeId('task'),
          title: t.title,
          goalId: t.goalId ?? null,
          roadmapId: null,
          roadmapStepId: null,
          roadmapOrder: null,
          estimateMinutes: t.estimateMinutes,
          actualMinutes: 0,
          energy: t.energy,
          dueDateKey: null,
          status: 'pool',
          subtasks: [],
          notes: t.notes ?? '',
          links: [],
          rolloverCount: 0,
          rolloverBlocked: false,
          doFirstDateKey: null,
          droppedReason: null,
          assignedAgentId: null,
          isTopThree: false,
          tags: ['agent'],
          createdAt: now,
          completedAt: null,
          updatedAt: now,
        }));

        const newContent: ContentItem[] = payload.contentIdeas.map((c) => ({
          id: makeId('content'),
          title: c.title,
          pillar: c.pillar,
          stage: 'idea',
          hook: c.hook,
          format: c.format,
          platforms: [],
          script: '',
          shotList: '',
          driveUrl: '',
          publishDateKey: null,
          result: '',
          parentContentId: null,
          createdAt: now,
          updatedAt: now,
        }));

        mutate((prev) => ({
          ...prev,
          tasks: [...newTasks, ...prev.tasks],
          contentItems: [...newContent, ...prev.contentItems],
          agentMissions: prev.agentMissions.map((m) =>
            m.id === missionId
              ? { ...m, stage: 'reviewed', parsedReply: payload, updatedAt: now }
              : m
          ),
        }));

        return { tasksCreated: newTasks.length, contentCreated: newContent.length };
      },

      upsertWeeklyReview: (review) => {
        mutate((prev) => ({ ...prev, weeklyReviews: upsertById(prev.weeklyReviews, review) }));
      },

      upsertQuarterGoal: (qg) => {
        mutate((prev) => ({ ...prev, quarterGoals: upsertById(prev.quarterGoals, qg) }));
      },

      deleteQuarterGoal: (id) => {
        mutate((prev) => ({ ...prev, quarterGoals: prev.quarterGoals.filter((x) => x.id !== id) }));
      },

      addBacklink: (input) => {
        const bl: Backlink = {
          ...input,
          id: makeId('bl'),
          createdAt: new Date().toISOString(),
        };
        mutate((prev) => ({ ...prev, backlinks: [bl, ...prev.backlinks] }));
        return bl;
      },

      deleteBacklink: (id) => {
        mutate((prev) => ({ ...prev, backlinks: prev.backlinks.filter((x) => x.id !== id) }));
      },
    };
  }, [mutate, state]);

  const value = useMemo<SecondBrainContextValue>(
    () => ({
      state,
      hydrated,
      canUndo: undoDepth > 0,
      syncStatus,
      unreadableCopy,
      dismissUnreadableCopy,
      savingPaused: hydrated && !safeToSave,
      actions,
    }),
    [state, hydrated, undoDepth, syncStatus, unreadableCopy, dismissUnreadableCopy, safeToSave, actions]
  );

  return <SecondBrainContext.Provider value={value}>{children}</SecondBrainContext.Provider>;
}

export function useSecondBrain(): SecondBrainContextValue {
  const ctx = useContext(SecondBrainContext);
  if (!ctx) {
    throw new Error('useSecondBrain must be used inside <SecondBrainProvider>.');
  }
  return ctx;
}
