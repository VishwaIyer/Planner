'use client';

import { Dumbbell } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { DayButtons } from '@/components/gym/DayButtons';
import { SessionPanel } from '@/components/gym/SessionPanel';
import { shortDay } from '@/lib/domain/dayPlan';
import { weekdayIndexOfDateKey } from '@/lib/domain/habits';
import { getDueTest, getPosition, testDate, testLabel, weekCount } from '@/lib/domain/trainingPlan';
import type { TrainingPlan } from '@/lib/schemas';
import { useSecondBrain } from '@/lib/store/useSecondBrain';
import { TrainingCard } from './LifeCards';
import { Panel } from './Panel';

/** Today's session from your training plan, or your own weekly sessions when there's no plan. */
export function GymCard({ todayKey, className }: { todayKey: string; className?: string }) {
  const { state } = useSecondBrain();
  if (!state.trainingPlan) return <TrainingCard todayKey={todayKey} className={className} />;
  return (
    <Panel title="Gym" icon={Dumbbell} href="/workouts" className={className}>
      <PlanToday key={todayKey} plan={state.trainingPlan} todayKey={todayKey} />
    </Panel>
  );
}

function PlanToday({ plan, todayKey }: { plan: TrainingPlan; todayKey: string }) {
  const { state } = useSecondBrain();
  const { programme } = plan;
  const position = getPosition(plan, todayKey);
  const [weekday, setWeekday] = useState(position.status === 'on' ? position.weekday : 0);
  const due = getDueTest(plan, todayKey);
  const calendarWeek = position.status === 'on' ? position.calendarWeek : 1;
  const own = state.workoutTemplates.filter((t) => t.weekday === weekdayIndexOfDateKey(todayKey));

  return (
    <>
      <p className="text-sm text-text">
        {position.status === 'before' && `Starts ${shortDay(plan.startKey)}. Week 1 looks like this.`}
        {position.status === 'on' && `Week ${position.week} of ${weekCount(programme)}${programme.lighterWeeks.includes(position.week) ? ', lighter' : ''}`}
        {position.status === 'after' && `All ${weekCount(programme)} weeks are finished.`}
        {position.status === 'on' && (
          <span className="text-muted">
            , up to {programme.run.minutes[position.week - 1]} min non-stop
          </span>
        )}
      </p>
      {due !== null && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 hairline-t py-2">
          <p className="text-sm text-text">
            {due === 0 ? 'Starting' : testLabel(programme.tests.weeks[due]!)} tests{' '}
            <span className="text-muted">{testDate(plan, due) < todayKey ? 'are still to do' : `are for ${shortDay(testDate(plan, due))}`}</span>
          </p>
          <Link href="/workouts#tests" className="dash-secondary">
            {due === 0 ? 'Do the starting tests' : 'Do the tests'}
          </Link>
        </div>
      )}
      {position.status === 'after' ? (
        <Link href="/workouts#tests" className="dash-secondary mt-3 self-start">
          Compare your tests
        </Link>
      ) : (
        <>
          <div className="mt-2">
            <DayButtons plan={plan} calendarWeek={calendarWeek} todayKey={todayKey} value={weekday} onChange={setWeekday} />
          </div>
          <div className="mt-3 hairline-t pt-3">
            <SessionPanel key={weekday} plan={plan} calendarWeek={calendarWeek} weekday={weekday} todayKey={todayKey} />
          </div>
        </>
      )}
      {own.length > 0 && (
        <p className="mt-3 hairline-t pt-3 text-[13px] text-muted">
          Your own sessions today: <span className="text-text">{own.map((t) => t.name).join(', ')}</span>
        </p>
      )}
    </>
  );
}
