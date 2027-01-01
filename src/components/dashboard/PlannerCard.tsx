'use client';

import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  pointerWithin,
  closestCenter,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ArrowLeftRight, CalendarCheck, Check, GripVertical, Plus, X } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import type { TodayBlockItem, TodayLayoutProps } from '@/components/today/TodayLayoutStage';
import {
  getNextRoadmapSteps,
  getRoadmapProgress,
  getWeekCompletion,
  minutesOverCapacity,
  isLongStep,
  minutesForDay,
  searchRoadmapSteps,
  type RoadmapTrayStep,
} from '@/lib/domain/dayPlan';
import { weekdayIndexOfDateKey } from '@/lib/domain/habits';
import { formatMinutesCompact } from '@/lib/domain/time';
import { useSecondBrain } from '@/lib/store/useSecondBrain';
import { DashDialog } from './links';
import { EmptyNote, Panel } from './Panel';

const DROP_ID = 'day-drop';
const TRAY_LIMIT = 5;
const RESULTS_PAGE = 20;
const DAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

const stepDragId = (s: RoadmapTrayStep) => `step:${s.roadmapId}:${s.step.id}`;

/** Pointer drags use what's under the pointer; keyboard drags fall back to the nearest target. */
const detectCollision: CollisionDetection = (args) =>
  args.pointerCoordinates ? pointerWithin(args) : closestCenter(args);

export function PlannerCard({
  layout,
  todayKey,
  className,
}: {
  layout: TodayLayoutProps;
  todayKey: string;
  className?: string;
}) {
  const { state, actions } = useSecondBrain();
  const { blocks, capacityMinutes, plannedMinutes, isProposal, hasEligibleTasks } = layout;
  const [roadmapId, setRoadmapId] = useState('');
  const [query, setQuery] = useState('');
  const [shown, setShown] = useState(RESULTS_PAGE);
  const [dragging, setDragging] = useState<RoadmapTrayStep | null>(null);
  const [overflow, setOverflow] = useState<RoadmapTrayStep | null>(null);

  const roadmap = state.roadmaps.find((r) => r.id === roadmapId) ?? state.roadmaps[0];
  const plannedIds = useMemo(() => new Set(blocks.map((b) => b.taskId)), [blocks]);
  const searching = query.trim() !== '';
  const matches = useMemo(() => {
    if (!roadmap) return [];
    return searching
      ? searchRoadmapSteps(roadmap, plannedIds, query)
      : getNextRoadmapSteps(roadmap, plannedIds, TRAY_LIMIT);
  }, [roadmap, plannedIds, query, searching]);
  const steps = searching ? matches.slice(0, shown) : matches;
  const week = getWeekCompletion(state.dailyPlans, state.tasks, todayKey);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const commitStep = (item: RoadmapTrayStep, moveToPool: string[] = []) => {
    const existing = state.tasks.find(
      (t) => t.id === item.step.sentTaskId && t.status !== 'done' && t.status !== 'dropped',
    );
    const task = existing ?? actions.sendRoadmapStepToTask(item.roadmapId, item.phaseId, item.step.id);
    if (!task) return;
    actions.addTaskToDay({
      taskId: task.id,
      dateKey: todayKey,
      capacityMinutes,
      reason: `You added this from ${roadmap?.name ?? 'a roadmap'}.`,
      moveToPool,
    });
  };

  const addStep = (item: RoadmapTrayStep) => {
    if (minutesOverCapacity(plannedMinutes, minutesForDay(item.step), capacityMinutes) > 0) {
      setOverflow(item);
    } else {
      commitStep(item);
    }
  };

  const onDragStart = (e: DragStartEvent) => {
    setDragging(steps.find((s) => stepDragId(s) === e.active.id) ?? null);
  };

  const onDragEnd = (e: DragEndEvent) => {
    const item = dragging;
    setDragging(null);
    if (!e.over) return;
    if (item) {
      addStep(item);
    } else if (e.over.id !== DROP_ID && e.active.id !== e.over.id) {
      actions.movePlanBlock(todayKey, String(e.active.id), String(e.over.id), capacityMinutes);
    }
  };

  return (
    <Panel title="Daily planner" icon={CalendarCheck} href="/tasks" className={className}>
      <div className="flex items-baseline justify-between gap-3 font-num text-[13px] text-muted">
        <span>
          <span className="text-text">{formatMinutesCompact(plannedMinutes)}</span> of{' '}
          {formatMinutesCompact(capacityMinutes)} planned
        </span>
        {blocks.length > 0 && (
          <span>
            {blocks.filter((b) => b.done).length}/{blocks.length} done
          </span>
        )}
      </div>

      {isProposal && blocks.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 hairline-t hairline-b py-2">
          <p className="text-sm text-text">This is a proposal. Approve it to lock in the day.</p>
          <button type="button" onClick={layout.onApprovePlan} className="dash-primary">
            Approve plan
          </button>
        </div>
      )}

      <DndContext
        id="day-planner"
        sensors={sensors}
        collisionDetection={detectCollision}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
        onDragCancel={() => setDragging(null)}
      >
        <DayDropZone active={Boolean(dragging)}>
          {blocks.length === 0 ? (
            <EmptyNote
              action={
                hasEligibleTasks ? (
                  <button type="button" onClick={layout.onProposePlan} className="dash-primary">
                    Propose a plan
                  </button>
                ) : (
                  <Link href="/tasks" className="dash-secondary">
                    Add a task
                  </Link>
                )
              }
            >
              {state.roadmaps.length > 0
                ? 'Today is empty. Drag a roadmap step here to start.'
                : 'Today is empty. Add tasks, or import a roadmap and drag its steps here.'}
            </EmptyNote>
          ) : (
            <SortableContext items={blocks.map((b) => b.taskId)} strategy={verticalListSortingStrategy}>
              <ol className="divide-y divide-[rgba(243,236,228,0.08)]">
                {blocks.map((block) => (
                  <BlockRow
                    key={block.taskId}
                    block={block}
                    active={block.taskId === layout.activeBlockId}
                    layout={layout}
                  />
                ))}
              </ol>
            </SortableContext>
          )}
        </DayDropZone>

        <div className="mt-4 hairline-t pt-3">
          <div className="flex min-h-[44px] items-center justify-between gap-3">
            <h3 className="shrink-0 text-sm text-text">From your roadmaps</h3>
            {state.roadmaps.length > 1 && roadmap && (
              <select
                value={roadmap.id}
                onChange={(e) => {
                  setRoadmapId(e.target.value);
                  setShown(RESULTS_PAGE);
                }}
                aria-label="Choose a roadmap"
                className="dash-input w-auto min-w-0 max-w-[60%]"
              >
                {state.roadmaps.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            )}
          </div>
          {roadmap && (searching || steps.length > 0) && (
            <input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setShown(RESULTS_PAGE);
              }}
              placeholder="Search by task or topic"
              aria-label={`Search ${roadmap.name}`}
              className="dash-input mt-2"
            />
          )}
          <p role="status" className={searching ? 'mt-2 text-[13px] text-muted' : 'sr-only'}>
            {searching &&
              (matches.length === 0
                ? `Nothing left to do in ${roadmap?.name ?? 'this roadmap'} matches that. Try fewer words.`
                : `${matches.length} ${matches.length === 1 ? 'task' : 'tasks'} found`)}
          </p>
          {!roadmap ? (
            <p className="text-sm leading-relaxed text-muted">
              Your next roadmap steps appear here, ready to drag into today.{' '}
              <Link href="/roadmaps" className="dash-inline-link">
                Import a roadmap
              </Link>
            </p>
          ) : steps.length === 0 ? (
            !searching && <p className="text-sm text-muted">
              {getRoadmapProgress(roadmap).total === 0
                ? `${roadmap.name} has no steps yet.`
                : `Every remaining step of ${roadmap.name} is done or already in today.`}
            </p>
          ) : (
            <ul className={`mt-2 space-y-1.5 ${searching ? 'max-h-[340px] overflow-y-auto pr-1' : ''}`}>
              {steps.map((item) => (
                <TrayStep
                  key={item.step.id}
                  item={item}
                  detail={(searching && item.step.pattern) || item.phaseTitle}
                  onAdd={() => addStep(item)}
                />
              ))}
              {searching && matches.length > shown && (
                <li>
                  <button
                    type="button"
                    onClick={() => setShown((n) => n + RESULTS_PAGE)}
                    className="dash-secondary w-full"
                  >
                    Show more
                  </button>
                </li>
              )}
            </ul>
          )}
        </div>

        <DragOverlay dropAnimation={null}>
          {dragging && (
            <div className="dash-tile cursor-grabbing bg-raised text-text">{dragging.step.title}</div>
          )}
        </DragOverlay>
      </DndContext>

      {week.some((d) => d.percent !== null) && (
        <div className="mt-4 hairline-t pt-3">
          <h3 className="text-sm text-text">Plan completed, last 7 days</h3>
          <ol className="mt-3 grid grid-cols-7 gap-2">
            {week.map((d) => (
              <li key={d.dateKey} className="text-center font-num text-[11px] text-muted">
                <span aria-hidden="true" className="dash-bar">
                  <span
                    style={{ transform: `scaleY(${(d.percent ?? 0) / 100})` }}
                    data-today={d.dateKey === todayKey}
                  />
                </span>
                <span className="mt-1.5 block">{d.percent === null ? 'None' : `${d.percent}%`}</span>
                <span className="block">{DAY_LETTERS[weekdayIndexOfDateKey(d.dateKey)]}</span>
              </li>
            ))}
          </ol>
        </div>
      )}

      <DashDialog
        open={overflow !== null}
        onOpenChange={(open) => !open && setOverflow(null)}
        title="Today is full"
      >
        {overflow && (
          <OverflowForm
            item={overflow}
            blocks={blocks}
            plannedMinutes={plannedMinutes}
            capacityMinutes={capacityMinutes}
            onCancel={() => setOverflow(null)}
            onConfirm={(ids) => {
              commitStep(overflow, ids);
              setOverflow(null);
            }}
          />
        )}
      </DashDialog>
    </Panel>
  );
}

function DayDropZone({ active, children }: { active: boolean; children: React.ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: DROP_ID });
  return (
    <div
      ref={setNodeRef}
      data-testid="day-drop"
      data-active={active}
      data-over={active && isOver}
      className="dash-drop mt-2 flex min-h-[120px] flex-col"
    >
      {children}
    </div>
  );
}

function BlockRow({
  block,
  active,
  layout,
}: {
  block: TodayBlockItem;
  active: boolean;
  layout: TodayLayoutProps;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id: block.taskId });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={`flex items-center gap-1 ${isDragging ? 'relative z-10 bg-raised' : ''}`}
    >
      <button
        type="button"
        role="checkbox"
        aria-checked={block.done}
        aria-label={`${block.title}, done`}
        onClick={() => layout.onToggleDone(block.taskId)}
        className="-ml-2.5 flex h-11 w-11 shrink-0 items-center justify-center"
      >
        <span className="dash-check" data-done={block.done}>
          <Check className="h-3.5 w-3.5" strokeWidth={2.4} />
        </span>
      </button>
      <button
        type="button"
        onClick={() => layout.onSelectActive(block.taskId)}
        aria-pressed={active}
        className="min-w-0 flex-1 py-2 text-left"
      >
        <span
          className={`block text-sm leading-snug ${block.done ? 'text-muted line-through' : 'text-text'}`}
        >
          {block.title}
        </span>
        <span className="block text-[12px] text-muted">
          <span className="font-num">{block.estimateMinutes}m</span> · {block.goalLabel}
          {active && !block.done && <span className="text-ember"> · Now</span>}
        </span>
      </button>
      <button
        type="button"
        onClick={() => layout.onSwapBlock(block.taskId)}
        aria-label={`Swap ${block.title}`}
        className="dash-icon-button hidden sm:flex"
      >
        <ArrowLeftRight className="h-3.5 w-3.5" strokeWidth={1.5} />
      </button>
      <button
        type="button"
        onClick={() => layout.onRemoveBlock(block.taskId)}
        aria-label={`Remove ${block.title} from today`}
        className="dash-icon-button"
      >
        <X className="h-3.5 w-3.5" strokeWidth={1.5} />
      </button>
      <button
        type="button"
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        aria-label={`Reorder ${block.title}`}
        className="dash-icon-button -mr-2 cursor-grab touch-none"
      >
        <GripVertical className="h-4 w-4" strokeWidth={1.5} />
      </button>
    </li>
  );
}

function TrayStep({ item, detail, onAdd }: { item: RoadmapTrayStep; detail: string; onAdd: () => void }) {
  const { listeners, setNodeRef, isDragging } = useDraggable({ id: stepDragId(item) });
  // Keyboard users get the button beside each step, so the row itself is pointer and touch only.
  const { onKeyDown: _unused, ...pointerListeners } = listeners ?? {};
  void _unused;
  return (
    <li
      ref={setNodeRef}
      {...pointerListeners}
      data-testid="tray-step"
      className={`flex cursor-grab select-none items-center gap-2 rounded-lg border border-[rgba(255,214,160,0.15)] pl-2 ${
        isDragging ? 'opacity-40' : ''
      }`}
    >
      <GripVertical className="h-4 w-4 shrink-0 text-muted" strokeWidth={1.5} aria-hidden="true" />
      <span className="min-w-0 flex-1 py-2">
        <span className="block truncate text-sm text-text">{item.step.title}</span>
        <span className="block truncate text-[12px] text-muted">
          <span className="font-num">{minutesForDay(item.step)}m</span>
          {isLongStep(item.step)
            ? ` session of ${formatMinutesCompact(item.step.estimateMinutes)}`
            : item.step.estimated && ' (estimated)'}{' '}
          · {detail}
        </span>
      </span>
      <button
        type="button"
        onClick={onAdd}
        aria-label={`Add ${item.step.title} to today`}
        className="dash-icon-button"
      >
        <Plus className="h-4 w-4" strokeWidth={1.6} />
      </button>
    </li>
  );
}

function OverflowForm({
  item,
  blocks,
  plannedMinutes,
  capacityMinutes,
  onCancel,
  onConfirm,
}: {
  item: RoadmapTrayStep;
  blocks: TodayBlockItem[];
  plannedMinutes: number;
  capacityMinutes: number;
  onCancel: () => void;
  onConfirm: (ids: string[]) => void;
}) {
  const [picked, setPicked] = useState<string[]>([]);
  const movable = blocks.filter((b) => !b.done);
  const freed = movable.filter((b) => picked.includes(b.taskId)).reduce((sum, b) => sum + b.estimateMinutes, 0);
  const over = minutesOverCapacity(plannedMinutes - freed, minutesForDay(item.step), capacityMinutes);
  const canEverFit =
    minutesOverCapacity(
      plannedMinutes - movable.reduce((sum, b) => sum + b.estimateMinutes, 0),
      minutesForDay(item.step),
      capacityMinutes,
    ) === 0;

  return (
    <div>
      <p className="text-sm leading-relaxed text-muted">
        {item.step.title} takes {formatMinutesCompact(minutesForDay(item.step))}, and today holds{' '}
        {formatMinutesCompact(capacityMinutes)}.{' '}
        {canEverFit
          ? 'Choose what goes back to your task pool.'
          : 'It won’t fit today even if you move everything else. Break it into smaller steps or pick a longer day.'}
      </p>
      {canEverFit && (
        <ul className="mt-3 divide-y divide-[rgba(243,236,228,0.08)]">
          {movable.map((b) => (
            <li key={b.taskId}>
              <label className="flex min-h-[44px] cursor-pointer items-center gap-3 text-sm text-text">
                <input
                  type="checkbox"
                  checked={picked.includes(b.taskId)}
                  onChange={(e) =>
                    setPicked((prev) =>
                      e.target.checked ? [...prev, b.taskId] : prev.filter((id) => id !== b.taskId),
                    )
                  }
                  className="h-4 w-4 accent-ember"
                />
                <span className="min-w-0 flex-1 truncate">{b.title}</span>
                <span className="font-num text-[13px] text-muted">{b.estimateMinutes}m</span>
              </label>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        {canEverFit && (
          <button
            type="button"
            disabled={over > 0}
            onClick={() => onConfirm(picked)}
            className="dash-primary disabled:opacity-40"
          >
            Move and add
          </button>
        )}
        <button type="button" onClick={onCancel} className="dash-secondary">
          Keep today as it is
        </button>
        {canEverFit && over > 0 && (
          <span aria-live="polite" className="font-num text-[13px] text-muted">
            {formatMinutesCompact(over)} still to free up
          </span>
        )}
      </div>
    </div>
  );
}
