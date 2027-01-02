'use client';

import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCenter,
  pointerWithin,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { CalendarCheck, CalendarDays, Check, ChevronLeft, ChevronRight, GripVertical, Plus, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { AddTaskSheet } from '@/components/tasks/AddTaskSheet';
import { DayPickerDialog, useDayLoad, useScheduler, type DayLoad } from '@/components/tasks/Scheduler';
import type { TodayLayoutProps } from '@/components/today/TodayLayoutStage';
import {
  formatDateKey,
  getUnfinishedEarlier,
  getWeekKeys,
  isLongTask,
  minutesForDay,
  shortDay,
  type DayTask,
} from '@/lib/domain/dayPlan';
import { addDaysDateKey } from '@/lib/domain/recall';
import { formatMinutesCompact } from '@/lib/domain/time';
import type { Task } from '@/lib/schemas';
import { useSecondBrain } from '@/lib/store/useSecondBrain';
import { Panel } from './Panel';

/** A long course can be on several days, so a row is one task on one day. */
const rowId = (dateKey: string, taskId: string) => `${dateKey}|${taskId}`;
const splitRowId = (id: string): [string, string | undefined] => {
  const at = id.indexOf('|');
  return at === -1 ? [id, undefined] : [id.slice(0, at), id.slice(at + 1)];
};

/** Pointer drags use what's under the pointer, rows before days. Keyboard drags stay within their day. */
const detectCollision: CollisionDetection = (args) => {
  if (args.pointerCoordinates) {
    const hits = pointerWithin(args);
    const row = hits.find((h) => String(h.id).includes('|'));
    return row ? [row] : hits;
  }
  const [day] = splitRowId(String(args.active.id));
  return closestCenter({
    ...args,
    droppableContainers: args.droppableContainers.filter((c) => String(c.id).startsWith(`${day}|`)),
  });
};

/** Monday to Sunday. Tasks come from Tasks, whenever you move them to a day. */
export function PlannerCard({ layout, todayKey, className }: { layout: TodayLayoutProps; todayKey: string; className?: string }) {
  const { state, actions } = useSecondBrain();
  const [weeksAway, setWeeksAway] = useState(0);
  const [addingTo, setAddingTo] = useState<string | null>(null);
  const [moving, setMoving] = useState<{ task: Task; dateKey: string } | null>(null);
  const [dragging, setDragging] = useState<{ task: Task; dateKey: string } | null>(null);
  const loadOf = useDayLoad(todayKey);
  const { schedule, dialog } = useScheduler(todayKey);

  const days = getWeekKeys(addDaysDateKey(todayKey, weeksAway * 7));
  const loads = days.map(loadOf);
  const planned = loads.reduce((sum, d) => sum + d.planned, 0);
  const items = loads.flatMap((d) => d.items);
  const done = items.filter((i) => i.done).length;
  const todayIsEmpty = loadOf(todayKey).items.length === 0;

  const taskMap = useMemo(() => new Map(state.tasks.map((t) => [t.id, t])), [state.tasks]);
  const unfinished = useMemo(
    () => getUnfinishedEarlier({ dailyPlans: state.dailyPlans, tasks: state.tasks }, taskMap, todayKey),
    [state.dailyPlans, state.tasks, taskMap, todayKey],
  );

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const onDragEnd = (e: DragEndEvent) => {
    setDragging(null);
    if (!e.over || e.active.id === e.over.id) return;
    const [from, taskId] = splitRowId(String(e.active.id));
    const [to, overTaskId] = splitRowId(String(e.over.id));
    const task = taskId ? taskMap.get(taskId) : undefined;
    if (!task) return;
    if (from === to) {
      if (overTaskId) actions.moveWithinDay(from, task.id, overTaskId);
    } else if (to >= todayKey) {
      schedule({ task, dateKey: to, fromDateKey: from, beforeTaskId: overTaskId });
    }
  };

  /** Brings back what fits. The first one that doesn't asks what to move. */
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
        <div className="-ml-3 flex items-center">
          <button type="button" onClick={() => setWeeksAway((n) => n - 1)} aria-label="Previous week" className="dash-icon-button">
            <ChevronLeft className="h-4 w-4" strokeWidth={1.5} />
          </button>
          <h3 aria-live="polite" className="font-num text-sm text-text">
            {formatRange(days[0]!, days[6]!)}
          </h3>
          <button type="button" onClick={() => setWeeksAway((n) => n + 1)} aria-label="Next week" className="dash-icon-button">
            <ChevronRight className="h-4 w-4" strokeWidth={1.5} />
          </button>
          {weeksAway !== 0 && (
            <button type="button" onClick={() => setWeeksAway(0)} className="dash-inline-link min-h-[44px] px-2 text-[13px]">
              This week
            </button>
          )}
        </div>
        <button type="button" onClick={() => setAddingTo(todayKey)} className="dash-secondary gap-1.5">
          <Plus className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
          Add from Tasks
        </button>
      </div>
      <p className="py-2 font-num text-[13px] text-muted">
        <span className="text-text">{formatMinutesCompact(planned)}</span> planned {weeksAway === 0 ? 'this week' : 'that week'}
        {items.length > 0 && `, ${done}/${items.length} done`}
      </p>
      {items.length === 0 && (
        <p className="pb-3 text-sm leading-relaxed text-muted">
          Move tasks here from Tasks, to today or any day of the week.
        </p>
      )}

      {weeksAway === 0 && layout.isProposal && layout.blocks.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 hairline-t py-2">
          <p className="text-sm text-text">Today is a proposal. Approve it to lock it in.</p>
          <button type="button" onClick={layout.onApprovePlan} className="dash-primary">Approve plan</button>
        </div>
      )}
      {weeksAway === 0 && unfinished.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 hairline-t py-2">
          <p className="text-sm text-text">
            {unfinished.length} unfinished from earlier {unfinished.length === 1 ? 'in your plan' : 'days'}
          </p>
          <button type="button" onClick={bringForward} className="dash-secondary">Move to today</button>
        </div>
      )}

      <DndContext
        id="week-planner"
        sensors={sensors}
        collisionDetection={detectCollision}
        onDragStart={(e) => {
          const [dateKey, taskId] = splitRowId(String(e.active.id));
          const task = taskId ? taskMap.get(taskId) : undefined;
          setDragging(task ? { task, dateKey } : null);
        }}
        onDragEnd={onDragEnd}
        onDragCancel={() => setDragging(null)}
      >
        {/* Rows follow the card's width, not the window's: the card is narrow on mid-size screens too. */}
        <ol className="@container divide-y divide-[rgba(243,236,228,0.1)] hairline-t">
          {days.map((dateKey, i) => (
            <DayRow
              key={dateKey}
              dateKey={dateKey}
              todayKey={todayKey}
              load={loads[i]!}
              canDrop={dragging !== null && dateKey !== dragging.dateKey && dateKey >= todayKey}
              layout={layout}
              onAdd={() => setAddingTo(dateKey)}
              onMove={(task) => setMoving({ task, dateKey })}
            />
          ))}
        </ol>
        <DragOverlay dropAnimation={null}>
          {dragging && <div className="dash-tile cursor-grabbing bg-raised text-text">{dragging.task.title}</div>}
        </DragOverlay>
      </DndContext>

      {weeksAway === 0 && todayIsEmpty && layout.hasEligibleTasks && (
        <div className="mt-3">
          <button type="button" onClick={layout.onProposePlan} className="dash-secondary">Propose a plan</button>
        </div>
      )}

      <AddTaskSheet dateKey={addingTo} todayKey={todayKey} onClose={() => setAddingTo(null)} />
      <DayPickerDialog
        task={moving?.task ?? null}
        fromDateKey={moving?.dateKey}
        todayKey={todayKey}
        onClose={() => setMoving(null)}
      />
      {dialog}
    </Panel>
  );
}

/** "28 Dec to 3 Jan" */
const formatRange = (from: string, to: string) =>
  [from, to]
    .map((d) => `${formatDateKey(d, { day: 'numeric' })} ${formatDateKey(d, { month: 'short' })}`)
    .join(' to ');

function DayRow({
  dateKey, todayKey, load, canDrop, layout, onAdd, onMove,
}: {
  dateKey: string;
  todayKey: string;
  load: DayLoad;
  canDrop: boolean;
  layout: TodayLayoutProps;
  onAdd: () => void;
  onMove: (task: Task) => void;
}) {
  const isToday = dateKey === todayKey;
  const isPast = dateKey < todayKey;
  const { setNodeRef, isOver } = useDroppable({ id: dateKey, disabled: isPast });
  const { items, planned, capacity } = load;

  return (
    <li
      ref={setNodeRef}
      data-testid={isToday ? 'today' : `day-${dateKey}`}
      data-active={canDrop}
      data-over={canDrop && isOver}
      aria-label={shortDay(dateKey)}
      aria-current={isToday ? 'date' : undefined}
      className="dash-drop grid rounded-none grid-cols-[1fr_auto] items-start gap-x-3 py-1 @xl:grid-cols-[108px_1fr_auto]"
    >
      <div className="flex min-h-[44px] flex-wrap items-center gap-x-2 @xl:flex-col @xl:flex-nowrap @xl:items-start @xl:justify-center">
        <h4 className={`font-num text-sm ${isPast ? 'text-muted' : 'text-text'}`}>
          {formatDateKey(dateKey, { weekday: 'short' })} {formatDateKey(dateKey, { day: 'numeric' })}
          {isToday && <span className="text-ember"> Today</span>}
        </h4>
        {(items.length > 0 || isToday) && (
          <p className="font-num text-[12px] text-muted">
            {formatMinutesCompact(planned)} of {formatMinutesCompact(capacity)}
          </p>
        )}
      </div>
      <div className={`order-last col-span-2 min-w-0 @xl:order-none @xl:col-span-1 ${items.length === 0 && !isToday ? 'hidden @xl:block' : ''}`}>
        {items.length === 0 ? (
          <p className="flex min-h-[44px] items-center text-[13px] text-muted">
            {isToday ? 'Nothing planned yet' : isPast ? 'Nothing was planned' : ''}
          </p>
        ) : (
          <SortableContext items={items.map((i) => rowId(dateKey, i.task.id))} strategy={verticalListSortingStrategy}>
            <ol>
              {items.map((item) => (
                <TaskOnDay
                  key={item.task.id}
                  item={item}
                  dateKey={dateKey}
                  active={isToday && item.task.id === layout.activeBlockId}
                  onSelect={isToday ? () => layout.onSelectActive(item.task.id) : undefined}
                  onToggleToday={isToday ? () => layout.onToggleDone(item.task.id) : undefined}
                  onMove={() => onMove(item.task)}
                />
              ))}
            </ol>
          </SortableContext>
        )}
      </div>
      {!isPast && (
        <button
          type="button"
          onClick={onAdd}
          aria-label={`Add task to ${shortDay(dateKey)}`}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md px-2 text-[13px] text-text hover:bg-surface"
        >
          <Plus className="h-4 w-4 text-muted" strokeWidth={1.6} aria-hidden="true" />
          Add task
        </button>
      )}
    </li>
  );
}

function TaskOnDay({
  item: { task, block, done }, dateKey, active, onSelect, onToggleToday, onMove,
}: {
  item: DayTask;
  dateKey: string;
  active: boolean;
  onSelect?: () => void;
  onToggleToday?: () => void;
  onMove: () => void;
}) {
  const { state, actions } = useSecondBrain();
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: rowId(dateKey, task.id),
  });
  const course = state.courses.find((c) => c.id === task.courseId);
  const text = (
    <>
      <span className={`block text-sm leading-snug ${done ? 'text-muted line-through' : 'text-text'}`}>{task.title}</span>
      <span className="block text-[12px] leading-snug text-muted">
        <span className="font-num">{block.durationMinutes}m</span>
        {isLongTask(task) && ` session of ${formatMinutesCompact(task.estimateMinutes)}`}
        {course && ` · ${course.name}`}
        {active && !done && <span className="text-ember"> · Now</span>}
      </span>
    </>
  );
  return (
    <li
      ref={setNodeRef}
      data-testid="day-task"
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={`flex flex-wrap items-center ${isDragging ? 'opacity-40' : ''}`}
    >
      <button
        type="button"
        role="checkbox"
        aria-checked={done}
        aria-label={`${task.title}, done`}
        onClick={onToggleToday ?? (() => actions.toggleDayTask(dateKey, task.id))}
        className="-ml-3 flex h-11 w-11 shrink-0 items-center justify-center"
      >
        <span className="dash-check" data-done={done}>
          <Check className="h-3.5 w-3.5" strokeWidth={2.4} />
        </span>
      </button>
      {onSelect ? (
        <button type="button" onClick={onSelect} aria-pressed={active} className="min-h-[44px] min-w-[11rem] flex-1 break-words py-1.5 text-left">
          {text}
        </button>
      ) : (
        <div className="min-w-[11rem] flex-1 break-words py-1.5">{text}</div>
      )}
      <div className="ml-auto flex shrink-0">
      <button type="button" onClick={onMove} aria-label={`Move ${task.title}`} className="dash-icon-button">
        <CalendarDays className="h-4 w-4" strokeWidth={1.5} />
      </button>
      <button
        type="button"
        onClick={() => actions.unscheduleTask(task.id, dateKey)}
        aria-label={`Take ${task.title} off ${onSelect ? 'today' : shortDay(dateKey)}`}
        className="dash-icon-button"
      >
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
      </div>
    </li>
  );
}
