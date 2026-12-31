'use client';

import { ArrowLeftRight, Check, Info, RefreshCw, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { formatMinutesCompact } from '@/lib/domain/time';
import type { FixedPoint } from '@/lib/schemas';
import { FocusTimer } from './FocusTimer';
import { Horizon } from './Horizon';

export interface TodayBlockItem {
  taskId: string;
  title: string;
  goalLabel: string;
  goalId: string | null;
  estimateMinutes: number;
  actualMinutes: number;
  energy: 'deep' | 'light';
  isThreeThatMatter: boolean;
  reason: string;
  done: boolean;
  startTime: string;
  roadmapId: string | null;
}

export interface TodayLayoutProps {
  now: Date;
  sentence: string;
  dateCaption: string;
  dublinClock: string;
  dayOfYearLabel: string;
  blocks: TodayBlockItem[];
  fixedPoints: FixedPoint[];
  capacityMinutes: number;
  plannedMinutes: number;
  focusedMinutesToday: number;
  activeBlockId: string;
  timerRunning: boolean;
  isProposal: boolean;
  hasEligibleTasks: boolean;
  onSelectActive: (id: string) => void;
  onToggleDone: (id: string) => void;
  onLogMinutes: (id: string, addedMinutes: number) => void;
  onTimerRunningChange: (running: boolean) => void;
  onProposePlan: () => void;
  onApprovePlan: () => void;
  onSwapBlock: (taskId: string) => void;
  onRemoveBlock: (taskId: string) => void;
}

/**
 * Layout A — "Title Card"
 * Vertical, spacious, centered cinema layout. Wide light type, full-width Horizon,
 * open hairline rows, inline quiet focus bar.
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
  isProposal,
  hasEligibleTasks,
  onSelectActive,
  onToggleDone,
  onLogMinutes,
  onTimerRunningChange,
  onProposePlan,
  onApprovePlan,
  onSwapBlock,
  onRemoveBlock,
}: TodayLayoutProps) {
  const [openReasonId, setOpenReasonId] = useState<string | null>(null);
  const activeBlock = blocks.find((b) => b.taskId === activeBlockId) ?? blocks[0];
  const threeBlocks = blocks.filter((b) => b.isThreeThatMatter);
  const restBlocks = blocks.filter((b) => !b.isThreeThatMatter);
  const fillPct =
    capacityMinutes > 0 ? Math.min(100, (plannedMinutes / capacityMinutes) * 100) : 0;
  const slackMinutes = Math.max(0, capacityMinutes - plannedMinutes);

  return (
    <div className="mx-auto w-full max-w-4xl px-5 pb-14 pt-6 sm:px-8 lg:px-12 lg:pt-12">
      <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs text-muted font-num">
        <span>{dateCaption}</span>
        <span>
          {dayOfYearLabel} · {dublinClock} Dublin
        </span>
      </div>

      <h1 className="font-title-wide mt-6 max-w-3xl text-[clamp(2.15rem,5.4vw,4.15rem)] leading-[1.04] text-text">
        {sentence}
      </h1>

      <div className="mt-10 lg:mt-14">
        <Horizon
          now={now}
          focusedMinutesToday={focusedMinutesToday}
          capacityMinutes={capacityMinutes}
          activeTimerRunning={timerRunning}
        />
      </div>

      <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-3 text-xs text-muted font-num">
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

      {/* Proposal banner */}
      {isProposal && blocks.length > 0 && (
        <div className="mt-8 flex flex-wrap items-center justify-between gap-4 hairline-t hairline-b bg-surface/50 px-4 py-3.5">
          <div>
            <p className="text-sm text-text">
              <span className="text-ember">Proposal</span> · Nothing is final until you approve it.
            </p>
            <p className="mt-0.5 text-xs text-muted">
              Filled to ≤85% capacity, max two deep blocks in a row. Swap or remove any block below.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onProposePlan}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-[rgba(243,236,228,0.14)] px-3 text-xs text-muted hover:bg-surface hover:text-text"
            >
              <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.5} />
              <span>Re-propose</span>
            </button>
            <button
              type="button"
              onClick={onApprovePlan}
              className="inline-flex min-h-[44px] items-center rounded-md bg-ember px-4 text-sm font-medium text-ink hover:opacity-90"
            >
              Approve plan
            </button>
          </div>
        </div>
      )}

      {/* Empty state */}
      {blocks.length === 0 ? (
        <div className="mt-12 hairline-t pt-10">
          <p className="text-base text-text">Today&apos;s scene has no blocks planned yet.</p>
          <p className="mt-1.5 max-w-lg text-sm text-muted">
            {hasEligibleTasks
              ? 'Let the auto-planner propose a calm sequence from your task pool, capped at 85% of your capacity.'
              : 'Add tasks to your pool first, then let the auto-planner shape your day.'}
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            {hasEligibleTasks ? (
              <button
                type="button"
                onClick={onProposePlan}
                className="min-h-[44px] rounded-md bg-ember px-5 text-sm font-medium text-ink hover:opacity-90"
              >
                Propose today&apos;s plan
              </button>
            ) : (
              <Link
                href="/tasks"
                className="inline-flex min-h-[44px] items-center rounded-md bg-ember px-5 text-sm font-medium text-ink hover:opacity-90"
              >
                Go to Tasks
              </Link>
            )}
          </div>
        </div>
      ) : (
        <>
          {activeBlock && (
            <div className="mt-10 hairline-t hairline-b py-5">
              <FocusTimer
                compact
                taskTitle={activeBlock.title}
                estimateMinutes={activeBlock.estimateMinutes}
                actualMinutes={activeBlock.actualMinutes}
                onLogMinutes={(mins) => onLogMinutes(activeBlock.taskId, mins)}
                onRunningChange={onTimerRunningChange}
              />
            </div>
          )}

          {threeBlocks.length > 0 && (
            <section aria-labelledby="stage-three-heading" className="mt-12">
              <div className="flex items-baseline justify-between">
                <h2 id="stage-three-heading" className="text-xs font-medium text-muted">
                  Three that matter
                </h2>
                {!isProposal && hasEligibleTasks && (
                  <button
                    type="button"
                    onClick={onProposePlan}
                    className="min-h-[36px] text-xs text-muted hover:text-text"
                  >
                    Re-propose day
                  </button>
                )}
              </div>

              <ul className="mt-3 divide-y divide-[rgba(243,236,228,0.09)] hairline-t hairline-b">
                {threeBlocks.map((block) => {
                  const isActive = block.taskId === activeBlockId;
                  const showReason = openReasonId === block.taskId;
                  return (
                    <li key={block.taskId} className="py-5">
                      <div className="flex items-start gap-4">
                        <button
                          type="button"
                          onClick={() => onToggleDone(block.taskId)}
                          aria-label={
                            block.done
                              ? `Mark ${block.title} not done`
                              : `Mark ${block.title} done`
                          }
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
                            onClick={() => onSelectActive(block.taskId)}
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
                                setOpenReasonId(showReason ? null : block.taskId)
                              }
                              aria-expanded={showReason}
                              className="inline-flex min-h-[32px] items-center gap-1 text-muted/80 transition-colors hover:text-text"
                            >
                              <Info className="h-3 w-3" strokeWidth={1.5} />
                              <span>Why picked</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onSwapBlock(block.taskId)}
                              className="inline-flex min-h-[32px] items-center gap-1 text-muted/80 transition-colors hover:text-text"
                            >
                              <ArrowLeftRight className="h-3 w-3" strokeWidth={1.5} />
                              <span>Swap</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onRemoveBlock(block.taskId)}
                              aria-label={`Remove ${block.title} from today`}
                              className="inline-flex min-h-[32px] items-center gap-1 text-muted/80 transition-colors hover:text-text"
                            >
                              <Trash2 className="h-3 w-3" strokeWidth={1.5} />
                              <span>Remove</span>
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
          )}

          {restBlocks.length > 0 && (
            <section aria-labelledby="stage-rest-heading" className="mt-12">
              <h2 id="stage-rest-heading" className="text-xs font-medium text-muted">
                Later in the day
              </h2>

              <ul className="mt-3 divide-y divide-[rgba(243,236,228,0.07)]">
                {restBlocks.map((block) => {
                  const isActive = block.taskId === activeBlockId;
                  return (
                    <li
                      key={block.taskId}
                      className="flex items-center justify-between gap-4 py-3.5"
                    >
                      <div className="flex min-w-0 items-center gap-3.5">
                        <button
                          type="button"
                          onClick={() => onToggleDone(block.taskId)}
                          aria-label={
                            block.done
                              ? `Mark ${block.title} not done`
                              : `Mark ${block.title} done`
                          }
                          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border transition-colors duration-150 ${
                            block.done
                              ? 'border-ember-dim bg-ember-dim text-text'
                              : 'border-[rgba(243,236,228,0.16)] text-transparent hover:border-text/40'
                          }`}
                        >
                          <Check className="h-3.5 w-3.5" strokeWidth={2} />
                        </button>
                        <button
                          type="button"
                          onClick={() => onSelectActive(block.taskId)}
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

                      <div className="flex shrink-0 items-center gap-3 text-xs text-muted font-num">
                        <span className="hidden sm:inline">{block.goalLabel}</span>
                        <span>{block.estimateMinutes}m</span>
                        <button
                          type="button"
                          onClick={() => onSwapBlock(block.taskId)}
                          aria-label={`Swap ${block.title}`}
                          className="p-2 text-muted hover:text-text"
                        >
                          <ArrowLeftRight className="h-3.5 w-3.5" strokeWidth={1.5} />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
