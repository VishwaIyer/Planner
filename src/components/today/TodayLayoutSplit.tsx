'use client';

import { Check, Info } from 'lucide-react';
import { useState } from 'react';
import { formatMinutesCompact } from '@/lib/domain/time';
import { PHASE1_FIXED_POINTS } from '@/lib/phase1/sampleData';
import { FocusTimer } from './FocusTimer';
import { Horizon } from './Horizon';
import type { TodayLayoutProps } from './TodayLayoutStage';

/**
 * Layout B — "Director's Desk"
 * Editorial asymmetric split: full-bleed Horizon stage header on top,
 * numbered flexible block sequence on the left, sticky Focus Stage & capacity rail on the right.
 */
export function TodayLayoutSplit({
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
  const fillPct = Math.min(100, (plannedMinutes / capacityMinutes) * 100);
  const slackMinutes = Math.max(0, capacityMinutes - plannedMinutes);

  return (
    <div className="mx-auto w-full max-w-6xl px-5 pb-14 pt-6 sm:px-8 lg:px-12 lg:pt-10">
      {/* Top stage header: sentence left, live Dublin clock right */}
      <header className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
        <div className="max-w-2xl">
          <p className="text-xs text-muted font-num">{dateCaption}</p>
          <h1 className="font-title-display mt-2.5 text-[clamp(2rem,4vw,3.15rem)] leading-[1.06] text-text">
            {sentence}
          </h1>
        </div>

        <div className="shrink-0 text-left md:text-right font-num">
          <div className="font-title-display text-3xl text-text sm:text-4xl">
            {dublinClock}
          </div>
          <p className="mt-1 text-xs text-muted">{dayOfYearLabel} · Dublin</p>
        </div>
      </header>

      {/* Signature element: Full-bleed Horizon divider */}
      <div className="mt-8">
        <Horizon
          now={now}
          focusedMinutesToday={focusedMinutesToday}
          capacityMinutes={capacityMinutes}
          activeTimerRunning={timerRunning}
        />
      </div>

      {/* Editorial 2-column split */}
      <div className="mt-10 grid grid-cols-1 gap-10 xl:grid-cols-[minmax(0,1fr)_340px] xl:gap-12">
        {/* Left: Numbered flexible sequence */}
        <section aria-labelledby="split-plan-heading">
          <div className="flex items-baseline justify-between hairline-b pb-3">
            <h2
              id="split-plan-heading"
              className="text-xs font-medium text-muted"
            >
              Today&apos;s sequence (flexible blocks)
            </h2>
            <span className="font-num text-xs text-muted">
              {blocks.filter((b) => b.done).length}/{blocks.length} done
            </span>
          </div>

          <ol className="divide-y divide-[rgba(243,236,228,0.08)]">
            {blocks.map((block, index) => {
              const isActive = block.id === activeBlockId;
              const showReason = openReasonId === block.id;
              return (
                <li
                  key={block.id}
                  className={`py-4 transition-colors duration-150 ${
                    isActive ? 'bg-surface/60 -mx-3 px-3 rounded-md' : ''
                  }`}
                >
                  <div className="flex items-start gap-3.5">
                    <span className="mt-2.5 w-6 shrink-0 font-num text-xs text-muted/70">
                      {String(index + 1).padStart(2, '0')}
                    </span>

                    <button
                      type="button"
                      onClick={() => onToggleDone(block.id)}
                      aria-label={block.done ? `Mark ${block.title} not done` : `Mark ${block.title} done`}
                      className={`mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-md border transition-colors duration-150 ${
                        block.done
                          ? 'border-ember-dim bg-ember-dim text-text'
                          : 'border-[rgba(243,236,228,0.18)] text-transparent hover:border-ember'
                      }`}
                    >
                      <Check className="h-4 w-4" strokeWidth={2.2} />
                    </button>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => onSelectActive(block.id)}
                          className={`text-left text-[15.5px] leading-snug transition-colors ${
                            block.done
                              ? 'text-muted line-through decoration-muted/50'
                              : isActive
                                ? 'text-text'
                                : 'text-text/90 hover:text-text'
                          }`}
                        >
                          {block.title}
                        </button>
                        <span className="shrink-0 font-num text-xs text-muted">
                          {block.estimateMinutes}m
                        </span>
                      </div>

                      <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted">
                        <span>{block.goalLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span>{block.energy}</span>
                        {block.isThreeThatMatter && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-ember">Key</span>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setOpenReasonId(showReason ? null : block.id)
                          }
                          aria-expanded={showReason}
                          className="inline-flex min-h-[28px] items-center gap-1 text-muted/80 hover:text-text"
                        >
                          <Info className="h-3 w-3" strokeWidth={1.5} />
                          <span>Why</span>
                        </button>
                      </div>

                      {showReason && (
                        <p className="mt-2 text-xs leading-relaxed text-muted">
                          {block.reason}
                        </p>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        </section>

        {/* Right: Sticky Focus Stage & Capacity Breakdown */}
        <aside className="space-y-8 xl:sticky xl:top-8 xl:self-start">
          {activeBlock && (
            <div className="rounded-md bg-surface p-6">
              <FocusTimer
                taskTitle={activeBlock.title}
                estimateMinutes={activeBlock.estimateMinutes}
                actualMinutes={activeBlock.actualMinutes}
                onLogMinutes={(mins) => onLogMinutes(activeBlock.id, mins)}
                onRunningChange={onTimerRunningChange}
              />
            </div>
          )}

          {/* Capacity readout */}
          <div className="hairline-t pt-5">
            <div className="flex items-baseline justify-between text-xs text-muted">
              <span>Capacity</span>
              <span className="font-num text-text">
                {formatMinutesCompact(plannedMinutes)} /{' '}
                {formatMinutesCompact(capacityMinutes)}
              </span>
            </div>
            <div
              className="mt-3 h-[3px] w-full overflow-hidden bg-[rgba(243,236,228,0.1)]"
              aria-hidden="true"
            >
              <div
                className="h-full bg-ember transition-[width] duration-300"
                style={{ width: `${fillPct}%` }}
              />
            </div>
            <div className="mt-3 flex justify-between text-xs text-muted font-num">
              <span>{formatMinutesCompact(focusedMinutesToday)} focused</span>
              <span>{formatMinutesCompact(slackMinutes)} slack</span>
            </div>
          </div>

          {/* Upcoming fixed points */}
          <div className="hairline-t pt-5">
            <h3 className="text-xs font-medium text-muted">Fixed points</h3>
            <ul className="mt-3 space-y-2.5 text-xs">
              {PHASE1_FIXED_POINTS.map((fp) => (
                <li
                  key={fp.label}
                  className="flex items-baseline justify-between gap-3"
                >
                  <span className="text-text/90">{fp.label}</span>
                  <span className="shrink-0 font-num text-muted">{fp.when}</span>
                </li>
              ))}
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}
