'use client';

import React, { useMemo } from 'react';

export interface ParsedFen {
  ok: true;
  board: (string | null)[][]; // 8x8, rank 8 (row 0) to rank 1 (row 7)
  sideToMove: 'w' | 'b';
  castling: string;
  enPassant: string;
  halfmove: number;
  fullmove: number;
}

export interface FenParseError {
  ok: false;
  error: string;
}

const VALID_PIECES = new Set(['p', 'n', 'b', 'r', 'q', 'k', 'P', 'N', 'B', 'R', 'Q', 'K']);

export function parseFen(rawFen: string): ParsedFen | FenParseError {
  const trimmed = rawFen.trim();
  if (!trimmed) {
    return { ok: false, error: 'Enter a FEN string to render the position.' };
  }

  const parts = trimmed.split(/\s+/);
  const placement = parts[0] ?? '';
  const ranks = placement.split('/');
  if (ranks.length !== 8) {
    return { ok: false, error: `FEN must have 8 ranks separated by "/" (found ${ranks.length}).` };
  }

  const board: (string | null)[][] = [];
  for (let r = 0; r < 8; r++) {
    const rankStr = ranks[r] ?? '';
    const row: (string | null)[] = [];
    for (const ch of rankStr) {
      if (ch >= '1' && ch <= '8') {
        const emptyCount = Number(ch);
        for (let k = 0; k < emptyCount; k++) row.push(null);
      } else if (VALID_PIECES.has(ch)) {
        row.push(ch);
      } else {
        return { ok: false, error: `Invalid piece character "${ch}" on rank ${8 - r}.` };
      }
    }
    if (row.length !== 8) {
      return { ok: false, error: `Rank ${8 - r} has ${row.length} squares instead of 8.` };
    }
    board.push(row);
  }

  const sideRaw = parts[1] ?? 'w';
  const sideToMove: 'w' | 'b' = sideRaw === 'b' ? 'b' : 'w';
  const castling = parts[2] ?? '-';
  const enPassant = parts[3] ?? '-';
  const halfmove = Number(parts[4] ?? 0) || 0;
  const fullmove = Number(parts[5] ?? 1) || 1;

  return {
    ok: true,
    board,
    sideToMove,
    castling,
    enPassant,
    halfmove,
    fullmove,
  };
}

/**
 * Clean geometric Staunton-inspired SVG chess pieces.
 * No emoji icons; crisp at any scale in the Quiet Cinematic palette.
 */
function PieceGlyph({ piece, x, y, size }: { piece: string; x: number; y: number; size: number }) {
  const isWhite = piece === piece.toUpperCase();
  const type = piece.toLowerCase();

  const fill = isWhite ? '#F3ECE4' : '#181411';
  const stroke = isWhite ? '#221C18' : '#D5C9BC';
  const detail = isWhite ? '#221C18' : '#A3978B';

  return (
    <g
      transform={`translate(${x}, ${y}) scale(${size / 45})`}
      stroke={stroke}
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {type === 'p' && (
        <g fill={fill}>
          <circle cx="22.5" cy="14" r="5" />
          <path d="M16.5 23.5c1.5-2.5 3-4 6-4s4.5 1.5 6 4c1 1.7.8 3.5-.5 4.8l2 5.2H15l2-5.2c-1.3-1.3-1.5-3.1-.5-4.8z" />
          <rect x="12.5" y="34" width="20" height="3.5" rx="1.2" />
        </g>
      )}
      {type === 'r' && (
        <g fill={fill}>
          <path d="M12 11h5v4h3v-4h5v4h3v-4h5v8l-3.5 3v10.5l3 3H12.5l3-3V22L12 19v-8z" />
          <rect x="11" y="35.5" width="23" height="3" rx="1" />
          <line x1="15.5" y1="22" x2="29.5" y2="22" stroke={detail} strokeWidth={1.2} />
        </g>
      )}
      {type === 'n' && (
        <g fill={fill}>
          <path d="M15 35.5h17.5c0-6-2-12-4.5-16.5-1.4-2.5-3.5-5-5-7l-2.5 2-4.5 1-3 5.5 2.5 2.5 5-2c-.6 3.5-2.5 6.5-5.5 9.5v5z" />
          <rect x="12" y="35.5" width="21" height="3" rx="1" />
          <circle cx="19" cy="16.5" r="1.1" fill={detail} stroke="none" />
        </g>
      )}
      {type === 'b' && (
        <g fill={fill}>
          <circle cx="22.5" cy="9.5" r="2.2" />
          <path d="M22.5 12c-5 3.5-7 8.5-5 14.5l-2 5.5h14l-2-5.5c2-6 0-11-5-14.5z" />
          <path d="M19.5 20.5l6-4" stroke={detail} strokeWidth={1.3} />
          <rect x="12.5" y="33.5" width="20" height="3.5" rx="1.2" />
        </g>
      )}
      {type === 'q' && (
        <g fill={fill}>
          <circle cx="10.5" cy="14" r="2" />
          <circle cx="16.5" cy="10.5" r="2" />
          <circle cx="22.5" cy="9.5" r="2" />
          <circle cx="28.5" cy="10.5" r="2" />
          <circle cx="34.5" cy="14" r="2" />
          <path d="M11.5 16.5l5 10.5 1-14 5 13 5-13 1 14 5-10.5-3 16.5h-16l-3-16.5z" />
          <rect x="12.5" y="34" width="20" height="3.5" rx="1.2" />
        </g>
      )}
      {type === 'k' && (
        <g fill={fill}>
          <line x1="22.5" y1="6.5" x2="22.5" y2="14" stroke={stroke} strokeWidth={2.2} />
          <line x1="19" y1="9.5" x2="26" y2="9.5" stroke={stroke} strokeWidth={2.2} />
          <path d="M22.5 14c-4.5 0-9.5 3-9.5 8.5 0 4 2.5 6.5 4 9.5h11c1.5-3 4-5.5 4-9.5 0-5.5-5-8.5-9.5-8.5z" />
          <line x1="22.5" y1="15.5" x2="22.5" y2="30" stroke={detail} strokeWidth={1.2} />
          <rect x="12.5" y="33.5" width="20" height="3.5" rx="1.2" />
        </g>
      )}
    </g>
  );
}

interface FenBoardProps {
  fen: string;
  orientation?: 'w' | 'b';
  size?: number;
  highlightSquare?: string | null; // e.g. "e4"
  className?: string;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

export function FenBoard({
  fen,
  orientation,
  size = 320,
  highlightSquare = null,
  className = '',
}: FenBoardProps) {
  const parsed = useMemo(() => parseFen(fen), [fen]);

  if (!parsed.ok) {
    return (
      <div
        className={`flex aspect-square w-full max-w-[320px] flex-col items-center justify-center border border-[rgba(255,214,160,0.16)] bg-surface p-6 text-center ${className}`}
        role="img"
        aria-label="Invalid FEN position"
      >
        <p className="text-sm text-text">Cannot render board</p>
        <p className="mt-2 text-xs text-muted">{parsed.error}</p>
      </div>
    );
  }

  const viewOrientation = orientation ?? parsed.sideToMove;
  const squareSize = 48;
  const boardPx = squareSize * 8;

  return (
    <div className={`inline-block w-full ${className}`} style={{ maxWidth: size }}>
      <svg
        viewBox={`0 0 ${boardPx} ${boardPx}`}
        className="block h-auto w-full border border-[rgba(255,214,160,0.24)] bg-surface select-none"
        role="img"
        aria-label={`Chess position, ${parsed.sideToMove === 'w' ? 'White' : 'Black'} to move`}
      >
        {Array.from({ length: 8 }).map((_, displayRow) =>
          Array.from({ length: 8 }).map((__, displayCol) => {
            const boardRow = viewOrientation === 'w' ? displayRow : 7 - displayRow;
            const boardCol = viewOrientation === 'w' ? displayCol : 7 - displayCol;
            const isLight = (boardRow + boardCol) % 2 === 0;
            const fileChar = FILES[boardCol] ?? 'a';
            const rankNum = 8 - boardRow;
            const squareName = `${fileChar}${rankNum}`;
            const isHighlighted = highlightSquare?.toLowerCase() === squareName;

            const x = displayCol * squareSize;
            const y = displayRow * squareSize;
            const piece = parsed.board[boardRow]?.[boardCol] ?? null;

            // Quiet Cinematic board tones: warm sand vs warm umber
            const fill = isHighlighted
              ? '#A8541A'
              : isLight
                ? '#8A6A48'
                : '#4A2F1A';
            const coordColor = isLight ? '#1C0F05' : '#E0D2BF';

            return (
              <g key={squareName}>
                <rect x={x} y={y} width={squareSize} height={squareSize} fill={fill} />
                {displayCol === 0 && (
                  <text
                    x={x + 3}
                    y={y + 11}
                    fontSize="9"
                    fill={coordColor}
                    fontFamily="Archivo Variable, Archivo, sans-serif"
                    fontWeight="500"
                  >
                    {rankNum}
                  </text>
                )}
                {displayRow === 7 && (
                  <text
                    x={x + squareSize - 9}
                    y={y + squareSize - 4}
                    fontSize="9"
                    fill={coordColor}
                    fontFamily="Archivo Variable, Archivo, sans-serif"
                    fontWeight="500"
                  >
                    {fileChar}
                  </text>
                )}
                {piece && (
                  <PieceGlyph
                    piece={piece}
                    x={x + 1.5}
                    y={y + 1.5}
                    size={squareSize - 3}
                  />
                )}
              </g>
            );
          })
        )}
      </svg>
    </div>
  );
}
