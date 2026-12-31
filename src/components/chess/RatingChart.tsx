'use client';

import React, { useMemo, useState } from 'react';
import type { ChessRating } from '@/lib/schemas';

interface RatingChartProps {
  ratings: ChessRating[];
}

export function RatingChart({ ratings }: RatingChartProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const sorted = useMemo(
    () =>
      [...ratings].sort((a, b) =>
        a.dateKey === b.dateKey ? a.id.localeCompare(b.id) : a.dateKey.localeCompare(b.dateKey)
      ),
    [ratings]
  );

  if (sorted.length === 0) {
    return (
      <div className="hairline-t hairline-b py-10 text-center">
        <p className="text-sm text-muted">
          No rating entries logged yet. Add your current Lichess, Chess.com, or FIDE rating below to start tracking the curve.
        </p>
      </div>
    );
  }

  const width = 640;
  const height = 200;
  const padLeft = 46;
  const padRight = 18;
  const padTop = 18;
  const padBottom = 28;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const values = sorted.map((r) => r.rating);
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const range = Math.max(40, maxVal - minVal);
  const yMin = Math.floor((minVal - range * 0.15) / 10) * 10;
  const yMax = Math.ceil((maxVal + range * 0.15) / 10) * 10;
  const ySpan = Math.max(10, yMax - yMin);

  const points = sorted.map((item, idx) => {
    const x =
      sorted.length === 1
        ? padLeft + plotW / 2
        : padLeft + (idx / (sorted.length - 1)) * plotW;
    const y = padTop + plotH - ((item.rating - yMin) / ySpan) * plotH;
    return { item, x, y };
  });

  const pathD = points
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');

  const activePoint =
    points.find((p) => p.item.id === hoveredId) ?? points[points.length - 1];

  const yTicks = [yMin, Math.round((yMin + yMax) / 2), yMax];

  return (
    <div className="space-y-3">
      {activePoint && (
        <div className="flex flex-wrap items-baseline justify-between gap-4">
          <div className="flex items-baseline gap-3">
            <span className="font-num text-3xl font-light text-text">
              {activePoint.item.rating}
            </span>
            <span className="text-sm text-muted">
              {activePoint.item.platform} · {activePoint.item.timeControl}
            </span>
          </div>
          <span className="font-num text-xs text-muted">{activePoint.item.dateKey}</span>
        </div>
      )}

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-auto w-full min-w-[320px]"
          role="img"
          aria-label={`Rating trend from ${sorted[0]?.rating} to ${sorted[sorted.length - 1]?.rating}`}
        >
          {yTicks.map((tick) => {
            const y = padTop + plotH - ((tick - yMin) / ySpan) * plotH;
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="rgba(243, 236, 228, 0.1)"
                  strokeWidth={1}
                />
                <text
                  x={padLeft - 8}
                  y={y + 3}
                  textAnchor="end"
                  fontSize="10"
                  fill="#A3978B"
                  fontFamily="Archivo Variable, Archivo, sans-serif"
                >
                  {tick}
                </text>
              </g>
            );
          })}

          {points.length > 1 && (
            <path
              d={pathD}
              fill="none"
              stroke="#FF7A1A"
              strokeWidth={1.75}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          )}

          {points.map((pt) => {
            const isActive = activePoint?.item.id === pt.item.id;
            return (
              <g
                key={pt.item.id}
                onMouseEnter={() => setHoveredId(pt.item.id)}
                onFocus={() => setHoveredId(pt.item.id)}
                tabIndex={0}
                role="button"
                aria-label={`${pt.item.dateKey}: ${pt.item.rating} (${pt.item.platform} ${pt.item.timeControl})`}
                className="cursor-pointer outline-none"
              >
                <circle cx={pt.x} cy={pt.y} r={14} fill="transparent" />
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={isActive ? 4.5 : 3}
                  fill={isActive ? '#FF7A1A' : '#F3ECE4'}
                  stroke="#0B0908"
                  strokeWidth={1.5}
                />
              </g>
            );
          })}

          {sorted.length > 0 && (
            <>
              <text
                x={padLeft}
                y={height - 6}
                textAnchor="start"
                fontSize="10"
                fill="#A3978B"
                fontFamily="Archivo Variable, Archivo, sans-serif"
              >
                {sorted[0]?.dateKey}
              </text>
              {sorted.length > 1 && (
                <text
                  x={width - padRight}
                  y={height - 6}
                  textAnchor="end"
                  fontSize="10"
                  fill="#A3978B"
                  fontFamily="Archivo Variable, Archivo, sans-serif"
                >
                  {sorted[sorted.length - 1]?.dateKey}
                </text>
              )}
            </>
          )}
        </svg>
      </div>
    </div>
  );
}
