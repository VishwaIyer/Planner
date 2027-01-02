'use client';

import { ArrowUpRight, Check, ChevronDown, Plus, SlidersHorizontal, Trash2 } from 'lucide-react';
import { useDeferredValue, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { DashDialog } from '@/components/dashboard/links';
import { buildOutlines, findTasks, isChessCourse, type CourseOutline, type SectionOutline } from '@/lib/domain/courses';
import { getPlannedDays, isLongTask, minutesForDay, shortDay } from '@/lib/domain/dayPlan';
import { libraryUrl } from '@/lib/domain/library';
import { parseQuickTask } from '@/lib/domain/quickAdd';
import { isOpen } from '@/lib/domain/tasks';
import { formatMinutesCompact } from '@/lib/domain/time';
import type { Task } from '@/lib/schemas';
import { useSecondBrain } from '@/lib/store/useSecondBrain';

/** Long lists open a page at a time, so thousands of tasks never slow the screen down. */
const PAGE = 50;

const NO_FILTERS = { show: 'all', goal: 'all', effort: 'all', energy: 'all', due: 'all' };
type Filters = typeof NO_FILTERS;

const FILTER_OPTIONS: Array<{ key: Exclude<keyof Filters, 'goal'>; label: string; options: Array<[string, string]> }> = [
  { key: 'show', label: 'Filter by progress', options: [['all', 'Finished or not'], ['open', 'Not finished'], ['planned', 'In today’s planner'], ['done', 'Finished']] },
  { key: 'effort', label: 'Filter by time', options: [['all', 'Any length'], ['quick', '30m or less'], ['medium', '31 to 60m'], ['long', 'Over 60m']] },
  { key: 'energy', label: 'Filter by energy', options: [['all', 'Any energy'], ['deep', 'Deep'], ['light', 'Light']] },
  { key: 'due', label: 'Filter by due date', options: [['all', 'Any due date'], ['overdue', 'Overdue'], ['today', 'Due today'], ['upcoming', 'Upcoming'], ['none', 'No due date']] },
];

interface Props {
  todayKey: string;
  /** True when choosing tasks for today. Otherwise tasks can be ticked, opened and managed. */
  picking?: boolean;
  /** The day being picked for; today unless given. */
  dayKey?: string;
  /** Shows chess courses only, or everything except them. Shows both when left out. */
  area?: 'chess' | 'rest';
  /** Puts the task on today. */
  onAdd: (task: Task) => void;
  onOpen?: (taskId: string) => void;
  initialCourseId?: string | null;
  /** Shown when there is nothing at all to list. */
  empty: ReactNode;
}

/** Every course, its sections and their tasks, then your own tasks. Search looks through all of it. */
export function TaskBrowser({ todayKey, picking = false, dayKey = todayKey, area, onAdd, onOpen, initialCourseId, empty }: Props) {
  const { state, actions } = useSecondBrain();
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [showFilters, setShowFilters] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  const [openCourses, setOpenCourses] = useState<Record<string, boolean>>(
    initialCourseId ? { [initialCourseId]: true } : {},
  );
  const [deleting, setDeleting] = useState<CourseOutline | null>(null);
  const deferredQuery = useDeferredValue(query);

  const outlines = useMemo(() => {
    const all = buildOutlines(state.courses, state.tasks);
    if (!area) return all;
    return {
      courses: all.courses.filter((o) => isChessCourse(o.course) === (area === 'chess')),
      own: area === 'chess' ? [] : all.own,
    };
  }, [state.courses, state.tasks, area]);
  const plannedDays = useMemo(() => getPlannedDays(state.dailyPlans), [state.dailyPlans]);
  const isOn = (task: Task, day: string) =>
    plannedDays.get(task.id)?.includes(day) ?? (day === todayKey && (task.status === 'today' || task.status === 'doing'));
  /** The later day an ordinary task is waiting on, so the list can say so instead of offering to add it again. */
  const laterDay = (task: Task) =>
    picking || isOn(task, todayKey) || isLongTask(task) ? undefined : plannedDays.get(task.id)?.find((d) => d > todayKey);

  const filtering = Object.values(filters).some((v) => v !== 'all');
  const searching = query.trim() !== '' || filtering;
  const hits = useMemo(() => {
    if (!searching) return [];
    return findTasks(outlines, deferredQuery, (t) => {
      if (picking ? !isOpen(t) : filters.show === 'open' && !isOpen(t)) return false;
      if (filters.show === 'done' && t.status !== 'done') return false;
      if (filters.show === 'planned' && !plannedDays.get(t.id)?.includes(todayKey) && t.status !== 'today' && t.status !== 'doing') return false;
      if (filters.goal !== 'all' && t.goalId !== filters.goal) return false;
      if (filters.energy !== 'all' && t.energy !== filters.energy) return false;
      if (filters.effort === 'quick' && t.estimateMinutes > 30) return false;
      if (filters.effort === 'medium' && (t.estimateMinutes <= 30 || t.estimateMinutes > 60)) return false;
      if (filters.effort === 'long' && t.estimateMinutes <= 60) return false;
      if (filters.due === 'overdue' && (!t.dueDateKey || t.dueDateKey >= todayKey)) return false;
      if (filters.due === 'today' && t.dueDateKey !== todayKey) return false;
      if (filters.due === 'upcoming' && (!t.dueDateKey || t.dueDateKey <= todayKey)) return false;
      if (filters.due === 'none' && t.dueDateKey) return false;
      return true;
    });
  }, [searching, outlines, deferredQuery, filters, picking, plannedDays, todayKey]);

  const row = (task: Task, place?: string) => (
    <TaskRow
      key={task.id}
      task={task}
      place={place}
      day={picking ? dayKey : (laterDay(task) ?? todayKey)}
      todayKey={todayKey}
      today={isOn(task, picking ? dayKey : (laterDay(task) ?? todayKey))}
      picking={picking}
      onAdd={() => onAdd(task)}
      onTakeOff={() => actions.unscheduleTask(task.id, laterDay(task) ?? todayKey)}
      onOpen={onOpen ? () => onOpen(task.id) : undefined}
      onToggle={picking ? undefined : () => actions.setTaskDone(task.id, task.status !== 'done')}
    />
  );

  const createFromQuery = () => {
    const parsed = parseQuickTask(query, state.goals);
    const task = actions.addTask({
      title: parsed.title,
      estimateMinutes: parsed.estimateMinutes,
      goalId: parsed.goalId,
      energy: parsed.energy,
      dueDateKey: parsed.dueDateKey,
      tags: parsed.tags,
    });
    onAdd(task);
    setQuery('');
  };

  const nothingAtAll = outlines.courses.length === 0 && outlines.own.length === 0;
  const own = picking ? outlines.own.filter(isOpen) : outlines.own;

  return (
    <div>
      <div className="flex gap-2">
        <input
          type="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setLimit(PAGE);
          }}
          placeholder={picking ? 'Search, or type a new task' : area === 'chess' ? 'Search chess tasks' : 'Search every course and task'}
          aria-label="Search all tasks"
          className="dash-input min-w-0 flex-1"
        />
        {!picking && (
          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            aria-expanded={showFilters}
            className="dash-secondary shrink-0 gap-2"
          >
            <SlidersHorizontal className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
            Filters
          </button>
        )}
      </div>

      {showFilters && (
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
          {FILTER_OPTIONS.map(({ key, label, options }) => (
            <FilterSelect key={key} label={label} value={filters[key]} options={options} onChange={(v) => { setFilters((f) => ({ ...f, [key]: v })); setLimit(PAGE); }} />
          ))}
          <FilterSelect
            label="Filter by goal"
            value={filters.goal}
            options={[['all', 'All goals'], ...state.goals.map((g): [string, string] => [g.id, `#${g.shortTag}`])]}
            onChange={(v) => { setFilters((f) => ({ ...f, goal: v })); setLimit(PAGE); }}
          />
        </div>
      )}

      <p role="status" className={searching ? 'mt-3 text-[13px] text-muted' : 'sr-only'}>
        {searching &&
          (hits.length === 0 ? 'Nothing matches that. Try fewer words.' : `${hits.length} ${hits.length === 1 ? 'task' : 'tasks'} found`)}
      </p>

      {picking && query.trim() !== '' && (
        <button type="button" onClick={createFromQuery} className="dash-tile mt-2">
          <Plus className="h-4 w-4 shrink-0 text-muted" strokeWidth={1.6} aria-hidden="true" />
          <span className="min-w-0 truncate">
            Add “{parseQuickTask(query, state.goals).title}” as a new task
          </span>
        </button>
      )}

      {searching ? (
        <>
          <ul className="mt-2 divide-y divide-[rgba(243,236,228,0.08)]">
            {hits
              .slice(0, limit)
              .map(({ task, course, section }) =>
                row(task, course ? `${course.name}, ${section?.title ?? ''}` : 'My own tasks'),
              )}
          </ul>
          {hits.length > limit && <MoreButton left={hits.length - limit} onClick={() => setLimit((n) => n + PAGE)} />}
        </>
      ) : nothingAtAll ? (
        empty
      ) : (
        <div className="mt-4 hairline-t">
          {outlines.courses.map((outline) => {
            const open = openCourses[outline.course.id] ?? false;
            return (
              <CourseGroup
                key={outline.course.id}
                outline={outline}
                open={open}
                manage={!picking}
                scrollTo={outline.course.id === initialCourseId}
                onToggle={() => setOpenCourses((prev) => ({ ...prev, [outline.course.id]: !open }))}
                onDelete={() => setDeleting(outline)}
                renderTask={(t) => row(t)}
              />
            );
          })}
          {area !== 'chess' && <Group
            title="My own tasks"
            done={picking ? undefined : own.filter((t) => t.status === 'done').length}
            total={own.length}
            open={openCourses[''] ?? own.length > 0}
            onToggle={() => setOpenCourses((prev) => ({ ...prev, '': !(prev[''] ?? own.length > 0) }))}
          >
            {own.length === 0 ? (
              <p className="py-3 text-sm text-muted">
                {picking ? 'Type a new task in the search box to add it.' : 'Tasks you add yourself show here.'}
              </p>
            ) : (
              <PagedTasks tasks={own} renderTask={(t) => row(t)} />
            )}
          </Group>}
        </div>
      )}

      <DashDialog open={deleting !== null} onOpenChange={(o) => !o && setDeleting(null)} title="Delete this course?">
        {deleting && (
          <div>
            <p className="text-sm leading-relaxed text-muted">
              This removes <span className="text-text">{deleting.course.name}</span> and its {deleting.total} tasks,
              including {deleting.done} you’ve finished, and takes them off every day.
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => {
                  actions.deleteCourse(deleting.course.id);
                  setDeleting(null);
                }}
                className="dash-primary"
              >
                Delete course
              </button>
              <button type="button" onClick={() => setDeleting(null)} className="dash-secondary">
                Keep it
              </button>
            </div>
          </div>
        )}
      </DashDialog>
    </div>
  );
}

function FilterSelect({ label, value, options, onChange }: { label: string; value: string; options: Array<[string, string]>; onChange: (value: string) => void }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={label} className="dash-input">
      {options.map(([v, text]) => (
        <option key={v} value={v}>{text}</option>
      ))}
    </select>
  );
}

function MoreButton({ left, onClick }: { left: number; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="dash-secondary my-2 w-full">
      Show {Math.min(PAGE, left)} more of {left}
    </button>
  );
}

function PagedTasks({ tasks, renderTask }: { tasks: Task[]; renderTask: (task: Task) => ReactNode }) {
  const [limit, setLimit] = useState(PAGE);
  return (
    <>
      <ul className="divide-y divide-[rgba(243,236,228,0.08)]">{tasks.slice(0, limit).map(renderTask)}</ul>
      {tasks.length > limit && <MoreButton left={tasks.length - limit} onClick={() => setLimit((n) => n + PAGE)} />}
    </>
  );
}

/** A heading that opens. Its contents aren't rendered until it does. */
function Group({
  title, done, total, open, onToggle, nested = false, children,
}: {
  title: string; done?: number; total: number; open: boolean; onToggle: () => void; nested?: boolean; children: ReactNode;
}) {
  const Heading = nested ? 'h3' : 'h2';
  return (
    <section aria-label={title} className={nested ? '' : 'hairline-b'}>
      <Heading>
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          className={`flex w-full items-center gap-3 text-left text-text ${nested ? 'min-h-[44px] text-sm' : 'min-h-[56px] text-base'}`}
        >
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-muted transition-transform ${open ? '' : '-rotate-90'}`}
            strokeWidth={1.5}
            aria-hidden="true"
          />
          <span className="min-w-0 flex-1 py-2 leading-snug">{title}</span>
          <span className="shrink-0 font-num text-[13px] text-muted">
            {done === undefined ? total : `${done}/${total}`}
          </span>
        </button>
      </Heading>
      {open && <div className="pb-3 pl-4 sm:pl-7">{children}</div>}
    </section>
  );
}

function CourseGroup({
  outline, open, manage, scrollTo, onToggle, onDelete, renderTask,
}: {
  outline: CourseOutline; open: boolean; manage: boolean; scrollTo: boolean; onToggle: () => void; onDelete: () => void; renderTask: (task: Task) => ReactNode;
}) {
  const { course, sections, done, total } = outline;
  /** Sections you opened or closed by hand. Otherwise only the one you've reached is open. */
  const [chosen, setChosen] = useState<Record<string, boolean>>({});
  const current = sections.find((s) => s.done < s.tasks.length)?.section.id;
  const original = libraryUrl(course.sourceFile);
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (scrollTo) top.current?.scrollIntoView({ block: 'start' });
  }, [scrollTo]);

  return (
    <div ref={top} className="scroll-mt-4">
    <Group title={course.name} done={done} total={total} open={open} onToggle={onToggle}>
      {manage && (
        <div className="flex flex-wrap items-center gap-x-5 pb-1 text-sm">
          {original && <SourceLink href={original}>Original</SourceLink>}
          {course.driveUrl && <SourceLink href={course.driveUrl}>Drive file</SourceLink>}
          <button
            type="button"
            onClick={onDelete}
            className="inline-flex min-h-[44px] items-center gap-1.5 text-muted hover:text-text"
          >
            <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
            Delete course
          </button>
        </div>
      )}
      {manage && course.notes && <p className="max-w-3xl pb-3 text-[13px] leading-relaxed text-muted">{course.notes}</p>}
      {sections.map((s) => {
        const isShown = chosen[s.section.id] ?? s.section.id === current;
        const tasks = manage ? s.tasks : s.tasks.filter(isOpen);
        return (
          <Group
            key={s.section.id}
            nested
            title={s.section.title}
            done={s.done}
            total={s.tasks.length}
            open={isShown}
            onToggle={() => setChosen((prev) => ({ ...prev, [s.section.id]: !isShown }))}
          >
            {tasks.length === 0 ? (
              <p className="py-2 text-sm text-muted">{s.tasks.length === 0 ? 'No tasks here yet.' : 'All finished.'}</p>
            ) : (
              <PagedTasks tasks={tasks} renderTask={renderTask} />
            )}
            {manage && <AddToSection outline={outline} section={s} />}
          </Group>
        );
      })}
    </Group>
    </div>
  );
}

function SourceLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="dash-inline-link inline-flex min-h-[44px] items-center gap-1">
      {children}
      <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
    </a>
  );
}

function AddToSection({ outline, section }: { outline: CourseOutline; section: SectionOutline }) {
  const { state, actions } = useSecondBrain();
  const [text, setText] = useState<string | null>(null);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!text?.trim()) return;
    const parsed = parseQuickTask(text, state.goals);
    actions.addTask({
      title: parsed.title,
      estimateMinutes: parsed.estimateMinutes,
      energy: parsed.energy,
      dueDateKey: parsed.dueDateKey,
      tags: parsed.tags,
      goalId: parsed.goalId ?? outline.course.goalId,
      courseId: outline.course.id,
      sectionId: section.section.id,
      courseOrder: Math.max(-1, ...section.tasks.map((t) => t.courseOrder ?? -1)) + 1,
    });
    setText('');
  };

  if (text === null) {
    return (
      <button type="button" onClick={() => setText('')} className="inline-flex min-h-[44px] items-center gap-1.5 text-[13px] text-muted hover:text-text">
        <Plus className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
        Add a task here
      </button>
    );
  }
  return (
    <form onSubmit={submit} className="mt-1 flex gap-2">
      <input
        autoFocus
        value={text}
        onChange={(e) => setText(e.target.value)}
        aria-label={`New task in ${section.section.title}`}
        placeholder="Revise backpropagation 45m"
        className="dash-input min-w-0 flex-1"
      />
      <button type="submit" className="dash-primary shrink-0">Add</button>
      <button type="button" onClick={() => setText(null)} className="dash-secondary shrink-0">Close</button>
    </form>
  );
}

function TaskRow({
  task, place, day, todayKey, today, picking, onAdd, onTakeOff, onOpen, onToggle,
}: {
  task: Task; place?: string; day: string; todayKey: string; today: boolean; picking: boolean; onAdd: () => void; onTakeOff: () => void; onOpen?: () => void; onToggle?: () => void;
}) {
  const done = task.status === 'done';
  const long = isLongTask(task);
  const time = `${formatMinutesCompact(task.estimateMinutes)}${task.estimated ? ' est.' : ''}`;
  const details = [
    long ? `${time}, in ${minutesForDay(task)}m sessions` : time,
    task.difficulty,
    task.dueDateKey && `due ${shortDay(task.dueDateKey)}`,
    place ?? task.topic,
  ].filter(Boolean);
  const title = (
    <>
      <span className={`block text-sm leading-snug ${done ? 'text-muted line-through' : 'text-text'}`}>{task.title}</span>
      <span className="mt-0.5 block text-[12px] leading-snug text-muted">{details.join(' · ')}</span>
    </>
  );

  return (
    <li data-testid="task-row" className="flex items-center gap-1">
      {onToggle && (
        <button
          type="button"
          role="checkbox"
          aria-checked={done}
          aria-label={`${task.title}, finished`}
          onClick={onToggle}
          className="-ml-3 flex h-11 w-11 shrink-0 items-center justify-center"
        >
          <span className="dash-check" data-done={done}>
            <Check className="h-3.5 w-3.5" strokeWidth={2.4} />
          </span>
        </button>
      )}
      {onOpen ? (
        <button type="button" onClick={onOpen} className="min-h-[44px] min-w-0 flex-1 break-words py-2.5 text-left hover:opacity-80">
          {title}
        </button>
      ) : (
        <div className="min-w-0 flex-1 break-words py-2.5">{title}</div>
      )}
      {today && picking ? (
        <span className="flex min-h-[44px] shrink-0 items-center gap-1.5 px-2 text-[13px] text-muted">
          <Check className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
          Added
        </span>
      ) : (
        !done && (
          <button
            type="button"
            onClick={today ? onTakeOff : onAdd}
            aria-label={`${today ? 'Take' : 'Add'} ${task.title} ${today ? 'off' : 'to'} ${day === todayKey ? 'today' : shortDay(day)}`}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-md px-2 text-[13px] text-text hover:bg-surface"
          >
            {today ? (
              <Check className="h-4 w-4 text-muted" strokeWidth={2} aria-hidden="true" />
            ) : (
              <Plus className="h-4 w-4 text-muted" strokeWidth={1.6} aria-hidden="true" />
            )}
            {picking ? 'Add' : !today ? 'Weekly planner' : day === todayKey ? 'In planner' : shortDay(day)}
          </button>
        )
      )}
    </li>
  );
}
