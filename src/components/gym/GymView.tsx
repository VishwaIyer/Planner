'use client';

import { useState } from 'react';
import { WorkoutsView } from '@/components/workouts/WorkoutsView';
import { shortDay } from '@/lib/domain/dayPlan';
import { getDublinParts } from '@/lib/domain/time';
import {
  dateOf,
  getDueTest,
  getPosition,
  getSchedule,
  mondayOf,
  phaseIndex,
  sessionLogKey,
  testDate,
  testKey,
  testLabel,
} from '@/lib/domain/trainingPlan';
import type { TrainingPlan } from '@/lib/schemas';
import { useSecondBrain } from '@/lib/store/useSecondBrain';
import { AdviceSections } from './Advice';
import { DayButtons } from './DayButtons';
import { HashTabs } from './HashTabs';
import { LoadPlanButton } from './LoadPlanButton';
import { SessionPanel } from './SessionPanel';

export function GymView() {
  const { state, hydrated } = useSecondBrain();
  if (!hydrated) return <div className="min-h-[100dvh] flex-1" aria-busy="true" />;
  const plan = state.trainingPlan;
  const todayKey = getDublinParts(new Date()).dateKey;

  if (!plan) {
    return (
      <>
        <div className="mx-auto w-full max-w-5xl px-5 pt-8 lg:px-10 lg:pt-12">
          <h1 className="font-title-display text-3xl text-text sm:text-4xl">Gym</h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted">
            Your training plan goes here, with each day’s session, your tests and your food. Load it, or build your own week below.
          </p>
          <div className="mt-4">
            <LoadPlanButton />
          </div>
        </div>
        <WorkoutsView embedded="below" />
      </>
    );
  }

  const { programme } = plan;
  return (
    <div className="mx-auto w-full max-w-4xl px-5 pb-16 pt-6 sm:px-8 lg:px-12 lg:pt-10">
      <h1 className="font-title-display text-3xl text-text sm:text-4xl">Gym</h1>
      <p className="mt-2 text-base text-text">{programme.title}</p>
      <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">{programme.intro}</p>
      <HashTabs
        label="Gym"
        tabs={[
          { id: 'week', label: 'This week', content: <WeekTab key={plan.startKey} plan={plan} todayKey={todayKey} /> },
          { id: 'run', label: 'Running build', content: <RunTab plan={plan} todayKey={todayKey} /> },
          { id: 'tests', label: 'Tests', content: <TestsTab plan={plan} todayKey={todayKey} /> },
          { id: 'guide', label: 'Guide', content: <AdviceSections sections={programme.guide} /> },
          { id: 'own', label: 'Add your own', content: <WorkoutsView embedded="inside" /> },
        ]}
      />
      <div className="mt-12 flex flex-wrap items-center gap-x-6 gap-y-3 hairline-t pt-5">
        {programme.sourceFile && (
          <a
            href={`/api/library/${encodeURIComponent(programme.sourceFile)}`}
            target="_blank"
            rel="noreferrer"
            className="dash-inline-link inline-flex min-h-[44px] items-center text-sm"
          >
            Open the original plan
          </a>
        )}
        <LoadPlanButton label="Load the plan again" className="dash-secondary" />
      </div>
    </div>
  );
}

function WeekTab({ plan, todayKey }: { plan: TrainingPlan; todayKey: string }) {
  const { state, actions } = useSecondBrain();
  const { programme } = plan;
  const schedule = getSchedule(plan);
  const position = getPosition(plan, todayKey);
  const current = position.status === 'on' ? position.calendarWeek : null;
  const [picked, setPicked] = useState(current ?? (position.status === 'after' ? schedule.length : 1));
  const [weekday, setWeekday] = useState(position.status === 'on' ? position.weekday : 0);
  const calendarWeek = Math.min(picked, schedule.length);
  const week = schedule[calendarWeek - 1]!;
  const logged = new Set(state.fitnessLogs.map((l) => l.templateId));
  const training = programme.days.map((d, i) => ({ d, i })).filter(({ d }) => d.sessionType !== 'rest');
  const done = training.filter(({ i }) => logged.has(sessionLogKey(plan, calendarWeek, i))).length;
  const repeatsNext = schedule[calendarWeek] === week;

  const toggleRepeat = () =>
    actions.changeTrainingPlan((p) => {
      const at = p.repeatedWeeks.indexOf(week);
      return { ...p, repeatedWeeks: repeatsNext ? p.repeatedWeeks.filter((_, i) => i !== at) : [...p.repeatedWeeks, week] };
    });

  return (
    <div>
      <div role="group" aria-label="Choose a week" className="grid grid-cols-6 gap-1 sm:grid-cols-12">
        {schedule.map((w, i) => (
          <button
            key={i}
            type="button"
            aria-pressed={calendarWeek === i + 1}
            aria-label={`Week ${w}${schedule[i - 1] === w ? ', again' : ''}, from ${shortDay(dateOf(plan, i + 1, 0))}`}
            onClick={() => setPicked(i + 1)}
            className="dash-session font-num"
          >
            <span className={current === i + 1 ? 'text-ember' : ''}>{w}</span>
          </button>
        ))}
      </div>
      <div className="mt-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
        <div>
          <h2 className="font-title-display text-2xl text-text">
            Week {week}
            {programme.lighterWeeks.includes(week) && ', lighter'}
            {schedule[calendarWeek - 2] === week && ', again'}
          </h2>
          <p className="text-sm text-muted">
            {programme.phases[phaseIndex(programme, week)]!.name}. {shortDay(dateOf(plan, calendarWeek, 0))} to {shortDay(dateOf(plan, calendarWeek, 6))}
          </p>
        </div>
        <p className="font-num text-sm text-text">
          {done} of {training.length} sessions done
        </p>
      </div>
      <div className="mt-4">
        <DayButtons plan={plan} calendarWeek={calendarWeek} todayKey={todayKey} value={weekday} onChange={setWeekday} />
      </div>
      <div className="mt-4 hairline-t pt-4">
        <SessionPanel key={`${calendarWeek}-${weekday}`} plan={plan} calendarWeek={calendarWeek} weekday={weekday} todayKey={todayKey} open />
      </div>

      <div className="mt-10 flex flex-wrap items-end justify-between gap-5 hairline-t pt-5">
        {current === calendarWeek && (
          <div>
            <p className="max-w-sm text-sm leading-relaxed text-muted">
              {repeatsNext
                ? `You’ll do week ${week} again from ${shortDay(dateOf(plan, calendarWeek + 1, 0))}.`
                : 'Too hard to finish? Do this week again and every later week moves back by one.'}
            </p>
            <button type="button" onClick={toggleRepeat} className="dash-secondary mt-2">
              {repeatsNext ? 'Don’t repeat it' : 'Repeat this week'}
            </button>
          </div>
        )}
        <label className="space-y-1.5 text-sm text-muted">
          <span className="block">Start date, moved to its Monday</span>
          <input
            type="date"
            value={plan.startKey}
            onChange={(e) => {
              const picked = e.target.value;
              if (/^20\d\d-\d\d-\d\d$/.test(picked)) actions.changeTrainingPlan((p) => ({ ...p, startKey: mondayOf(picked) }));
            }}
            className="dash-input font-num"
          />
        </label>
      </div>
    </div>
  );
}

function RunTab({ plan, todayKey }: { plan: TrainingPlan; todayKey: string }) {
  const { run, lighterWeeks } = plan.programme;
  const position = getPosition(plan, todayKey);
  const now = position.status === 'on' ? position.week : null;
  const longest = Math.max(...run.minutes, 1);
  return (
    <section>
      <h2 className="font-title-display text-xl text-text">{run.title}</h2>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">{run.intro}</p>
      <ol className="mt-5 space-y-1.5">
        {run.minutes.map((minutes, i) => (
          <li key={i} className="grid grid-cols-[120px_1fr_60px] items-center gap-3 text-sm">
            <span className={now === i + 1 ? 'text-ember' : 'text-muted'}>
              Week {i + 1}
              {lighterWeeks.includes(i + 1) && ', lighter'}
            </span>
            <span aria-hidden="true" className="block h-5">
              <span
                className={`block h-full rounded-sm ${now === i + 1 ? 'bg-ember' : 'bg-muted/60'}`}
                style={{ width: `${(minutes / longest) * 100}%` }}
              />
            </span>
            <span className="text-right font-num text-text">{minutes} min</span>
          </li>
        ))}
      </ol>
      <p className="mt-5 max-w-2xl text-sm leading-relaxed text-muted">{run.note}</p>
    </section>
  );
}

function TestsTab({ plan, todayKey }: { plan: TrainingPlan; todayKey: string }) {
  const { tests } = plan.programme;
  const due = getDueTest(plan, todayKey);
  return (
    <section>
      <h2 className="font-title-display text-xl text-text">{tests.title}</h2>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">{tests.intro}</p>
      <ul className="mt-4 divide-y divide-[rgba(243,236,228,0.08)]">
        {tests.items.map((test) => (
          <li key={test.key} className="grid grid-cols-4 gap-x-3 gap-y-2 py-3 sm:grid-cols-[1.6fr_repeat(4,1fr)] sm:items-end">
            <span className="col-span-4 text-sm text-text sm:col-span-1 sm:pb-3">{test.label}</span>
            {tests.weeks.map((week, i) => (
              <label key={week} className="space-y-1 text-[12px] text-muted">
                <span className={`block ${i === due ? 'text-ember' : ''}`}>{testLabel(week)}</span>
                <TestInput
                  plan={plan}
                  id={testKey(test.key, i)}
                  label={`${test.label}, ${testLabel(week)}`}
                  placeholder={i === 0 && test.guess ? `about ${test.guess}` : ''}
                />
              </label>
            ))}
          </li>
        ))}
      </ul>
      <p className="mt-2 text-[13px] text-muted">
        {tests.weeks.map((w, i) => `${testLabel(w)}: ${shortDay(testDate(plan, i))}`).join('. ')}.
      </p>
      <p className="mt-4 max-w-2xl text-sm leading-relaxed text-muted">{tests.note}</p>
    </section>
  );
}

function TestInput({ plan, id, label, placeholder }: { plan: TrainingPlan; id: string; label: string; placeholder: string }) {
  const { actions } = useSecondBrain();
  const [draft, setDraft] = useState<string | null>(null);
  const save = (raw: string) => {
    setDraft(raw);
    const text = raw.trim().replace(',', '.');
    const value = Number(text);
    if (text !== '' && (!Number.isFinite(value) || value < 0)) return;
    actions.changeTrainingPlan((p) => {
      const results = { ...p.tests };
      if (text === '') delete results[id];
      else results[id] = value;
      return { ...p, tests: results };
    });
  };
  return (
    <input
      value={draft ?? plan.tests[id] ?? ''}
      onChange={(e) => save(e.target.value)}
      onBlur={() => setDraft(null)}
      inputMode="decimal"
      maxLength={8}
      aria-label={label}
      placeholder={placeholder}
      className="dash-input !px-2 font-num placeholder:text-[12px]"
    />
  );
}
