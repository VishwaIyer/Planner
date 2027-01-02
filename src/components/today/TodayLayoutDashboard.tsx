'use client';

import {
  ChessCard,
  CodingCard,
  CoursesCard,
  NotionCard,
} from '@/components/dashboard/LinkCards';
import { AccountCard } from '@/components/dashboard/ContentCards';
import { FocusCard } from '@/components/dashboard/FocusCard';
import { ConceptsCard, GyanCard } from '@/components/dashboard/FeedCards';
import {
  HabitsCard,
  LiveClock,
} from '@/components/dashboard/LifeCards';
import { LiveBackdrop } from '@/components/dashboard/LiveBackdrop';
import { FoodCard } from '@/components/dashboard/FoodCard';
import { GymCard } from '@/components/dashboard/GymCard';
import { PlannerCard } from '@/components/dashboard/PlannerCard';
import { computeDayScore } from '@/lib/domain/habits';
import { getDublinParts } from '@/lib/domain/time';
import { useSecondBrain } from '@/lib/store/useSecondBrain';
import { Horizon } from './Horizon';
import type { TodayLayoutProps } from './TodayLayoutStage';

const RING_LENGTH = 2 * Math.PI * 34;

function DayRing({ done, total }: { done: number; total: number }) {
  const ratio = total > 0 ? done / total : 0;
  // Before anything is finished this says what is ahead; it never shows a 0%.
  const heading = total === 0 ? 'Open' : done === 0 ? 'Ready' : `${Math.round(ratio * 100)}%`;
  const caption =
    total === 0 ? 'No plan yet' : done === 0 ? `${total} to do` : done === total ? 'All done' : `${done} of ${total} done`;
  return (
    <div className="flex items-center gap-3">
      <svg viewBox="0 0 80 80" className="h-16 w-16 -rotate-90" aria-hidden="true">
        <circle cx="40" cy="40" r="34" fill="none" stroke="rgba(243,236,228,0.16)" strokeWidth="5" />
        {ratio > 0 && (
          <circle
            cx="40"
            cy="40"
            r="34"
            fill="none"
            stroke="var(--ember)"
            strokeWidth="5"
            strokeLinecap="round"
            strokeDasharray={`${RING_LENGTH * ratio} ${RING_LENGTH}`}
          />
        )}
      </svg>
      <p data-testid="day-score" title="Today’s tasks and habits" className="text-[13px] leading-snug text-muted">
        <span className="font-title-display block font-num text-2xl text-text">
          {heading}
        </span>
        {caption}
      </p>
    </div>
  );
}

/** Layout C: the live card dashboard. The quiet sentence and Horizon stay at the top. */
export function TodayLayoutDashboard(props: TodayLayoutProps) {
  const { state } = useSecondBrain();
  const { now, blocks } = props;
  const todayKey = getDublinParts(now).dateKey;
  const score = computeDayScore(blocks, state.habits, state.habitLogs, todayKey);

  return (
    <div className="relative flex-1">
      <LiveBackdrop settings={state.settings} light={score.ratio} finished={score.done} />
      <div className="relative z-10 mx-auto w-full max-w-[1480px] px-4 pb-14 pt-6 sm:px-6 lg:px-8 lg:pt-8">
        {/* Between phone and desktop the day line has two rows, so the heading needs the extra height to stay below the sun. */}
        <div className="dash-hero flex min-h-[66svh] flex-col sm:min-h-[calc(66svh+76px)] justify-end gap-6 xl:min-h-[54svh] xl:justify-between">
        <header>
            <p className="font-title-wide text-[clamp(2.3rem,5.4vw,4.5rem)] leading-none text-text">
              {state.settings.dashboardHeading}
            </p>
            <h1 className="mt-4 text-lg text-text sm:text-xl">{props.sentence}</h1>
            <p className="mt-1 font-num text-[13px] text-muted">{props.dayOfYearLabel}</p>
        </header>

        <div className="dash-panel grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-3 px-4 py-3 xl:flex xl:gap-x-8">
        <LiveClock dateCaption={props.dateCaption} />
        <div className="xl:order-last">
          <DayRing done={score.done} total={score.total} />
        </div>
        <Horizon
          className="col-span-2 xl:flex-1"
          now={now}
          focusedMinutesToday={props.focusedMinutesToday}
          capacityMinutes={props.capacityMinutes}
          activeTimerRunning={props.timerRunning}
        />
        </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-12">
          <FocusCard
            className="xl:col-span-3"
            blocks={blocks}
            activeBlockId={props.activeBlockId}
            focusedMinutesToday={props.focusedMinutesToday}
            onSelectActive={props.onSelectActive}
            onLogMinutes={props.onLogMinutes}
            onTimerRunningChange={props.onTimerRunningChange}
          />
          <PlannerCard className="lg:row-span-2 xl:col-span-5 xl:row-span-1" layout={props} todayKey={todayKey} />
          <div className="flex min-w-0 flex-col gap-4 xl:col-span-4">
            <HabitsCard todayKey={todayKey} />
            <FoodCard className="flex-1" todayKey={todayKey} />
          </div>
          <GymCard className="lg:col-span-2 xl:col-span-7" todayKey={todayKey} />
          <ChessCard className="lg:col-span-2 xl:col-span-5" />
          <GyanCard className="lg:col-span-2 xl:col-span-6" todayKey={todayKey} />
          <ConceptsCard className="lg:col-span-2 xl:col-span-6" todayKey={todayKey} />
          <AccountCard account="vagabond" className="xl:col-span-4" />
          <AccountCard account="chess" className="xl:col-span-4" />
          <AccountCard account="vishi" className="lg:col-span-2 xl:col-span-4" />
          <CoursesCard className="xl:col-span-4 xl:row-span-2" />
          <CodingCard className="xl:col-span-8" />
          <NotionCard className="lg:col-span-2 xl:col-span-8" />
        </div>
      </div>
    </div>
  );
}
