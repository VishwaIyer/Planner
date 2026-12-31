'use client';

import {
  formatDublinClock,
  getDublinDayProgress,
} from '@/lib/domain/time';

interface HorizonProps {
  now: Date;
  focusedMinutesToday: number;
  capacityMinutes: number;
  activeTimerRunning?: boolean;
  className?: string;
}

const MAJOR_TICKS = [0, 6, 9, 12, 15, 18, 21, 24];

/**
 * The Horizon — the app's single signature visual element.
 * One thin line of orange light across Today:
 * - Glow travels along the full 24h Europe/Dublin day as real time passes.
 * - Focused work brightens the line smoothly.
 * - Quiet tick marks anchor waking and study hours.
 */
export function Horizon({
  now,
  focusedMinutesToday,
  capacityMinutes,
  activeTimerRunning = false,
  className = '',
}: HorizonProps) {
  const progress = getDublinDayProgress(now);
  const progressPct = progress * 100;
  const focusRatio =
    capacityMinutes > 0
      ? Math.min(1, focusedMinutesToday / capacityMinutes)
      : 0;

  // Base line brightens with focused minutes logged today (and subtly pulses when focusing)
  const lineOpacity = 0.28 + focusRatio * 0.62 + (activeTimerRunning ? 0.1 : 0);
  const clockLabel = formatDublinClock(now);

  return (
    <div
      className={`relative w-full select-none ${className}`}
      role="img"
      aria-label={`Day Horizon at ${clockLabel} Dublin time, ${Math.round(progressPct)}% through the day, ${focusedMinutesToday} focused minutes logged.`}
    >
      {/* Traveling light track */}
      <div className="relative h-8 flex items-center">
        {/* Quiet full-day base line */}
        <div
          className="absolute inset-x-0 h-[1px]"
          style={{ backgroundColor: 'rgba(243, 236, 228, 0.14)' }}
        />

        {/* Elapsed light line — brightens as focused work accumulates */}
        <div
          className="absolute left-0 h-[1.5px] origin-left transition-opacity duration-500 ease-out"
          style={{
            width: `${progressPct}%`,
            background:
              'linear-gradient(90deg, rgba(122, 58, 16, 0.35) 0%, rgba(255, 122, 26, 0.92) 100%)',
            opacity: lineOpacity,
          }}
        />

        {/* Hour tick marks (00–24, waking/study hours subtly accentuated) */}
        <div className="pointer-events-none absolute inset-x-0 top-1/2 flex -translate-y-1/2 items-center">
          {MAJOR_TICKS.map((hour) => {
            const left = (hour / 24) * 100;
            const isStudyAnchor = hour >= 6 && hour <= 21;
            return (
              <span
                key={hour}
                aria-hidden="true"
                className="absolute -translate-x-1/2"
                style={{
                  left: `${left}%`,
                  width: '1px',
                  height: isStudyAnchor ? '10px' : '6px',
                  backgroundColor: isStudyAnchor
                    ? 'rgba(243, 236, 228, 0.24)'
                    : 'rgba(243, 236, 228, 0.1)',
                }}
              />
            );
          })}
        </div>

        {/* Traveling ember glow marker (glow strictly permitted here) */}
        <div
          className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 transition-transform duration-500 ease-out"
          style={{ left: `${progressPct}%` }}
        >
          <span
            aria-hidden="true"
            className="block h-2 w-2 rounded-full bg-ember horizon-glow"
          />
        </div>
      </div>

      {/* Subtle time scale below the line */}
      <div className="relative mt-1 h-4 text-[11px] font-num text-muted/70">
        {MAJOR_TICKS.filter((h) => h === 0 || h === 6 || h === 12 || h === 18 || h === 24).map(
          (hour) => {
            const left = (hour / 24) * 100;
            const alignClass =
              hour === 0
                ? 'left-0 translate-x-0'
                : hour === 24
                  ? 'right-0'
                  : '-translate-x-1/2';
            return (
              <span
                key={hour}
                className={`absolute top-0 ${alignClass}`}
                style={hour !== 0 && hour !== 24 ? { left: `${left}%` } : undefined}
              >
                {String(hour).padStart(2, '0')}
              </span>
            );
          },
        )}
      </div>
    </div>
  );
}
