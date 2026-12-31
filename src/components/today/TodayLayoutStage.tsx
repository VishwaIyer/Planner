'use client';

import { Check, Info } from 'lucide-react';
import { useState } from 'react';
import { formatMinutesCompact } from '@/lib/domain/time';
import type { SampleBlock } from '@/lib/phase1/sampleData';
import { FocusTimer } from './FocusTimer';
import { Horizon } from './Horizon';

export interface TodayLayoutProps {
  now: Date;
  sentence: string;
  dateCaption: string;
  dublinClock: string;
  dayOfYearLabel: string;
  blocks: SampleBlock[];
  capacityMinutes: number;
  plannedMinutes: number;
  focusedMinutesToday: number;
  activeBlockId: string;
  timerRunning: boolean;
  onSelectActive: (id: string) => void;
  onToggleDone: (id: string) => void;
  onLogMinutes: (id: string, addedMinutes: number) => void;
  onTimerRunningChange: (running: boolean) => void;
}

/**
 * Layout A — "Title Card"
 * Vertical, spacious, centered cinema layout. Huge type, full-width Horizon,
 * open hairline rows (zero card grid), inline quiet focus bar.
 */
export function TodayLayoutStage({
  now,
  sentence,
  dateCaption,
  dublinClock,
  dayOfYearLabel,
  blocks,
  capacityMinutes,
  plannedMinutes,
  focusedMinutesToday,
  activeBlockId,
  timerRunning,
  onSelectActive,
  onToggleDone,
  onLogMinutes,
  onTimerRunningChange,
}: TodayLayoutProps) {
  const [openReasonId, setOpenReasonId] = useState<string | null>(null);
  const activeBlock = blocks.find((b) => b.id === activeBlockId) ?? blocks[0];
  const threeBlocks = blocks.filter((b) => b.isThreeThatMatter);
  const restBlocks = blocks.filter((b) => !b.isThreeThatMatter);
  const fillPct = Math.min(100, (plannedMinutes / capacityMinutes) * 100);
  const slackMinutes = Math.max(0, capacityMinutes - plannedMinutes);

  return (
    <div className="mx-auto w-full max-w-4xl px-5 pb-14 pt-6 sm:px-8 lg:px-12 lg:pt-12">
      {/* Opening meta line — quiet, no pill badge */}
      <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs text-muted font-num">
        <span>{dateCaption}</span>
        <span>
          {dayOfYearLabel} · {dublinClock} Dublin
        </span>
      </div>

      {/* Film-title sentence */}
      <h1 className="font-title-wide mt-6 max-w-3xl text-[clamp(2.15rem,5.4vw,4.15rem)] leading-[1.04] text-text">
        {sentence}
      </h1>

      {/* Signature element: The Horizon */}
      <div className="mt-10 lg:mt-14">
        <Horizon
          now={now}
          focusedMinutesToday={focusedMinutesToday}
          capacityMinutes={capacityMinutes}
          activeTimerRunning={timerRunning}
        />
      </div>

      {/* Quiet capacity bar (planned vs available) */}
      <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3 text-xs text-muted font-num">
          <span>
            <strong className="font-normal text-text">
              {formatMinutesCompact(plannedMinutes)}
            </strong>{' '}
            planned of {formatMinutesCompact(capacityMinutes)}
          </span>
          <span aria-hidden="true">·</span>
          <span>{formatMinutesCompact(slackMinutes)} slack</span>
          <span aria-hidden="true">·</span>
          <span>{formatMinutesCompact(focusedMinutesToday)} focused</span>
        </div>
        <div
          className="h-[2px] w-full overflow-hidden bg-[rgba(243,236,228,0.1)] sm:w-48"
          aria-hidden="true"
        >
          <div
            className="h-full bg-ember-dim transition-[width] duration-300"
            style={{ width: `${fillPct}%` }}
          />
        </div>
      </div>

      {/* Active Focus Strip */}
      {activeBlock && (
        <div className="mt-10 hairline-t hairline-b py-5">
          <FocusTimer
            compact
            taskTitle={activeBlock.title}
            estimateMinutes={activeBlock.estimateMinutes}
            actualMinutes={activeBlock.actualMinutes}
            onLogMinutes={(mins) => onLogMinutes(activeBlock.id, mins)}
            onRunningChange={onTimerRunningChange}
          />
        </div>
      )}

      {/* Three that matter — open hairline list, larger type */}
      <section aria-labelledby="stage-three-heading" className="mt-12">
        <h2
          id="stage-three-heading"
          className="text-xs font-medium text-muted"
        >
          Three that matter
        </h2>

        <ul className="mt-3 divide-y divide-[rgba(243,236,228,0.09)] hairline-t hairline-b">
          {threeBlocks.map((block) => {
            const isActive = block.id === activeBlockId;
            const showReason = openReasonId === block.id;
            return (
              <li key={block.id} className="py-5">
                <div className="flex items-start gap-4">
                  <button
                    type="button"
                    onClick={() => onToggleDone(block.id)}
                    aria-label={block.done ? `Mark ${block.title} not done` : `Mark ${block.title} done`}
                    className={`mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-full border transition-colors duration-150 ${
                      block.done
                        ? 'border-ember-dim bg-ember-dim text-text'
                        : 'border-[rgba(243,236,228,0.2)] text-transparent hover:border-ember'
                    }`}
                  >
                    <Check className="h-4 w-4" strokeWidth={2.2} />
                  </button>

                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => onSelectActive(block.id)}
                      className={`text-left text-lg leading-snug transition-colors sm:text-[21px] ${
                        block.done
                          ? 'text-muted line-through decoration-muted/50'
                          : isActive
                            ? 'text-text'
                            : 'text-text/90 hover:text-text'
                      }`}
                    >
                      {block.title}
                    </button>

                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                      <span>{block.goalLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-num">{block.estimateMinutes}m</span>
                      <span aria-hidden="true">·</span>
                      <span>{block.energy}</span>
                      {isActive && !block.done && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-ember">Now</span>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setOpenReasonId(showReason ? null : block.id)
                        }
                        aria-expanded={showReason}
                        className="inline-flex min-h-[32px] items-center gap-1 text-muted/80 transition-colors hover:text-text"
                      >
                        <Info className="h-3 w-3" strokeWidth={1.5} />
                        <span>Why picked</span>
                      </button>
                    </div>

                    {showReason && (
                      <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted">
                        {block.reason}
                      </p>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {/* Also in today's scene — quieter list */}
      <section aria-labelledby="stage-rest-heading" className="mt-12">
        <h2
          id="stage-rest-heading"
          className="text-xs font-medium text-muted"
        >
          Later in the day
        </h2>

        <ul className="mt-3 divide-y divide-[rgba(243,236,228,0.07)]">
          {restBlocks.map((block) => {
            const isActive = block.id === activeBlockId;
            return (
              <li
                key={block.id}
                className="flex items-center justify-between gap-4 py-3.5"
              >
                <div className="flex min-w-0 items-center gap-3.5">
                  <button
                    type="button"
                    onClick={() => onToggleDone(block.id)}
                    aria-label={block.done ? `Mark ${block.title} not done` : `Mark ${block.title} done`}
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border transition-colors duration-150 ${
                      block.done
                        ? 'border-ember-dim bg-ember-dim text-text'
                        : 'border-[rgba(243,236,228,0.16)] text-transparent hover:border-text/40'
                    }`}
                  >
                    <Check className="h-3.5 w-3.5" strokeWidth={2} />
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectActive(block.id)}
                    className={`min-w-0 truncate text-left text-[15px] transition-colors ${
                      block.done
                        ? 'text-muted/70 line-through'
                        : isActive
                          ? 'text-text'
                          : 'text-text/85 hover:text-text'
                    }`}
                  >
                    {block.title}
                  </button>
                </div>

                <div className="hidden shrink-0 items-center gap-3 text-xs text-muted font-num sm:flex">
                  <span>{block.goalLabel}</span>
                  <span>{block.estimateMinutes}m</span>
                </div>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
