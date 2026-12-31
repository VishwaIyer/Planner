import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { YearRing } from '../components/ring/YearRing';
import { useClock } from '../lib/time/ClockContext';
import { formatHumanDate } from '../lib/time/localDate';

export function TodayView() {
  const {
    todayDate,
    selectedDate,
    isScrubbed,
    selectedIndex2027,
    newYearPhase,
    lastRollover,
    dayTransitionKey,
    returnToToday,
    clearRolloverNotice,
  } = useClock();

  const prefersReducedMotion = useReducedMotion();
  const selectedHuman = formatHumanDate(selectedDate);

  // Dim surrounding task panel during New Year sequence so focus narrows onto clock & 365 marks
  const panelOpacity =
    newYearPhase.kind !== 'idle' ? newYearPhase.chromeOpacity : 1;

  return (
    <div className="flex flex-1 flex-col justify-start pt-1 lg:justify-center lg:pt-0">
      <div className="grid grid-cols-1 items-center gap-4 lg:grid-cols-[minmax(440px,500px)_minmax(360px,480px)] lg:justify-center lg:gap-12">
        {/* Signature: The 2027 Year Ring & Central Saira Live Clock */}
        <section aria-label="2027 Year Ring and Live Clock">
          <YearRing />
        </section>

        {/* Selected Day Live Task Panel (updates live when dragging around the ring; rises in at midnight) */}
        <section
          aria-label="Selected day plan"
          style={{ opacity: panelOpacity }}
          className="transition-opacity duration-200"
        >
          {/* Calm Midnight / Sleeping-Tab Rollover Notice */}
          {lastRollover && (
            <motion.div
              initial={
                prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 6 }
              }
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25 }}
              data-testid="midnight-rollover-notice"
              className="mb-3 flex items-center justify-between rounded-lg border border-[#F4EDE6]/10 bg-[#120E0C] px-3.5 py-2 text-xs text-[#A89A8E]"
            >
              <span>
                {formatHumanDate(lastRollover.settledDate).dayMonthYear} settled
                into the ring · Now{' '}
                <strong className="font-medium text-[#F4EDE6]">
                  {formatHumanDate(lastRollover.newTodayDate).dayMonthYear}
                </strong>
                {lastRollover.wokeFromSleep ? ' (resumed after sleep)' : ''}
              </span>
              <button
                type="button"
                onClick={clearRolloverNotice}
                className="ml-3 text-[#FFB067] hover:opacity-85"
              >
                Dismiss
              </button>
            </motion.div>
          )}

          {/* Day Card with transform + opacity rise-in on midnight date rollover */}
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={`rollover-${dayTransitionKey}`}
              initial={
                prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 12 }
              }
              animate={{ opacity: 1, y: 0 }}
              exit={
                prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: -8 }
              }
              transition={{ duration: 0.28, ease: 'easeOut' }}
              data-testid="selected-day-panel"
              className="rounded-xl border border-[#F4EDE6]/10 bg-[#120E0C]/90 p-4 sm:p-6"
            >
              <div className="flex items-start justify-between gap-2 border-b border-[#F4EDE6]/10 pb-3.5">
                <div className="min-w-0">
                  <p className="font-clock text-[11px] uppercase tracking-[0.16em] text-[#A89A8E]">
                    {isScrubbed
                      ? `Inspecting 2027 · Day ${(selectedIndex2027 ?? 0) + 1}`
                      : selectedDate === todayDate && selectedIndex2027 !== null
                        ? `Today · Day ${selectedIndex2027 + 1} of 365`
                        : 'Today · Pre-2027'}
                  </p>
                  <h1
                    data-testid="selected-day-heading"
                    className="mt-1 truncate text-lg font-semibold tracking-[-0.01em] text-[#F4EDE6] sm:text-xl"
                  >
                    {selectedHuman.weekdayShort}, {selectedHuman.longMonthDayYear}
                  </h1>
                </div>

                <div className="flex shrink-0 flex-col items-end gap-1.5 sm:flex-row sm:items-center sm:gap-2">
                  <span
                    data-testid="selected-day-iso"
                    className="font-clock rounded border border-[#F4EDE6]/10 bg-[#0A0807] px-2 py-0.5 text-xs text-[#A89A8E]"
                  >
                    {selectedDate}
                  </span>
                  {isScrubbed && (
                    <button
                      type="button"
                      onClick={returnToToday}
                      data-testid="panel-return-today"
                      className="rounded border border-[#FF6B1A]/40 bg-[#181310] px-2.5 py-0.5 text-xs font-medium text-[#FFB067] transition-opacity hover:opacity-85"
                    >
                      Today
                    </button>
                  )}
                </div>
              </div>

              {/* Honest Empty State — Zero Fake Data */}
              <div
                data-testid="day-tasks-empty-state"
                className="mt-4 space-y-2.5 py-2"
              >
                <p className="text-sm leading-relaxed text-[#F4EDE6]">
                  No tasks scheduled for {selectedHuman.dayMonthYear}.
                </p>
                <p className="text-xs leading-relaxed text-[#A89A8E]">
                  Drag around the 365-mark ring (or use arrow keys while
                  focused on the ring) to move through 2027, and tap the clock
                  centre to return to today. Roadmap import and deterministic
                  scheduling connect in Phase 2.
                </p>
              </div>
            </motion.div>
          </AnimatePresence>
        </section>
      </div>
    </div>
  );
}
