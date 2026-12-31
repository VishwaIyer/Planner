'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  formatDublinClock,
  getDayOfYear,
  getDaysInYear,
  getDublinParts,
} from '@/lib/domain/time';
import { buildTodaySentence } from '@/lib/domain/todaySentence';
import {
  PHASE1_SAMPLE_BLOCKS,
  PHASE1_SAMPLE_CAPACITY_MINUTES,
  type SampleBlock,
} from '@/lib/phase1/sampleData';
import { TodayLayoutSplit } from './TodayLayoutSplit';
import { TodayLayoutStage } from './TodayLayoutStage';

type TodayVariant = 'stage' | 'split';

const LAYOUT_STORAGE_KEY = 'sb2027:today-layout';

export function TodayExperience() {
  const [variant, setVariant] = useState<TodayVariant>('stage');
  const [now, setNow] = useState<Date>(() => new Date());
  const [blocks, setBlocks] = useState<SampleBlock[]>(PHASE1_SAMPLE_BLOCKS);
  const [activeBlockId, setActiveBlockId] = useState<string>(
    PHASE1_SAMPLE_BLOCKS[0]?.id ?? '',
  );
  const [timerRunning, setTimerRunning] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(LAYOUT_STORAGE_KEY);
      if (saved === 'stage' || saved === 'split') setVariant(saved);
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 15_000);
    return () => window.clearInterval(id);
  }, []);

  const chooseVariant = (next: TodayVariant) => {
    setVariant(next);
    try {
      window.localStorage.setItem(LAYOUT_STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  };

  const parts = useMemo(() => getDublinParts(now), [now]);
  const dublinClock = useMemo(() => formatDublinClock(now), [now]);
  const dayOfYearLabel = useMemo(
    () => `Day ${getDayOfYear(now)} / ${getDaysInYear(parts.year)}`,
    [now, parts.year],
  );
  const dateCaption = `${parts.weekday}, ${parts.day} ${parts.monthLong} ${parts.year}`;

  const plannedMinutes = useMemo(
    () => blocks.reduce((sum, b) => sum + b.estimateMinutes, 0),
    [blocks],
  );
  const focusedMinutesToday = useMemo(
    () => blocks.reduce((sum, b) => sum + b.actualMinutes, 0),
    [blocks],
  );
  const completedCount = useMemo(
    () => blocks.filter((b) => b.done).length,
    [blocks],
  );
  const threeCount = useMemo(
    () => blocks.filter((b) => b.isThreeThatMatter && !b.done).length,
    [blocks],
  );

  const sentence = useMemo(
    () =>
      buildTodaySentence({
        weekday: parts.weekday,
        capacityMinutes: PHASE1_SAMPLE_CAPACITY_MINUTES,
        threeCount,
        completedCount,
        totalCount: blocks.length,
      }),
    [parts.weekday, threeCount, completedCount, blocks.length],
  );

  const handleToggleDone = (id: string) => {
    setBlocks((prev) =>
      prev.map((b) => (b.id === id ? { ...b, done: !b.done } : b)),
    );
  };

  const handleLogMinutes = (id: string, addedMinutes: number) => {
    setBlocks((prev) =>
      prev.map((b) =>
        b.id === id ? { ...b, actualMinutes: b.actualMinutes + addedMinutes } : b,
      ),
    );
  };

  const sharedProps = {
    now,
    sentence,
    dateCaption,
    dublinClock,
    dayOfYearLabel,
    blocks,
    capacityMinutes: PHASE1_SAMPLE_CAPACITY_MINUTES,
    plannedMinutes,
    focusedMinutesToday,
    activeBlockId,
    timerRunning,
    onSelectActive: setActiveBlockId,
    onToggleDone: handleToggleDone,
    onLogMinutes: handleLogMinutes,
    onTimerRunningChange: setTimerRunning,
  };

  return (
    <div className="flex flex-1 flex-col">
      {/* Phase 1 layout comparison bar — clearly labels sample data */}
      <div className="hairline-b bg-surface/60 px-5 py-2.5 sm:px-8 lg:px-12">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 text-xs">
          <p className="text-muted">
            <span className="text-ember">Phase 1 preview</span>
            <span aria-hidden="true"> · </span>
            Clearly labelled sample data to compare Today layouts
          </p>

          <div
            role="group"
            aria-label="Choose Today layout"
            className="inline-flex items-center gap-1 rounded-md bg-ink p-0.5"
          >
            <button
              type="button"
              onClick={() => chooseVariant('stage')}
              aria-pressed={variant === 'stage'}
              className={`min-h-[36px] rounded px-3 text-xs transition-colors ${
                variant === 'stage'
                  ? 'bg-raised text-text'
                  : 'text-muted hover:text-text'
              }`}
            >
              A · Title Card
            </button>
            <button
              type="button"
              onClick={() => chooseVariant('split')}
              aria-pressed={variant === 'split'}
              className={`min-h-[36px] rounded px-3 text-xs transition-colors ${
                variant === 'split'
                  ? 'bg-raised text-text'
                  : 'text-muted hover:text-text'
              }`}
            >
              B · Director&apos;s Desk
            </button>
          </div>
        </div>
      </div>

      {variant === 'stage' ? (
        <TodayLayoutStage {...sharedProps} />
      ) : (
        <TodayLayoutSplit {...sharedProps} />
      )}
    </div>
  );
}
