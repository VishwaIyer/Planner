'use client';

import {
  DndContext,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { CalendarCheck, Check, GripVertical, Plus, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { AddTaskSheet } from '@/components/tasks/AddTaskSheet';
import { useDayLoad, useScheduler } from '@/components/tasks/Scheduler';
import type { TodayLayoutProps } from '@/components/today/TodayLayoutStage';
import { getUnfinishedEarlier, isLongTask, minutesForDay, type DayTask } from '@/lib/domain/dayPlan';
import { formatMinutesCompact } from '@/lib/domain/time';
import { useSecondBrain } from '@/lib/store/useSecondBrain';
import { Panel } from './Panel';

/** Today's tasks. They come from Tasks, one at a time, whenever you move them here. */
export function PlannerCard({ layout, todayKey, className }: { layout: TodayLayoutProps; todayKey: string; className?: string }) {
  const { state, actions } = useSecondBrain();
  const [adding, setAdding] = useState(false);
  const { items, planned, capacity } = useDayLoad(todayKey)(todayKey);
  const { schedule, dialog } = useScheduler(todayKey);
  const done = items.filter((i) => i.done).length;

  const unfinished = useMemo(() => {
    const planning = { dailyPlans: state.dailyPlans, tasks: state.tasks };
    return getUnfinishedEarlier(planning, new Map(state.tasks.map((t) => [t.id, t])), todayKey);
  }, [state.dailyPlans, state.tasks, todayKey]);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (over && active.id !== over.id) actions.moveWithinDay(todayKey, String(active.id), String(over.id));
  };

  /** Brings back what fits. The first one that doesn't asks what to take off. */
  const bringForward = () => {
    let adding = 0;
    for (const { task, dateKey } of unfinished) {
      if (!schedule({ task, dateKey: todayKey, fromDateKey: dateKey }, adding)) return;
      adding += minutesForDay(task);
    }
  };

  return (
    <Panel title="Weekly planner" icon={CalendarCheck} href="/tasks" className={className}>
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <p className="font-num text-[13px] text-muted">
          <span className="text-text">{formatMinutesCompact(planned)}</span> of {formatMinutesCompact(capacity)}
          {items.length > 0 && `, ${done}/${items.length} done`}
        </p>
        <button type="button" onClick={() => setAdding(true)} className="dash-secondary gap-1.5">
          <Plus className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
          Add from Tasks
        </button>
      </div>

      {layout.isProposal && layout.blocks.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 hairline-t pt-3">
          <p className="text-sm text-text">This is a proposal. Approve it to lock it in.</p>
          <button type="button" onClick={layout.onApprovePlan} className="dash-primary">Approve plan</button>
        </div>
      )}
      {unfinished.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 hairline-t pt-3">
          <p className="text-sm text-text">{unfinished.length} unfinished from earlier</p>
          <button type="button" onClick={bringForward} className="dash-secondary">Move to today</button>
        </div>
      )}

      <div data-testid="today" className="mt-3 hairline-t pt-1">
        {items.length === 0 ? (
          <p className="max-w-md py-4 text-sm leading-relaxed text-muted">
            Nothing planned yet. Move a task here from Tasks whenever you’re ready for it.
          </p>
        ) : (
          <DndContext id="day-planner" sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
            <SortableContext items={items.map((i) => i.task.id)} strategy={verticalListSortingStrategy}>
              <ol className="divide-y divide-[rgba(243,236,228,0.08)]">
                {items.map((item) => (
                  <PlannedTask
                    key={item.task.id}
                    item={item}
                    active={item.task.id === layout.activeBlockId}
                    onSelect={() => layout.onSelectActive(item.task.id)}
                    onToggle={() => layout.onToggleDone(item.task.id)}
                    onRemove={() => actions.unscheduleTask(item.task.id, todayKey)}
                  />
                ))}
              </ol>
            </SortableContext>
          </DndContext>
        )}
      </div>

      {items.length === 0 && layout.hasEligibleTasks && (
        <div>
          <button type="button" onClick={layout.onProposePlan} className="dash-secondary">Propose a plan</button>
        </div>
      )}

      <AddTaskSheet open={adding} todayKey={todayKey} onClose={() => setAdding(false)} />
      {dialog}
    </Panel>
  );
}

function PlannedTask({
  item: { task, block, done }, active, onSelect, onToggle, onRemove,
}: {
  item: DayTask; active: boolean; onSelect: () => void; onToggle: () => void; onRemove: () => void;
}) {
  const { state } = useSecondBrain();
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
  });
  const course = state.courses.find((c) => c.id === task.courseId);
  return (
    <li
      ref={setNodeRef}
      data-testid="day-task"
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={`flex items-center ${isDragging ? 'relative z-10 bg-raised' : ''}`}
    >
      <button
        type="button"
        role="checkbox"
        aria-checked={done}
        aria-label={`${task.title}, done`}
        onClick={onToggle}
        className="-ml-3 flex h-11 w-11 shrink-0 items-center justify-center"
      >
        <span className="dash-check" data-done={done}>
          <Check className="h-3.5 w-3.5" strokeWidth={2.4} />
        </span>
      </button>
      <button type="button" onClick={onSelect} aria-pressed={active} className="min-h-[44px] min-w-0 flex-1 break-words py-2 text-left">
        <span className={`block text-sm leading-snug ${done ? 'text-muted line-through' : 'text-text'}`}>{task.title}</span>
        <span className="block text-[12px] leading-snug text-muted">
          <span className="font-num">{block.durationMinutes}m</span>
          {isLongTask(task) && ` session of ${formatMinutesCompact(task.estimateMinutes)}`}
          {course && ` · ${course.name}`}
          {active && !done && <span className="text-ember"> · Now</span>}
        </span>
      </button>
      <button type="button" onClick={onRemove} aria-label={`Take ${task.title} off today`} className="dash-icon-button">
        <X className="h-3.5 w-3.5" strokeWidth={1.5} />
      </button>
      <button
        type="button"
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        aria-label={`Reorder ${task.title}`}
        className="dash-icon-button cursor-grab touch-none"
      >
        <GripVertical className="h-4 w-4" strokeWidth={1.5} />
      </button>
    </li>
  );
}
