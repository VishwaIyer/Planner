'use client';

import { Bot, Clapperboard, Code2, Crown, GraduationCap, NotebookText, Pencil } from 'lucide-react';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { getNextRoadmapSteps, getRoadmapProgress } from '@/lib/domain/dayPlan';
import { getDueChessMistakes } from '@/lib/domain/recall';
import { CourseTrackSchema, type ContentStage, type CourseTrack } from '@/lib/schemas';
import { useNotion } from '@/lib/store/useNotion';
import { useSecondBrain } from '@/lib/store/useSecondBrain';
import { notionProblem } from './FeedCards';
import { DashDialog, EditLinksButton, LinkTile, normalizeUrl } from './links';
import { EmptyNote, Panel } from './Panel';

function useLinks(ids: string[]) {
  const { state } = useSecondBrain();
  return ids.flatMap((id) => state.quickLinks.filter((l) => l.id === id));
}

// ---------------------------------------------------------------- Courses

export function CoursesCard({ className }: { className?: string }) {
  const { state } = useSecondBrain();
  const [editing, setEditing] = useState(false);

  return (
    <Panel
      title="Courses"
      icon={GraduationCap}
      className={className}
      action={
        <button
          type="button"
          onClick={() => setEditing(true)}
          aria-label="Edit courses"
          className="dash-icon-button"
        >
          <Pencil className="h-3.5 w-3.5" strokeWidth={1.5} />
        </button>
      }
    >
      <ul className="divide-y divide-[rgba(243,236,228,0.08)]">
        {state.courseTracks.map((track) => (
          <li key={track.id}>
            <a
              href={track.courseUrl || track.url}
              target="_blank"
              rel="noopener noreferrer"
              className="group block py-2.5"
            >
              <span className="flex min-h-[24px] items-baseline justify-between gap-3 text-sm">
                <span className="shrink-0 text-text group-hover:underline group-hover:underline-offset-4">
                  {track.platform}
                </span>
                <span className="truncate text-[13px] text-muted">
                  {track.currentCourse}
                  {track.currentCourse && <span className="font-num"> · {track.progress}%</span>}
                </span>
              </span>
              {track.currentCourse && (
                <span aria-hidden="true" className="dash-track mt-1.5">
                  <span style={{ transform: `scaleX(${track.progress / 100})` }} />
                </span>
              )}
            </a>
          </li>
        ))}
      </ul>
      <DashDialog open={editing} onOpenChange={setEditing} title="Edit courses">
        <CoursesForm tracks={state.courseTracks} onDone={() => setEditing(false)} />
      </DashDialog>
    </Panel>
  );
}

function CoursesForm({ tracks, onDone }: { tracks: CourseTrack[]; onDone: () => void }) {
  const { actions } = useSecondBrain();
  const [selectedId, setSelectedId] = useState(tracks[0]?.id ?? '');
  const track = tracks.find((t) => t.id === selectedId);
  const [error, setError] = useState<string | null>(null);

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!track) return;
    const form = new FormData(e.currentTarget);
    const parsed = CourseTrackSchema.safeParse({
      ...track,
      url: normalizeUrl(String(form.get('url') ?? '')),
      currentCourse: String(form.get('course') ?? '').trim(),
      courseUrl: normalizeUrl(String(form.get('courseUrl') ?? '')),
      progress: Math.round(Number(form.get('progress')) || 0),
    });
    if (!parsed.success) {
      setError('Check the links, and keep progress between 0 and 100.');
      return;
    }
    actions.upsertCourseTrack(parsed.data);
    onDone();
  };

  return (
    <div className="space-y-4">
      <label className="block space-y-1.5 text-sm text-muted">
        <span>Platform</span>
        <select value={selectedId} onChange={(e) => setSelectedId(e.target.value)} className="dash-input">
          {tracks.map((t) => (
            <option key={t.id} value={t.id}>
              {t.platform}
            </option>
          ))}
        </select>
      </label>
      {track && (
        <form key={track.id} onSubmit={submit} className="space-y-4">
          <label className="block space-y-1.5 text-sm text-muted">
            <span>Current course</span>
            <input name="course" defaultValue={track.currentCourse} className="dash-input" />
          </label>
          <label className="block space-y-1.5 text-sm text-muted">
            <span>Course link</span>
            <input name="courseUrl" inputMode="url" defaultValue={track.courseUrl} className="dash-input" />
          </label>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_120px]">
            <label className="block space-y-1.5 text-sm text-muted">
              <span>Platform link</span>
              <input name="url" inputMode="url" defaultValue={track.url} className="dash-input" />
            </label>
            <label className="block space-y-1.5 text-sm text-muted">
              <span>Progress %</span>
              <input
                name="progress"
                type="number"
                min={0}
                max={100}
                defaultValue={track.progress}
                className="dash-input font-num"
              />
            </label>
          </div>
          {error && (
            <p role="alert" className="text-sm text-ember">
              {error}
            </p>
          )}
          <button type="submit" className="dash-primary">
            Save course
          </button>
        </form>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- Content studio

const STAGES: Array<{ value: ContentStage; label: string }> = [
  { value: 'idea', label: 'Ideas' },
  { value: 'script', label: 'Script' },
  { value: 'shoot', label: 'Shoot' },
  { value: 'edit', label: 'Edit' },
  { value: 'scheduled', label: 'Scheduled' },
  { value: 'published', label: 'Published' },
];

export function ContentCard({ className }: { className?: string }) {
  const { state } = useSecondBrain();
  const own = state.quickLinks.filter((l) => l.group === 'content');
  const helpers = useLinks(['ql-claude', 'ql-gemini', 'ql-muse']);
  const links = [...own, ...helpers];

  return (
    <Panel
      title="Content studio"
      icon={Clapperboard}
      href="/content"
      className={className}
      action={<EditLinksButton links={links} title="Content studio" />}
    >
      <div className="grid grid-cols-2 gap-2">
        {links.map((link) => (
          <LinkTile key={link.id} link={link} />
        ))}
      </div>
      <div className="mt-auto pt-4">
        {state.contentItems.length === 0 ? (
          <p className="text-[13px] text-muted">
            No content in your pipeline yet.{' '}
            <Link href="/content" className="dash-inline-link">
              Add an idea
            </Link>
          </p>
        ) : (
          <dl className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-muted">
            {STAGES.map((s) => {
              const count = state.contentItems.filter((c) => c.stage === s.value).length;
              return count > 0 ? (
                <div key={s.value} className="flex gap-1.5">
                  <dt>{s.label}</dt>
                  <dd className="font-num text-text">{count}</dd>
                </div>
              ) : null;
            })}
          </dl>
        )}
      </div>
    </Panel>
  );
}

// ---------------------------------------------------------------- Claude + Duet

export function AssistantCard({ className }: { className?: string }) {
  const { state } = useSecondBrain();
  const links = useLinks(['ql-claude', 'ql-claude-duet']);
  const waiting = state.agentMissions.filter((m) => m.stage !== 'reviewed');

  return (
    <Panel
      title="Claude and Duet"
      icon={Bot}
      href="/agents"
      className={className}
      action={<EditLinksButton links={links} title="Claude and Duet" />}
    >
      <div className="grid grid-cols-2 gap-2">
        {links.map((link) => (
          <LinkTile key={link.id} link={link} />
        ))}
      </div>
      {waiting.length === 0 ? (
        <EmptyNote
          action={
            <Link href="/agents" className="dash-secondary">
              Start a mission
            </Link>
          }
        >
          Work you hand to an assistant waits here until you&apos;ve reviewed the reply.
        </EmptyNote>
      ) : (
        <ul className="mt-3 divide-y divide-[rgba(243,236,228,0.08)]">
          {waiting.slice(0, 5).map((m) => (
            <li key={m.id} className="flex items-baseline justify-between gap-3 py-2.5 text-sm">
              <span className="truncate text-text">{m.title}</span>
              <span className={`shrink-0 text-[13px] ${m.stage === 'reply_in' ? 'text-ember' : 'text-muted'}`}>
                {m.stage === 'ready' ? 'Ready to send' : m.stage === 'sent' ? 'Sent' : 'Review reply'}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

// ---------------------------------------------------------------- Chess

export function ChessCard({ todayKey, className }: { todayKey: string; className?: string }) {
  const { state } = useSecondBrain();
  const due = getDueChessMistakes(state.chessMistakes, todayKey).length;
  const latest = [...state.chessRatings].sort((a, b) => b.dateKey.localeCompare(a.dateKey))[0];

  return (
    <Panel title="Chess" icon={Crown} href="/chess" className={className}>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {state.chessLinks.map((link) => (
          <a
            key={link.id}
            href={link.url}
            target="_blank"
            rel="noopener noreferrer"
            className="dash-tile text-text"
          >
            <span className="truncate">{link.label}</span>
          </a>
        ))}
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-4">
        <div>
          <dt className="text-[13px] text-muted">Puzzles due today</dt>
          <dd className={`font-title-display mt-1 text-3xl font-num ${due > 0 ? 'text-ember' : 'text-text'}`}>
            {due}
          </dd>
        </div>
        <div>
          <dt className="text-[13px] text-muted">
            {latest ? `Latest ${latest.timeControl} rating` : 'Latest rating'}
          </dt>
          <dd className="mt-1">
            {latest ? (
              <span className="font-title-display text-3xl font-num">{latest.rating}</span>
            ) : (
              <Link href="/chess" className="dash-inline-link text-sm">
                Add your rating
              </Link>
            )}
          </dd>
        </div>
      </dl>
    </Panel>
  );
}

// ---------------------------------------------------------------- Notion library

export function NotionCard({ className }: { className?: string }) {
  const { state } = useSecondBrain();
  const links = state.quickLinks.filter((l) => l.group === 'notion');
  const { status, data } = useNotion();
  const groups = [
    { name: 'Papers', items: data?.papers ?? [] },
    { name: 'Projects', items: data?.projects ?? [] },
    { name: 'Notes', items: data?.notes ?? [] },
  ];
  const problem = notionProblem(status);
  return (
    <Panel
      title="Papers, projects and notes"
      icon={NotebookText}
      href="/papers"
      className={className}
      action={<EditLinksButton links={links} title="Notion library" />}
    >
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {links.map((link) => (
          <LinkTile key={link.id} link={link} />
        ))}
      </div>
      {groups.every((g) => g.items.length === 0) ? (
        status !== 'loading' && (
          <EmptyNote
            action={
              problem && (
                <Link href="/settings#connections" className="dash-secondary">
                  See connections
                </Link>
              )
            }
          >
            {problem ? `${problem} ` : ''}The latest pages from each Notion database are listed here.
          </EmptyNote>
        )
      ) : (
        <>
          <div className="mt-4 grid grid-cols-1 gap-x-5 gap-y-4 sm:grid-cols-3">
            {groups.map((g) => (
              <div key={g.name} className="min-w-0">
                <h3 className="text-sm text-text">{g.name}</h3>
                {g.items.length === 0 ? (
                  <p className="mt-2 text-[13px] text-muted">Nothing here yet.</p>
                ) : (
                  <ul className="mt-1 divide-y divide-[rgba(243,236,228,0.08)]">
                    {g.items.map((item) => (
                      <li key={item.id}>
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex min-h-[44px] flex-col justify-center py-2 hover:underline hover:underline-offset-4"
                        >
                          <span className="truncate text-sm text-text">{item.title}</span>
                          {item.detail && <span className="truncate text-[13px] text-muted">{item.detail}</span>}
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
          {problem && <p className="mt-3 text-[13px] text-muted">{problem} Showing the last copy.</p>}
        </>
      )}
    </Panel>
  );
}

// ---------------------------------------------------------------- takeUforward

export function CodingCard({ className }: { className?: string }) {
  const { state } = useSecondBrain();
  const links = state.quickLinks.filter((l) => l.group === 'coding');
  const roadmaps = state.roadmaps.filter((r) => r.category === 'tuf' || r.category === 'dsa');

  return (
    <Panel
      title="takeUforward"
      icon={Code2}
      href="/roadmaps"
      className={className}
      action={<EditLinksButton links={links} title="takeUforward" />}
    >
      <div className="grid grid-cols-1 gap-2">
        {links.map((link) => (
          <LinkTile key={link.id} link={link} />
        ))}
      </div>
      {roadmaps.length === 0 ? (
        <EmptyNote
          action={
            <Link href="/roadmaps" className="dash-secondary">
              Open roadmaps
            </Link>
          }
        >
          Your next problem and progress show here once a DSA roadmap is imported.
        </EmptyNote>
      ) : (
        <ul className="mt-4 space-y-3">
          {roadmaps.map((rm) => {
            const { done, total } = getRoadmapProgress(rm);
            const next = getNextRoadmapSteps(rm, new Set(), 1)[0];
            return (
              <li key={rm.id} className="text-sm">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="truncate text-text">{rm.name}</span>
                  <span className="shrink-0 font-num text-[13px] text-muted">
                    {done}/{total}
                  </span>
                </div>
                <div aria-hidden="true" className="dash-track mt-2">
                  <span style={{ transform: `scaleX(${total ? done / total : 0})` }} />
                </div>
                {next && <p className="mt-2 truncate text-[13px] text-muted">Next: {next.step.title}</p>}
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}
