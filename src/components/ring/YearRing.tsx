import { motion, useReducedMotion } from 'motion/react';
import {
  useCallback,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { useClock } from '../../lib/time/ClockContext';
import {
  MONTH_STARTS_2027,
  TOTAL_DAYS_2027,
  dateFrom2027DayIndex,
  dayIndexToSvgPoint,
  formatHumanDate,
  isMonthStartIndex2027,
  pointerToDayIndex,
  shift2027DayIndex,
  type LocalDateString,
} from '../../lib/time/localDate';

const SVG_SIZE = 520;
const CX = 260;
const CY = 260;

interface PrecomputedDayMark {
  index: number;
  date: LocalDateString;
  isMonthStart: boolean;
  angleDeg: number;
  x1Regular: number;
  y1Regular: number;
  x2Regular: number;
  y2Regular: number;
  x1Active: number;
  y1Active: number;
  x2Active: number;
  y2Active: number;
  markerX: number;
  markerY: number;
}

const DAY_MARKS: readonly PrecomputedDayMark[] = Array.from(
  { length: TOTAL_DAYS_2027 },
  (_, index) => {
    const date = dateFrom2027DayIndex(index);
    const isMonthStart = isMonthStartIndex2027(index);
    const innerRegular = isMonthStart ? 191 : 197;
    const outerRegular = isMonthStart ? 214 : 212;

    const p1 = dayIndexToSvgPoint(index, CX, CY, innerRegular);
    const p2 = dayIndexToSvgPoint(index, CX, CY, outerRegular);
    const p1Active = dayIndexToSvgPoint(index, CX, CY, 188);
    const p2Active = dayIndexToSvgPoint(index, CX, CY, 219);
    const marker = dayIndexToSvgPoint(index, CX, CY, 227);

    return {
      index,
      date,
      isMonthStart,
      angleDeg: p1.angleDeg,
      x1Regular: p1.x,
      y1Regular: p1.y,
      x2Regular: p2.x,
      y2Regular: p2.y,
      x1Active: p1Active.x,
      y1Active: p1Active.y,
      x2Active: p2Active.x,
      y2Active: p2Active.y,
      markerX: marker.x,
      markerY: marker.y,
    };
  },
);

const MONTH_LABELS = MONTH_STARTS_2027.map((m) => {
  const midIndex = m.startIndex + m.days * 0.5;
  const pt = dayIndexToSvgPoint(midIndex, CX, CY, 175);
  return {
    month: m.month,
    label: m.shortLabel.toUpperCase(),
    x: pt.x,
    y: pt.y,
  };
});

export function YearRing() {
  const {
    hms,
    todayDate,
    selectedDate,
    isScrubbed,
    todayIndex2027,
    selectedIndex2027,
    newYearPhase,
    lastRollover,
    ringStatuses,
    select2027DayIndex,
    returnToToday,
  } = useClock();

  const prefersReducedMotion = useReducedMotion();
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const selectedHuman = useMemo(
    () => formatHumanDate(selectedDate),
    [selectedDate],
  );
  const todayHuman = useMemo(() => formatHumanDate(todayDate), [todayDate]);

  const updateFromClientCoords = useCallback(
    (clientX: number, clientY: number): boolean => {
      const svg = svgRef.current;
      if (!svg) return false;
      const rect = svg.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return false;

      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;

      // Convert screen distance to SVG units so centre taps don't accidentally scrub
      const scaleToSvg = SVG_SIZE / rect.width;
      const dxSvg = (clientX - centerX) * scaleToSvg;
      const dySvg = (clientY - centerY) * scaleToSvg;
      const distSvg = Math.hypot(dxSvg, dySvg);

      if (distSvg < 146) {
        return false;
      }

      const dayIndex = pointerToDayIndex(clientX, clientY, centerX, centerY);
      select2027DayIndex(dayIndex);
      return true;
    },
    [select2027DayIndex],
  );

  const handlePointerDown = useCallback(
    (e: ReactPointerEvent<SVGSVGElement>) => {
      if (e.button !== 0 && e.pointerType === 'mouse') {
        return;
      }
      const hitRing = updateFromClientCoords(e.clientX, e.clientY);
      if (hitRing) {
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        setIsDragging(true);
      }
    },
    [updateFromClientCoords],
  );

  const handlePointerMove = useCallback(
    (e: ReactPointerEvent<SVGSVGElement>) => {
      if (!isDragging) return;
      const svg = svgRef.current;
      if (!svg) return;
      const rect = svg.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      const dayIndex = pointerToDayIndex(
        e.clientX,
        e.clientY,
        centerX,
        centerY,
      );
      select2027DayIndex(dayIndex);
    },
    [isDragging, select2027DayIndex],
  );

  const handlePointerEnd = useCallback(
    (e: ReactPointerEvent<SVGSVGElement>) => {
      if (!isDragging) return;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      setIsDragging(false);
    },
    [isDragging],
  );

  const handleSliderKeyDown = useCallback(
    (e: ReactKeyboardEvent<HTMLDivElement>) => {
      const currentIdx = selectedIndex2027;
      switch (e.key) {
        case 'ArrowRight':
        case 'ArrowUp': {
          e.preventDefault();
          select2027DayIndex(
            currentIdx === null ? 0 : shift2027DayIndex(currentIdx, 1),
          );
          break;
        }
        case 'ArrowLeft':
        case 'ArrowDown': {
          e.preventDefault();
          select2027DayIndex(
            currentIdx === null
              ? TOTAL_DAYS_2027 - 1
              : shift2027DayIndex(currentIdx, -1),
          );
          break;
        }
        case 'PageDown': {
          e.preventDefault();
          select2027DayIndex(
            currentIdx === null ? 29 : shift2027DayIndex(currentIdx, 30),
          );
          break;
        }
        case 'PageUp': {
          e.preventDefault();
          select2027DayIndex(
            currentIdx === null ? 0 : shift2027DayIndex(currentIdx, -30),
          );
          break;
        }
        case 'Home': {
          e.preventDefault();
          select2027DayIndex(0);
          break;
        }
        case 'End': {
          e.preventDefault();
          select2027DayIndex(TOTAL_DAYS_2027 - 1);
          break;
        }
        case 'Escape': {
          if (isScrubbed) {
            e.preventDefault();
            returnToToday();
          }
          break;
        }
        default:
          break;
      }
    },
    [selectedIndex2027, isScrubbed, select2027DayIndex, returnToToday],
  );

  // Compute warm glow scale & opacity behind the clock (strictly transform + opacity)
  const flareIntensity =
    newYearPhase.kind === 'celebrating' ? newYearPhase.flareIntensity : 0;
  const glowScale = 1 + flareIntensity * 0.34;
  const glowOpacity =
    newYearPhase.kind === 'celebrating'
      ? Math.min(1, 0.48 + flareIntensity * 0.52)
      : newYearPhase.kind === 'dimming'
        ? 0.28 + newYearPhase.dimProgress * 0.2
        : 0.38;

  const sliderValueNow =
    selectedIndex2027 !== null ? selectedIndex2027 + 1 : 0;
  const sliderValueText =
    selectedIndex2027 !== null
      ? `Day ${selectedIndex2027 + 1} of 365, ${selectedHuman.longMonthDayYear}`
      : `${todayHuman.longMonthDayYear} (awaiting 2027)`;

  const settledDateRecent =
    lastRollover && Date.now() - lastRollover.occurredAtMs < 4000
      ? lastRollover.settledDate
      : null;

  const selectedMark =
    selectedIndex2027 !== null ? DAY_MARKS[selectedIndex2027] : undefined;
  const todayMark =
    todayIndex2027 !== null ? DAY_MARKS[todayIndex2027] : undefined;

  return (
    <div className="relative mx-auto flex w-full max-w-[336px] select-none items-center justify-center sm:max-w-[420px] lg:max-w-[476px]">
      {/* The ONE warm glow behind the clock (strictly transform & opacity) */}
      <div
        aria-hidden="true"
        data-testid="clock-warm-glow"
        style={{
          opacity: glowOpacity,
          transform: `scale(${glowScale.toFixed(3)})`,
          background:
            'radial-gradient(circle, rgba(255, 107, 26, 0.26) 0%, rgba(255, 176, 103, 0.10) 36%, rgba(10, 8, 7, 0) 68%)',
        }}
        className="pointer-events-none absolute inset-4 rounded-full transition-opacity duration-300"
      />

      {/* Keyboard-accessible 365-day Year Ring slider wrapper */}
      <div
        role="slider"
        tabIndex={0}
        aria-label="2027 Year Ring day selector"
        aria-valuemin={1}
        aria-valuemax={TOTAL_DAYS_2027}
        aria-valuenow={sliderValueNow}
        aria-valuetext={sliderValueText}
        onKeyDown={handleSliderKeyDown}
        data-testid="year-ring-slider"
        className="relative aspect-square w-full rounded-full"
      >
        <svg
          ref={svgRef}
          viewBox={`0 0 ${SVG_SIZE} ${SVG_SIZE}`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          data-testid="year-ring-svg"
          className="h-full w-full cursor-grab touch-none active:cursor-grabbing"
        >
          {/* Fine structural instrument hairlines */}
          <circle
            cx={CX}
            cy={CY}
            r={231}
            fill="none"
            stroke="rgba(244, 237, 230, 0.06)"
            strokeWidth={0.75}
          />
          <circle
            cx={CX}
            cy={CY}
            r={161}
            fill="none"
            stroke="rgba(244, 237, 230, 0.08)"
            strokeWidth={0.75}
          />

          {/* Subtle month orientation labels inside the ring */}
          <g aria-hidden="true" className="pointer-events-none">
            {MONTH_LABELS.map((m) => (
              <text
                key={m.month}
                x={m.x}
                y={m.y}
                textAnchor="middle"
                dominantBaseline="central"
                fill="#A89A8E"
                fontSize={9.5}
                letterSpacing="0.08em"
                className="font-clock"
              >
                {m.label}
              </text>
            ))}
          </g>

          {/* 365 radial day marks of 2027 */}
          <g data-testid="year-ring-marks">
            {DAY_MARKS.map((mark) => {
              const status = ringStatuses[mark.date] ?? 'unlit';
              const isTodayMark = todayIndex2027 === mark.index;
              const isSelectedMark = selectedIndex2027 === mark.index;
              const isSettling = settledDateRecent === mark.date;

              // Determine stroke color & opacity
              let stroke = '#2A231F';
              let strokeOpacity = mark.isMonthStart ? 0.95 : 0.82;
              let isEmphasized = isTodayMark || isSelectedMark;

              if (newYearPhase.kind === 'celebrating') {
                if (!newYearPhase.sweepCompleted) {
                  if (mark.index <= newYearPhase.sweepDayIndex) {
                    const distFromHead = newYearPhase.sweepDayIndex - mark.index;
                    stroke = distFromHead <= 22 ? '#FFB067' : '#FF6B1A';
                    strokeOpacity = distFromHead <= 22 ? 1 : 0.88;
                    if (distFromHead <= 6) {
                      isEmphasized = true;
                    }
                  }
                } else if (mark.index === 0) {
                  // 1 January ignites!
                  stroke = '#FFB067';
                  strokeOpacity = 1;
                  isEmphasized = true;
                } else {
                  // Marks 2..365 gently cool after the full sweep
                  const coolProgress = Math.min(
                    1,
                    Math.max(0, (newYearPhase.elapsedMs - 5550) / 1600),
                  );
                  stroke = coolProgress < 0.85 ? '#FF6B1A' : '#2A231F';
                  strokeOpacity =
                    coolProgress < 0.85
                      ? 0.75 * (1 - coolProgress) + 0.2
                      : mark.isMonthStart
                        ? 0.95
                        : 0.82;
                }
              } else if (isTodayMark) {
                stroke = '#FF6B1A';
                strokeOpacity = 1;
              } else if (isSettling) {
                stroke = status === 'completed' ? '#FF6B1A' : '#FFB067';
                strokeOpacity = 0.95;
              } else if (status === 'completed') {
                stroke = '#FF6B1A';
                strokeOpacity = 0.95;
              } else if (status === 'missed') {
                stroke = '#4A413B';
                strokeOpacity = 0.9;
              }

              if (isSelectedMark && newYearPhase.kind === 'idle') {
                stroke = isTodayMark ? '#FFB067' : '#FFB067';
                strokeOpacity = 1;
              }

              return (
                <line
                  key={mark.index}
                  data-day-index={mark.index}
                  data-date={mark.date}
                  data-status={isTodayMark ? 'today' : status}
                  x1={isEmphasized ? mark.x1Active : mark.x1Regular}
                  y1={isEmphasized ? mark.y1Active : mark.y1Regular}
                  x2={isEmphasized ? mark.x2Active : mark.x2Regular}
                  y2={isEmphasized ? mark.y2Active : mark.y2Regular}
                  stroke={stroke}
                  strokeOpacity={strokeOpacity}
                  strokeWidth={
                    isEmphasized ? 2.6 : mark.isMonthStart ? 1.85 : 1.55
                  }
                  strokeLinecap="round"
                />
              );
            })}
          </g>

          {/* Pulsing beacon on Today's mark when in 2027 */}
          {todayMark && newYearPhase.kind !== 'dimming' && (
            <motion.circle
              cx={todayMark.markerX}
              cy={todayMark.markerY}
              r={3.5}
              fill="#FF6B1A"
              data-testid="today-pulse-dot"
              animate={
                prefersReducedMotion
                  ? { opacity: 1, scale: 1 }
                  : { opacity: [0.45, 1, 0.45], scale: [0.9, 1.25, 0.9] }
              }
              transition={
                prefersReducedMotion
                  ? { duration: 0 }
                  : { duration: 2.4, repeat: Infinity, ease: 'easeInOut' }
              }
              style={{
                transformOrigin: `${todayMark.markerX}px ${todayMark.markerY}px`,
              }}
            />
          )}

          {/* Scrubbed day indicator dot on outer rim */}
          {selectedMark &&
            newYearPhase.kind === 'idle' &&
            selectedIndex2027 !== todayIndex2027 && (
              <circle
                cx={selectedMark.markerX}
                cy={selectedMark.markerY}
                r={3.4}
                fill="#FFB067"
                data-testid="selected-day-dot"
              />
            )}

          {/* Reserved orbit layer for Phase 4 active roadmap bodies */}
          <g data-ring-layer="orbits" aria-hidden="true" />
        </svg>

        {/* Central Live Clock & Tap-to-Return-Today Button */}
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <button
            type="button"
            onClick={returnToToday}
            data-testid="clock-center-button"
            aria-label={
              isScrubbed
                ? `Return to today (${todayHuman.full})`
                : `Live clock ${hms.full}, ${todayHuman.full}`
            }
            className="pointer-events-auto group flex h-[52%] w-[52%] flex-col items-center justify-center rounded-full text-center transition-opacity duration-150 focus-visible:outline focus-visible:outline-[1.5px] focus-visible:outline-[#FFB067]"
          >
            {/* Eyebrow status */}
            <span className="text-[11px] font-medium uppercase tracking-[0.18em] text-[#A89A8E]">
              {newYearPhase.kind === 'dimming'
                ? 'New Year approaching'
                : newYearPhase.kind === 'celebrating'
                  ? '2027 Ignited'
                  : isScrubbed
                    ? `Day ${(selectedIndex2027 ?? 0) + 1} of 365`
                    : todayIndex2027 !== null
                      ? `Day ${todayIndex2027 + 1} of 365`
                      : 'Eve of 2027'}
            </span>

            {/* Central Saira 24-hour HH:MM:SS Live Clock */}
            <div
              data-testid="live-clock-time"
              style={{
                transform:
                  flareIntensity > 0
                    ? `scale(${(1 + flareIntensity * 0.055).toFixed(3)})`
                    : undefined,
              }}
              className="font-clock mt-1.5 flex items-baseline text-[2.15rem] font-medium leading-none tracking-[-0.02em] text-[#F4EDE6] sm:text-[2.75rem] lg:text-[3.05rem]"
            >
              <span>{hms.hh}</span>
              <span className="mx-[1px] text-[#A89A8E]">:</span>
              <span>{hms.mm}</span>
              <span className="mx-[1px] text-[#A89A8E]">:</span>
              <span
                className={
                  newYearPhase.kind !== 'idle'
                    ? 'text-[#FFB067]'
                    : 'text-[#FF6B1A]'
                }
              >
                {hms.ss}
              </span>
            </div>

            {/* Active / Scrubbed Date below clock */}
            <span
              data-testid="clock-date-label"
              className="mt-2 text-xs font-medium tracking-[0.03em] text-[#F4EDE6] sm:text-sm"
            >
              {isScrubbed ? selectedHuman.full : todayHuman.full}
            </span>

            {/* Return-to-today affordance when scrubbed */}
            <span
              className={`mt-2 inline-flex items-center gap-1.5 rounded-full border border-[#FFB067]/30 bg-[#181310]/90 px-2.5 py-0.5 text-[11px] font-medium text-[#FFB067] transition-opacity duration-150 ${
                isScrubbed ? 'opacity-100' : 'opacity-0'
              }`}
            >
              Tap centre for today
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
