'use client';

import * as Dialog from '@radix-ui/react-dialog';
import { AlertTriangle, Clapperboard, Target, X } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { computeLifeScore } from '@/lib/domain/lifeScore';
import { getDayTasks, getPlanCandidates, minutesForDay } from '@/lib/domain/dayPlan';
import { proposeDailyPlan } from '@/lib/domain/planner';
import {
  formatDublinClock,
  getDayOfYear,
  getDaysInYear,
  getDublinParts,
  getMondayWeekdayIndex,
} from '@/lib/domain/time';
import { buildTodaySentence } from '@/lib/domain/todaySentence';
import type { Task } from '@/lib/schemas';
import { makeId, useSecondBrain } from '@/lib/store/useSecondBrain';
import { RolloverBlockerModal } from './RolloverBlockerModal';
import { TodayLayoutDashboard } from './TodayLayoutDashboard';
import { TodayLayoutSplit } from './TodayLayoutSplit';
import { TodayLayoutStage, type TodayBlockItem } from './TodayLayoutStage';

export function TodayExperience() {
  const searchParams = useSearchParams();
  const focusParam = searchParams.get('focus');
  const { state, hydrated, actions } = useSecondBrain();
  const [now, setNow] = useState<Date>(() => new Date());
  const [activeBlockId, setActiveBlockId] = useState<string>('');
  const [timerRunning, setTimerRunning] = useState(false);
  const [swapTargetTaskId, setSwapTargetTaskId] = useState<string | null>(null);
  const [blockerTask, setBlockerTask] = useState<Task | null>(null);
  const [connectionTask, setConnectionTask] = useState<Task | null>(null);
  const [connectionFeedback, setConnectionFeedback] = useState<string | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 15_000);
    return () => window.clearInterval(id);
  }, []);

  const parts = useMemo(() => getDublinParts(now), [now]);
  const todayKey = parts.dateKey;
  const weekdayIdx = useMemo(() => getMondayWeekdayIndex(now), [now]);
  const capacityMinutes = state.settings.weekdayCapacitiesMinutes[weekdayIdx] ?? 360;

  const dublinClock = useMemo(() => formatDublinClock(now), [now]);
  const dayOfYearLabel = useMemo(
    () => `Day ${getDayOfYear(now)} / ${getDaysInYear(parts.year)}`,
    [now, parts.year],
  );
  const dateCaption = `${parts.weekday}, ${parts.day} ${parts.monthLong} ${parts.year}`;

  const goalMap = useMemo(
    () => new Map(state.goals.map((g) => [g.id, g])),
    [state.goals],
  );
  const taskMap = useMemo(
    () => new Map(state.tasks.map((t) => [t.id, t])),
    [state.tasks],
  );

  const plan = state.dailyPlans[todayKey] ?? null;

  const blocks = useMemo<TodayBlockItem[]>(
    () =>
      getDayTasks({ dailyPlans: state.dailyPlans, tasks: state.tasks }, taskMap, todayKey, todayKey).map(
        ({ task, block, done }) => {
          const goal = task.goalId ? goalMap.get(task.goalId) : undefined;
          return {
            taskId: task.id,
            title: task.title,
            goalLabel: goal ? `#${goal.shortTag}` : 'Unassigned',
            goalId: task.goalId,
            estimateMinutes: block.durationMinutes,
            actualMinutes: task.actualMinutes,
            energy: task.energy,
            isThreeThatMatter: block.isTopThree,
            reason: block.reason || 'Part of today’s plan.',
            done,
            startTime: block.startTime,
          };
        },
      ),
    [state.dailyPlans, state.tasks, taskMap, goalMap, todayKey],
  );

  // Sync activeBlockId with ?focus= param or first incomplete block
  useEffect(() => {
    if (focusParam && taskMap.has(focusParam)) {
      setActiveBlockId(focusParam);
      return;
    }
    if (!activeBlockId || !blocks.some((b) => b.taskId === activeBlockId)) {
      const firstOpen = blocks.find((b) => !b.done) ?? blocks[0];
      setActiveBlockId(firstOpen?.taskId ?? '');
    }
  }, [focusParam, blocks, activeBlockId, taskMap]);

  const blockedTasks = useMemo(
    () =>
      state.tasks.filter(
        (t) =>
          t.status !== 'done' &&
          t.status !== 'dropped' &&
          (t.rolloverBlocked || t.rolloverCount >= 3),
      ),
    [state.tasks],
  );

  /** What today can be proposed from, or a task swapped for: not every task of every course. */
  const eligibleTasks = useMemo(
    () =>
      getPlanCandidates(state.courses, { dailyPlans: state.dailyPlans, tasks: state.tasks }).filter(
        (t) => !t.rolloverBlocked,
      ),
    [state.courses, state.dailyPlans, state.tasks],
  );

  const plannedMinutes = useMemo(
    () => blocks.reduce((sum, b) => sum + b.estimateMinutes, 0),
    [blocks],
  );

  const focusedMinutesToday = useMemo(
    () =>
      state.timeLogs
        .filter((l) => l.dateKey === todayKey)
        .reduce((sum, l) => sum + l.durationMinutes, 0),
    [state.timeLogs, todayKey],
  );

  const completedCount = useMemo(
    () => blocks.filter((b) => b.done).length,
    [blocks],
  );
  const threeCount = useMemo(
    () => blocks.filter((b) => b.isThreeThatMatter && !b.done).length,
    [blocks],
  );

  const sentence = useMemo(
    () =>
      buildTodaySentence({
        weekday: parts.weekday,
        capacityMinutes,
        threeCount,
        completedCount,
        totalCount: blocks.length,
      }),
    [parts.weekday, capacityMinutes, threeCount, completedCount, blocks.length],
  );

  const handleProposePlan = () => {
    const life = computeLifeScore({
      goals: state.goals,
      tasks: state.tasks,
      timeLogs: state.timeLogs,
      now,
    });
    const goalWeeklyProgress: Record<string, number> = {};
    for (const s of life.scores) {
      goalWeeklyProgress[s.goalId] = s.ratio;
    }
    const proposal = proposeDailyPlan({
      dateKey: todayKey,
      capacityMinutes,
      tasks: eligibleTasks,
      goals: state.goals,
      weights: state.settings.plannerWeights,
      goalWeeklyProgress,
    });
    actions.setDailyPlan(proposal);
  };

  const handleApprovePlan = () => {
    actions.approveDailyPlan(todayKey);
  };

  const handleToggleDone = (taskId: string) => {
    const task = taskMap.get(taskId);
    const wasDone = blocks.some((b) => b.taskId === taskId && b.done);
    actions.toggleDayTask(todayKey, taskId);

    if (!wasDone && task) {
      setConnectionTask(task);
      setConnectionFeedback(null);
    }
  };

  const handleLogMinutes = (taskId: string, addedMinutes: number) => {
    const task = taskMap.get(taskId);
    const endedAt = new Date();
    const startedAt = new Date(endedAt.getTime() - addedMinutes * 60_000);
    actions.logTime({
      taskId: task ? taskId : null,
      goalId: task?.goalId ?? null,
      dateKey: todayKey,
      startedAt: startedAt.toISOString(),
      endedAt: endedAt.toISOString(),
      durationMinutes: addedMinutes,
      note: task ? `Focus session on ${task.title}` : 'Focus session',
    });
  };

  const handleRemoveBlock = (taskId: string) => {
    actions.unscheduleTask(taskId, todayKey);
  };

  const handleSwapConfirm = (replacementTaskId: string) => {
    if (!swapTargetTaskId) return;
    actions.scheduleTask({
      taskId: replacementTaskId,
      dateKey: todayKey,
      beforeTaskId: blocks[blocks.findIndex((b) => b.taskId === swapTargetTaskId) + 1]?.taskId,
      moveOut: [swapTargetTaskId],
    });
    setSwapTargetTaskId(null);
  };

  const handleTurnIntoContent = () => {
    if (!connectionTask) return;
    const nowIso = new Date().toISOString();
    const contentId = makeId('content');
    actions.upsertContentItem({
      id: contentId,
      title: `Lessons from: ${connectionTask.title}`,
      pillar: 'tech',
      stage: 'idea',
      hook: `What I learned completing "${connectionTask.title}".`,
      format: 'short_reel',
      platforms: [],
      script: '',
      shotList: '',
      driveUrl: '',
      publishDateKey: null,
      result: '',
      parentContentId: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    actions.addBacklink({
      fromType: 'task',
      fromId: connectionTask.id,
      fromTitle: connectionTask.title,
      toType: 'content',
      toId: contentId,
      toTitle: `Lessons from: ${connectionTask.title}`,
      relation: 'turned_into_content',
    });
    setConnectionFeedback('Added content idea to Content Studio.');
  };

  const handleAddToProofMap = () => {
    if (!connectionTask) return;
    const proofId = makeId('proof');
    actions.upsertProofMapItem({
      id: proofId,
      skill: connectionTask.title,
      category: 'AI / Engineering',
      evidenceTitle: connectionTask.title,
      evidenceType: 'project',
      evidenceUrl: connectionTask.links[0] ?? '',
      status: 'proven',
      notes: `Completed on ${todayKey}.`,
    });
    actions.addBacklink({
      fromType: 'task',
      fromId: connectionTask.id,
      fromTitle: connectionTask.title,
      toType: 'proof',
      toId: proofId,
      toTitle: connectionTask.title,
      relation: 'added_to_proof_map',
    });
    setConnectionFeedback('Added to Career Proof Map.');
  };

  const layoutVariant = state.settings.todayLayout;

  const sharedProps = {
    now,
    sentence,
    dateCaption,
    dublinClock,
    dayOfYearLabel,
    blocks,
    fixedPoints: state.fixedPoints,
    capacityMinutes,
    plannedMinutes,
    focusedMinutesToday,
    activeBlockId,
    timerRunning,
    isProposal: Boolean(plan && !plan.approved),
    hasEligibleTasks: eligibleTasks.length > 0,
    onSelectActive: setActiveBlockId,
    onToggleDone: handleToggleDone,
    onLogMinutes: handleLogMinutes,
    onTimerRunningChange: setTimerRunning,
    onProposePlan: handleProposePlan,
    onApprovePlan: handleApprovePlan,
    onSwapBlock: (taskId: string) => setSwapTargetTaskId(taskId),
    onRemoveBlock: handleRemoveBlock,
  };

  // The clock and saved plan only exist in the browser, so the server can't render this screen truthfully.
  if (!hydrated) {
    return <div className="min-h-[100dvh] flex-1" aria-busy="true" />;
  }

  return (
    <div className="relative isolate flex flex-1 flex-col">
      {/* 3-rollover blocker notice (ember = needs you) */}
      {blockedTasks.length > 0 && (
        <div className="hairline-b bg-surface px-5 py-3 sm:px-8 lg:px-12">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 text-text">
              <AlertTriangle className="h-4 w-4 shrink-0 text-ember" strokeWidth={1.6} />
              <span>
                <strong className="font-medium text-ember">
                  {blockedTasks.length}{' '}
                  {blockedTasks.length === 1 ? 'task needs' : 'tasks need'} a rollover decision
                </strong>{' '}
                — {blockedTasks[0]?.title}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setBlockerTask(blockedTasks[0] ?? null)}
              className="min-h-[36px] rounded-md bg-ember px-3.5 text-xs font-medium text-ink hover:opacity-90"
            >
              Decide now
            </button>
          </div>
        </div>
      )}

      {/* Connections prompt after completing a task */}
      {connectionTask && (
        <div className="hairline-b bg-surface/70 px-5 py-3 sm:px-8 lg:px-12">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 text-xs">
            <div className="text-text">
              {connectionFeedback ? (
                <span className="text-ember">{connectionFeedback}</span>
              ) : (
                <span>
                  Finished <strong className="font-medium">{connectionTask.title}</strong>. Turn it into material?
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {!connectionFeedback && (
                <>
                  <button
                    type="button"
                    onClick={handleTurnIntoContent}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-[rgba(255,214,160,0.24)] px-3 text-xs text-text hover:border-ember"
                  >
                    <Clapperboard className="h-3.5 w-3.5" strokeWidth={1.5} />
                    <span>Turn into content</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleAddToProofMap}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-[rgba(255,214,160,0.24)] px-3 text-xs text-text hover:border-ember"
                  >
                    <Target className="h-3.5 w-3.5" strokeWidth={1.5} />
                    <span>Add to proof map</span>
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => setConnectionTask(null)}
                aria-label="Dismiss connection prompt"
                className="flex h-9 w-9 items-center justify-center rounded text-muted hover:text-text"
              >
                <X className="h-3.5 w-3.5" strokeWidth={1.5} />
              </button>
            </div>
          </div>
        </div>
      )}

      {layoutVariant === 'dashboard' ? (
        <TodayLayoutDashboard {...sharedProps} />
      ) : layoutVariant === 'stage' ? (
        <TodayLayoutStage {...sharedProps} />
      ) : (
        <TodayLayoutSplit {...sharedProps} />
      )}

      {/* Rollover Blocker Modal */}
      <RolloverBlockerModal
        task={blockerTask}
        open={Boolean(blockerTask)}
        onOpenChange={(open) => {
          if (!open) setBlockerTask(null);
        }}
      />

      {/* Swap Block Dialog */}
      <Dialog.Root
        open={Boolean(swapTargetTaskId)}
        onOpenChange={(open) => {
          if (!open) setSwapTargetTaskId(null);
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-ink/80" />
          <Dialog.Content
            aria-describedby={undefined}
            className="fixed left-1/2 top-1/2 z-50 w-[min(92vw,480px)] -translate-x-1/2 -translate-y-1/2 rounded-md border border-[rgba(255,214,160,0.24)] bg-raised p-6 text-text shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <Dialog.Title className="font-title-display text-lg text-text">
                Swap block
              </Dialog.Title>
              <Dialog.Close asChild>
                <button
                  type="button"
                  aria-label="Close swap dialog"
                  className="flex h-11 w-11 items-center justify-center rounded-md text-muted hover:bg-surface hover:text-text"
                >
                  <X className="h-4 w-4" strokeWidth={1.5} />
                </button>
              </Dialog.Close>
            </div>

            {eligibleTasks.length === 0 ? (
              <p className="mt-4 text-sm text-muted">
                Nothing else is waiting to be planned.
              </p>
            ) : (
              <ul className="mt-4 max-h-[50vh] divide-y divide-[rgba(243,236,228,0.08)] overflow-y-auto">
                {eligibleTasks.map((cand) => (
                  <li key={cand.id}>
                    <button
                      type="button"
                      onClick={() => handleSwapConfirm(cand.id)}
                      className="flex min-h-[48px] w-full items-center justify-between gap-3 py-2.5 text-left text-sm text-text hover:text-ember"
                    >
                      <span className="truncate">{cand.title}</span>
                      <span className="shrink-0 font-num text-xs text-muted">
                        {minutesForDay(cand)}m · {cand.energy}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
