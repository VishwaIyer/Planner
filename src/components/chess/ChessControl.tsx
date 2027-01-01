'use client';

import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  Eye,
  Plus,
  RotateCw,
  Trash2,
  X,
} from 'lucide-react';
import { useSecondBrain, makeId } from '@/lib/store/useSecondBrain';
import type { ChessMistake, ChessRating, ChessTrainingLog } from '@/lib/schemas';
import { formatMinutesCompact, getDublinParts, getMondayWeekdayIndex } from '@/lib/domain/time';
import {
  addDaysDateKey,
  getDueChessMistakes,
  reviewChessMistake,
} from '@/lib/domain/recall';
import { FenBoard, parseFen } from './FenBoard';
import { RatingChart } from './RatingChart';

type ChessTab = 'mistakes' | 'ratings' | 'training';

const TRAINING_TYPES: Array<{ value: ChessTrainingLog['type']; label: string }> = [
  { value: 'tactics', label: 'Tactics' },
  { value: 'endgames', label: 'Endgames' },
  { value: 'openings', label: 'Openings' },
  { value: 'games', label: 'Games' },
  { value: 'analysis', label: 'Analysis' },
];

const PLATFORMS: Array<{ value: ChessRating['platform']; label: string }> = [
  { value: 'lichess', label: 'Lichess' },
  { value: 'chesscom', label: 'Chess.com' },
  { value: 'fide', label: 'FIDE' },
  { value: 'manual', label: 'Manual' },
];

const TIME_CONTROLS: Array<{ value: ChessRating['timeControl']; label: string }> = [
  { value: 'rapid', label: 'Rapid' },
  { value: 'blitz', label: 'Blitz' },
  { value: 'classical', label: 'Classical' },
  { value: 'bullet', label: 'Bullet' },
];

function getMondayWeekStartKey(todayKey: string): string {
  const weekdayIdx = getMondayWeekdayIndex(new Date());
  return addDaysDateKey(todayKey, -weekdayIdx);
}

export function ChessControl() {
  const { state, actions } = useSecondBrain();
  const todayKey = useMemo(() => getDublinParts().dateKey, []);
  const weekStartKey = useMemo(() => getMondayWeekStartKey(todayKey), [todayKey]);

  const [activeTab, setActiveTab] = useState<ChessTab>('mistakes');

  // Mistake Deck state
  const [showAddMistake, setShowAddMistake] = useState(false);
  const [fenInput, setFenInput] = useState('');
  const [playedMoveInput, setPlayedMoveInput] = useState('');
  const [bestMoveInput, setBestMoveInput] = useState('');
  const [themeInput, setThemeInput] = useState('');
  const [mistakeNotesInput, setMistakeNotesInput] = useState('');
  const [mistakeError, setMistakeError] = useState<string | null>(null);

  const [activeQuizId, setActiveQuizId] = useState<string | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [flipped, setFlipped] = useState(false);

  // Rating History state
  const [ratingPlatformFilter, setRatingPlatformFilter] = useState<string>('all');
  const [ratingValueInput, setRatingValueInput] = useState('');
  const [ratingPlatformInput, setRatingPlatformInput] = useState<ChessRating['platform']>('lichess');
  const [ratingControlInput, setRatingControlInput] = useState<ChessRating['timeControl']>('rapid');
  const [ratingDateInput, setRatingDateInput] = useState(todayKey);
  const [editingProfiles, setEditingProfiles] = useState(false);
  const [lichessDraft, setLichessDraft] = useState(state.settings.lichessUsername);
  const [chessComDraft, setChessComDraft] = useState(state.settings.chessComUsername);

  // Training Log state
  const [trainingTypeInput, setTrainingTypeInput] = useState<ChessTrainingLog['type']>('tactics');
  const [trainingMinutesInput, setTrainingMinutesInput] = useState('30');
  const [trainingDateInput, setTrainingDateInput] = useState(todayKey);
  const [trainingNotesInput, setTrainingNotesInput] = useState('');

  // Derived data
  const dueMistakes = useMemo(
    () => getDueChessMistakes(state.chessMistakes, todayKey),
    [state.chessMistakes, todayKey]
  );

  const currentQuizMistake = useMemo(() => {
    if (activeQuizId) {
      return state.chessMistakes.find((m) => m.id === activeQuizId) ?? dueMistakes[0] ?? null;
    }
    return dueMistakes[0] ?? null;
  }, [activeQuizId, state.chessMistakes, dueMistakes]);

  const filteredRatings = useMemo(() => {
    if (ratingPlatformFilter === 'all') return state.chessRatings;
    return state.chessRatings.filter((r) => r.platform === ratingPlatformFilter);
  }, [state.chessRatings, ratingPlatformFilter]);

  const weeklyTraining = useMemo(() => {
    const thisWeekLogs = state.chessTraining.filter((l) => l.dateKey >= weekStartKey);
    const totalMinutes = thisWeekLogs.reduce((acc, l) => acc + l.durationMinutes, 0);
    const byType = TRAINING_TYPES.map((t) => {
      const mins = thisWeekLogs
        .filter((l) => l.type === t.value)
        .reduce((acc, l) => acc + l.durationMinutes, 0);
      return { ...t, minutes: mins };
    });
    return { totalMinutes, byType, count: thisWeekLogs.length };
  }, [state.chessTraining, weekStartKey]);

  const handleAddMistake = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseFen(fenInput);
    if (!parsed.ok) {
      setMistakeError(parsed.error);
      return;
    }
    if (!bestMoveInput.trim()) {
      setMistakeError('Enter the missed best move (e.g. Nf6+ or Rxe5).');
      return;
    }

    const mistake: ChessMistake = {
      id: makeId('cmistake'),
      fen: fenInput.trim(),
      sideToMove: parsed.sideToMove,
      playedMove: playedMoveInput.trim(),
      bestMove: bestMoveInput.trim(),
      theme: themeInput.trim(),
      notes: mistakeNotesInput.trim(),
      intervalDays: 1,
      easeFactor: 2.5,
      repetitions: 0,
      nextReviewDateKey: todayKey,
      lastReviewedAt: null,
      createdAt: new Date().toISOString(),
    };

    actions.upsertChessMistake(mistake);
    setFenInput('');
    setPlayedMoveInput('');
    setBestMoveInput('');
    setThemeInput('');
    setMistakeNotesInput('');
    setMistakeError(null);
    setShowAddMistake(false);
    setActiveQuizId(mistake.id);
    setRevealed(false);
    setFlipped(false);
  };

  const handleGradeMistake = (mistake: ChessMistake, gotIt: boolean) => {
    const updated = reviewChessMistake(mistake, gotIt ? 4 : 1, todayKey);
    actions.upsertChessMistake(updated);
    setRevealed(false);
    setFlipped(false);
    setActiveQuizId(null);
  };

  const handleAddRating = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number.parseInt(ratingValueInput, 10);
    if (Number.isNaN(num) || num < 100 || num > 3500) return;
    actions.addChessRating({
      dateKey: ratingDateInput || todayKey,
      platform: ratingPlatformInput,
      timeControl: ratingControlInput,
      rating: num,
    });
    setRatingValueInput('');
  };

  const handleSaveProfiles = (e: React.FormEvent) => {
    e.preventDefault();
    actions.updateSettings({
      lichessUsername: lichessDraft.trim(),
      chessComUsername: chessComDraft.trim(),
    });
    setEditingProfiles(false);
  };

  const handleAddTraining = (e: React.FormEvent) => {
    e.preventDefault();
    const mins = Number.parseInt(trainingMinutesInput, 10);
    if (Number.isNaN(mins) || mins < 1 || mins > 480) return;
    actions.addChessTraining({
      dateKey: trainingDateInput || todayKey,
      type: trainingTypeInput,
      durationMinutes: mins,
      notes: trainingNotesInput.trim(),
    });
    setTrainingNotesInput('');
  };

  const effectiveOrientation: 'w' | 'b' = currentQuizMistake
    ? flipped
      ? currentQuizMistake.sideToMove === 'w'
        ? 'b'
        : 'w'
      : currentQuizMistake.sideToMove
    : 'w';

  return (
    <div className="mx-auto w-full max-w-5xl px-6 py-10 lg:px-12 lg:py-14">
      {/* Header */}
      <header className="flex flex-col gap-6 pb-8 hairline-b md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="font-title-wide text-[clamp(2rem,4.5vw,3.25rem)] leading-[1.05] text-text">
            Chess
          </h1>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted">
            Mistake deck on spaced recall, rating trajectory, and focused training hours.
          </p>
        </div>

        {/* Seeded Google Drive links from PRD.md */}
        <div className="flex flex-wrap items-center gap-3">
          {state.chessLinks.map((link) => (
            <a
              key={link.id}
              href={link.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center gap-2 border border-[rgba(255,214,160,0.24)] bg-surface px-4 text-sm text-text transition-colors hover:border-ember hover:text-ember"
            >
              <span>{link.label}</span>
              <ArrowUpRight className="h-4 w-4 text-muted" aria-hidden="true" />
            </a>
          ))}
        </div>
      </header>

      {/* Section tabs */}
      <nav
        aria-label="Chess sections"
        className="flex flex-wrap gap-6 hairline-b pt-2"
        role="tablist"
      >
        {(
          [
            {
              id: 'mistakes' as const,
              label: 'Mistake Deck',
              badge: dueMistakes.length > 0 ? `${dueMistakes.length} due` : `${state.chessMistakes.length}`,
              needsYou: dueMistakes.length > 0,
            },
            {
              id: 'ratings' as const,
              label: 'Rating History',
              badge: state.chessRatings.length > 0 ? `${state.chessRatings[0]?.rating}` : '0',
              needsYou: false,
            },
            {
              id: 'training' as const,
              label: 'Training Log',
              badge: formatMinutesCompact(weeklyTraining.totalMinutes) + ' this wk',
              needsYou: false,
            },
          ] as const
        ).map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              role="tab"
              aria-selected={active}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex min-h-[44px] items-center gap-2.5 border-b-2 px-1 text-sm transition-colors ${
                active
                  ? 'border-ember text-text'
                  : 'border-transparent text-muted hover:text-text'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`font-num text-xs ${
                  tab.needsYou ? 'text-ember' : 'text-muted'
                }`}
              >
                {tab.badge}
              </span>
            </button>
          );
        })}
      </nav>

      {/* TAB 1: MISTAKE DECK */}
      {activeTab === 'mistakes' && (
        <section className="mt-10 space-y-12" aria-label="Mistake Deck">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-title-display text-2xl text-text">
                Spaced Mistake Review
              </h2>
              <p className="mt-1 text-sm text-muted">
                {dueMistakes.length > 0
                  ? `${dueMistakes.length} position${dueMistakes.length === 1 ? '' : 's'} due today (${todayKey}).`
                  : state.chessMistakes.length > 0
                    ? 'All saved positions are up to date. Pick any position below to drill early.'
                    : 'Save positions where you missed a tactic or plan, and review them until the pattern sticks.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAddMistake((v) => !v)}
              className="inline-flex min-h-[44px] items-center gap-2 border border-[rgba(255,214,160,0.24)] bg-raised px-4 text-sm text-text transition-colors hover:border-ember hover:text-ember"
            >
              {showAddMistake ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
              <span>{showAddMistake ? 'Close form' : 'Add position (FEN)'}</span>
            </button>
          </div>

          {/* Add Mistake Form */}
          {showAddMistake && (
            <form
              onSubmit={handleAddMistake}
              className="grid gap-8 bg-surface p-6 hairline-t hairline-b lg:grid-cols-[1fr_280px]"
            >
              <div className="space-y-4">
                <div>
                  <label htmlFor="chess-fen" className="block text-sm text-text">
                    Position FEN
                  </label>
                  <input
                    id="chess-fen"
                    type="text"
                    value={fenInput}
                    onChange={(e) => {
                      setFenInput(e.target.value);
                      setMistakeError(null);
                    }}
                    placeholder="r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3"
                    className="mt-1.5 min-h-[44px] w-full border border-[rgba(255,214,160,0.24)] bg-ink px-3 text-sm text-text placeholder:text-muted/90"
                    required
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="chess-best-move" className="block text-sm text-text">
                      Missed best move
                    </label>
                    <input
                      id="chess-best-move"
                      type="text"
                      value={bestMoveInput}
                      onChange={(e) => {
                        setBestMoveInput(e.target.value);
                        setMistakeError(null);
                      }}
                      placeholder="e.g. Nf6 or Bxf7+"
                      className="mt-1.5 min-h-[44px] w-full border border-[rgba(255,214,160,0.24)] bg-ink px-3 text-sm text-text placeholder:text-muted/90"
                      required
                    />
                  </div>
                  <div>
                    <label htmlFor="chess-played-move" className="block text-sm text-muted">
                      Move you played (optional)
                    </label>
                    <input
                      id="chess-played-move"
                      type="text"
                      value={playedMoveInput}
                      onChange={(e) => setPlayedMoveInput(e.target.value)}
                      placeholder="e.g. Bc5?"
                      className="mt-1.5 min-h-[44px] w-full border border-[rgba(255,214,160,0.24)] bg-ink px-3 text-sm text-text placeholder:text-muted/90"
                    />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="chess-theme" className="block text-sm text-muted">
                      Motif / theme
                    </label>
                    <input
                      id="chess-theme"
                      type="text"
                      value={themeInput}
                      onChange={(e) => setThemeInput(e.target.value)}
                      placeholder="Pin, back-rank, rook endgame..."
                      className="mt-1.5 min-h-[44px] w-full border border-[rgba(255,214,160,0.24)] bg-ink px-3 text-sm text-text placeholder:text-muted/90"
                    />
                  </div>
                  <div>
                    <label htmlFor="chess-notes" className="block text-sm text-muted">
                      Why it matters
                    </label>
                    <input
                      id="chess-notes"
                      type="text"
                      value={mistakeNotesInput}
                      onChange={(e) => setMistakeNotesInput(e.target.value)}
                      placeholder="Always check forcing captures first"
                      className="mt-1.5 min-h-[44px] w-full border border-[rgba(255,214,160,0.24)] bg-ink px-3 text-sm text-text placeholder:text-muted/90"
                    />
                  </div>
                </div>

                {mistakeError && (
                  <p className="text-sm text-ember" role="alert">
                    {mistakeError}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <button
                    type="submit"
                    className="inline-flex min-h-[44px] items-center gap-2 bg-ember px-5 text-sm font-medium text-ink transition-opacity hover:opacity-90"
                  >
                    Save to Mistake Deck
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAddMistake(false)}
                    className="inline-flex min-h-[44px] items-center px-4 text-sm text-muted hover:text-text"
                  >
                    Cancel
                  </button>
                </div>
              </div>

              <div className="flex flex-col items-center justify-center">
                <FenBoard
                  fen={
                    fenInput.trim() ||
                    'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
                  }
                  size={260}
                />
                <p className="mt-2 text-xs text-muted">Live FEN preview</p>
              </div>
            </form>
          )}

          {/* Active Quiz Panel */}
          {currentQuizMistake ? (
            <div className="grid gap-10 lg:grid-cols-[360px_1fr] lg:items-start">
              <div className="space-y-3">
                <FenBoard
                  fen={currentQuizMistake.fen}
                  orientation={effectiveOrientation}
                  size={360}
                />
                <div className="flex items-center justify-between text-xs text-muted">
                  <span>
                    {currentQuizMistake.sideToMove === 'w' ? 'White to move' : 'Black to move'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setFlipped((f) => !f)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 px-2 text-xs text-muted transition-colors hover:text-text"
                  >
                    <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Flip board</span>
                  </button>
                </div>
              </div>

              <div className="space-y-6">
                <div className="space-y-2">
                  <p className="font-num text-xs text-ember">
                    {currentQuizMistake.nextReviewDateKey <= todayKey
                      ? 'Due for recall'
                      : `Scheduled ${currentQuizMistake.nextReviewDateKey}`}
                  </p>
                  <h3 className="font-title-display text-2xl text-text">
                    Find the best move for{' '}
                    {currentQuizMistake.sideToMove === 'w' ? 'White' : 'Black'}
                  </h3>
                  <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm text-muted">
                    {currentQuizMistake.theme && <span>Theme: {currentQuizMistake.theme}</span>}
                    {currentQuizMistake.playedMove && (
                      <span>
                        Played in game:{' '}
                        <span className="font-num text-text">{currentQuizMistake.playedMove}</span>
                      </span>
                    )}
                    <span className="font-num">
                      Interval: {currentQuizMistake.intervalDays}d · Repetitions:{' '}
                      {currentQuizMistake.repetitions}
                    </span>
                  </div>
                </div>

                {!revealed ? (
                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => setRevealed(true)}
                      className="inline-flex min-h-[44px] items-center gap-2 border border-ember bg-surface px-6 text-sm text-text transition-colors hover:bg-ember hover:text-ink"
                    >
                      <Eye className="h-4 w-4" aria-hidden="true" />
                      <span>Reveal best move</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-5 border-l-2 border-ember pl-5">
                    <div>
                      <p className="text-xs text-muted">Best move</p>
                      <p className="font-num mt-1 text-2xl text-text">
                        {currentQuizMistake.bestMove}
                      </p>
                      {currentQuizMistake.notes && (
                        <p className="mt-2 text-sm leading-relaxed text-muted">
                          {currentQuizMistake.notes}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-3">
                      <button
                        type="button"
                        onClick={() => handleGradeMistake(currentQuizMistake, true)}
                        className="inline-flex min-h-[44px] items-center gap-2 bg-ember px-5 text-sm font-medium text-ink transition-opacity hover:opacity-90"
                      >
                        <Check className="h-4 w-4" aria-hidden="true" />
                        <span>Got it</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleGradeMistake(currentQuizMistake, false)}
                        className="inline-flex min-h-[44px] items-center gap-2 border border-[rgba(255,214,160,0.24)] bg-surface px-5 text-sm text-text transition-colors hover:border-ember"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                        <span>Missed again</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="hairline-t hairline-b py-12">
              <p className="text-base text-text">
                {state.chessMistakes.length === 0
                  ? 'Your Mistake Deck is empty.'
                  : 'No positions due right now.'}
              </p>
              <p className="mt-2 max-w-lg text-sm text-muted">
                {state.chessMistakes.length === 0
                  ? 'Paste a FEN from your post-game analysis along with the move you missed. It will return on a spaced schedule.'
                  : 'Select any saved position below to practice early, or add a new mistake from today’s games.'}
              </p>
              <button
                type="button"
                onClick={() => setShowAddMistake(true)}
                className="mt-6 inline-flex min-h-[44px] items-center border-b border-ember pb-1 text-sm text-text transition-colors hover:text-ember"
              >
                Add your first FEN position
              </button>
            </div>
          )}

          {/* Full Deck List */}
          {state.chessMistakes.length > 0 && (
            <div className="space-y-4 pt-4">
              <h3 className="text-sm text-muted">
                All saved positions ({state.chessMistakes.length})
              </h3>
              <ul className="divide-y divide-white/10 hairline-t hairline-b">
                {state.chessMistakes.map((m) => {
                  const isDue = m.nextReviewDateKey <= todayKey;
                  const isSelected = currentQuizMistake?.id === m.id;
                  return (
                    <li
                      key={m.id}
                      className={`flex flex-wrap items-center justify-between gap-4 py-3.5 ${
                        isSelected ? 'bg-surface/60 px-3 -mx-3' : ''
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setActiveQuizId(m.id);
                          setRevealed(false);
                          setFlipped(false);
                        }}
                        className="flex min-h-[44px] flex-1 flex-col justify-center text-left"
                      >
                        <div className="flex flex-wrap items-center gap-3">
                          <span className="text-sm text-text">
                            {m.theme || 'Tactical / positional mistake'}
                          </span>
                          <span className="font-num text-xs text-muted">
                            {m.sideToMove === 'w' ? 'White' : 'Black'} to move
                          </span>
                          <span
                            className={`font-num text-xs ${
                              isDue ? 'text-ember' : 'text-muted'
                            }`}
                          >
                            {isDue ? 'Due now' : `Next ${m.nextReviewDateKey}`}
                          </span>
                        </div>
                        <p className="mt-1 truncate font-num text-xs text-muted max-w-xl">
                          {m.fen}
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => actions.deleteChessMistake(m.id)}
                        aria-label={`Delete mistake ${m.theme || m.bestMove}`}
                        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-muted transition-colors hover:text-ember"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </section>
      )}

      {/* TAB 2: RATING HISTORY */}
      {activeTab === 'ratings' && (
        <section className="mt-10 space-y-10" aria-label="Rating History">
          {/* Optional Lichess / Chess.com profiles */}
          <div className="flex flex-wrap items-center justify-between gap-4 pb-6 hairline-b">
            <div className="flex flex-wrap items-center gap-6">
              <div>
                <p className="text-xs text-muted">Lichess</p>
                {state.settings.lichessUsername ? (
                  <a
                    href={`https://lichess.org/@/${encodeURIComponent(state.settings.lichessUsername)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-sm text-text hover:text-ember"
                  >
                    @{state.settings.lichessUsername}
                    <ArrowUpRight className="h-3.5 w-3.5 text-muted" />
                  </a>
                ) : (
                  <p className="text-sm text-muted">Not set</p>
                )}
              </div>
              <div>
                <p className="text-xs text-muted">Chess.com</p>
                {state.settings.chessComUsername ? (
                  <a
                    href={`https://www.chess.com/member/${encodeURIComponent(state.settings.chessComUsername)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-sm text-text hover:text-ember"
                  >
                    @{state.settings.chessComUsername}
                    <ArrowUpRight className="h-3.5 w-3.5 text-muted" />
                  </a>
                ) : (
                  <p className="text-sm text-muted">Not set</p>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setLichessDraft(state.settings.lichessUsername);
                setChessComDraft(state.settings.chessComUsername);
                setEditingProfiles((v) => !v);
              }}
              className="inline-flex min-h-[44px] items-center border border-[rgba(255,214,160,0.24)] bg-surface px-4 text-sm text-text hover:border-ember"
            >
              {editingProfiles ? 'Close' : 'Edit usernames'}
            </button>
          </div>

          {editingProfiles && (
            <form
              onSubmit={handleSaveProfiles}
              className="grid gap-4 bg-surface p-5 sm:grid-cols-3 sm:items-end"
            >
              <div>
                <label htmlFor="lichess-user" className="block text-xs text-muted">
                  Lichess username
                </label>
                <input
                  id="lichess-user"
                  type="text"
                  value={lichessDraft}
                  onChange={(e) => setLichessDraft(e.target.value)}
                  placeholder="username"
                  className="mt-1.5 min-h-[44px] w-full border border-[rgba(255,214,160,0.24)] bg-ink px-3 text-sm text-text"
                />
              </div>
              <div>
                <label htmlFor="chesscom-user" className="block text-xs text-muted">
                  Chess.com username
                </label>
                <input
                  id="chesscom-user"
                  type="text"
                  value={chessComDraft}
                  onChange={(e) => setChessComDraft(e.target.value)}
                  placeholder="username"
                  className="mt-1.5 min-h-[44px] w-full border border-[rgba(255,214,160,0.24)] bg-ink px-3 text-sm text-text"
                />
              </div>
              <button
                type="submit"
                className="min-h-[44px] bg-ember px-5 text-sm font-medium text-ink"
              >
                Save usernames
              </button>
            </form>
          )}

          {/* Filter & Chart */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <h2 className="font-title-display text-2xl text-text">Rating Curve</h2>
              <div className="flex flex-wrap gap-2">
                {[{ value: 'all', label: 'All' }, ...PLATFORMS].map((p) => (
                  <button
                    key={p.value}
                    type="button"
                    onClick={() => setRatingPlatformFilter(p.value)}
                    className={`min-h-[44px] px-3 text-xs transition-colors ${
                      ratingPlatformFilter === p.value
                        ? 'border-b-2 border-ember text-text'
                        : 'text-muted hover:text-text'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <RatingChart ratings={filteredRatings} />
          </div>

          {/* Manual Rating Entry */}
          <form
            onSubmit={handleAddRating}
            className="grid gap-4 bg-surface p-5 sm:grid-cols-2 lg:grid-cols-5 lg:items-end"
          >
            <div>
              <label htmlFor="rating-val" className="block text-xs text-muted">
                Rating
              </label>
              <input
                id="rating-val"
                type="number"
                min={100}
                max={3500}
                value={ratingValueInput}
                onChange={(e) => setRatingValueInput(e.target.value)}
                placeholder="1650"
                className="font-num mt-1.5 min-h-[44px] w-full border border-[rgba(255,214,160,0.24)] bg-ink px-3 text-sm text-text"
                required
              />
            </div>
            <div>
              <label htmlFor="rating-platform" className="block text-xs text-muted">
                Platform
              </label>
              <select
                id="rating-platform"
                value={ratingPlatformInput}
                onChange={(e) => setRatingPlatformInput(e.target.value as ChessRating['platform'])}
                className="mt-1.5 min-h-[44px] w-full border border-[rgba(255,214,160,0.24)] bg-ink px-3 text-sm text-text"
              >
                {PLATFORMS.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="rating-tc" className="block text-xs text-muted">
                Time control
              </label>
              <select
                id="rating-tc"
                value={ratingControlInput}
                onChange={(e) =>
                  setRatingControlInput(e.target.value as ChessRating['timeControl'])
                }
                className="mt-1.5 min-h-[44px] w-full border border-[rgba(255,214,160,0.24)] bg-ink px-3 text-sm text-text"
              >
                {TIME_CONTROLS.map((tc) => (
                  <option key={tc.value} value={tc.value}>
                    {tc.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="rating-date" className="block text-xs text-muted">
                Date
              </label>
              <input
                id="rating-date"
                type="date"
                value={ratingDateInput}
                onChange={(e) => setRatingDateInput(e.target.value)}
                className="font-num mt-1.5 min-h-[44px] w-full border border-[rgba(255,214,160,0.24)] bg-ink px-3 text-sm text-text"
              />
            </div>
            <button
              type="submit"
              className="min-h-[44px] bg-ember px-4 text-sm font-medium text-ink transition-opacity hover:opacity-90"
            >
              Log rating
            </button>
          </form>

          {/* Rating Entries List */}
          {filteredRatings.length > 0 && (
            <ul className="divide-y divide-white/10 hairline-t hairline-b">
              {filteredRatings.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-4 py-3">
                  <div className="flex flex-wrap items-baseline gap-4">
                    <span className="font-num text-lg text-text">{r.rating}</span>
                    <span className="text-sm text-muted">
                      {r.platform} · {r.timeControl}
                    </span>
                    <span className="font-num text-xs text-muted">{r.dateKey}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => actions.deleteChessRating(r.id)}
                    aria-label={`Delete rating ${r.rating}`}
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-muted hover:text-ember"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* TAB 3: TRAINING LOG */}
      {activeTab === 'training' && (
        <section className="mt-10 space-y-10" aria-label="Training Log">
          {/* Weekly Breakdown */}
          <div className="space-y-5 pb-8 hairline-b">
            <div className="flex flex-wrap items-baseline justify-between gap-4">
              <div>
                <h2 className="font-title-display text-2xl text-text">
                  This Week&apos;s Training
                </h2>
                <p className="mt-1 text-xs text-muted">
                  Week starting Monday <span className="font-num">{weekStartKey}</span>
                </p>
              </div>
              <p className="font-num text-2xl font-light text-text">
                {formatMinutesCompact(weeklyTraining.totalMinutes)}
              </p>
            </div>

            <div className="space-y-3">
              {weeklyTraining.byType.map((row) => {
                const pct =
                  weeklyTraining.totalMinutes > 0
                    ? Math.round((row.minutes / weeklyTraining.totalMinutes) * 100)
                    : 0;
                return (
                  <div key={row.value} className="space-y-1.5">
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-text">{row.label}</span>
                      <span className="font-num text-xs text-muted">
                        {formatMinutesCompact(row.minutes)} ({pct}%)
                      </span>
                    </div>
                    <div className="h-[2px] w-full bg-white/10">
                      <div
                        className="h-full bg-ember transition-all duration-200"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Log Training Session */}
          <form
            onSubmit={handleAddTraining}
            className="grid gap-4 bg-surface p-5 sm:grid-cols-2 lg:grid-cols-5 lg:items-end"
          >
            <div>
              <label htmlFor="train-type" className="block text-xs text-muted">
                Focus type
              </label>
              <select
                id="train-type"
                value={trainingTypeInput}
                onChange={(e) =>
                  setTrainingTypeInput(e.target.value as ChessTrainingLog['type'])
                }
                className="mt-1.5 min-h-[44px] w-full border border-[rgba(255,214,160,0.24)] bg-ink px-3 text-sm text-text"
              >
                {TRAINING_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="train-mins" className="block text-xs text-muted">
                Duration (minutes)
              </label>
              <input
                id="train-mins"
                type="number"
                min={1}
                max={480}
                value={trainingMinutesInput}
                onChange={(e) => setTrainingMinutesInput(e.target.value)}
                className="font-num mt-1.5 min-h-[44px] w-full border border-[rgba(255,214,160,0.24)] bg-ink px-3 text-sm text-text"
                required
              />
            </div>
            <div>
              <label htmlFor="train-date" className="block text-xs text-muted">
                Date
              </label>
              <input
                id="train-date"
                type="date"
                value={trainingDateInput}
                onChange={(e) => setTrainingDateInput(e.target.value)}
                className="font-num mt-1.5 min-h-[44px] w-full border border-[rgba(255,214,160,0.24)] bg-ink px-3 text-sm text-text"
              />
            </div>
            <div>
              <label htmlFor="train-notes" className="block text-xs text-muted">
                Notes
              </label>
              <input
                id="train-notes"
                type="text"
                value={trainingNotesInput}
                onChange={(e) => setTrainingNotesInput(e.target.value)}
                placeholder="Lucena & Philidor positions"
                className="mt-1.5 min-h-[44px] w-full border border-[rgba(255,214,160,0.24)] bg-ink px-3 text-sm text-text"
              />
            </div>
            <button
              type="submit"
              className="min-h-[44px] bg-ember px-4 text-sm font-medium text-ink transition-opacity hover:opacity-90"
            >
              Log session
            </button>
          </form>

          {/* Session History */}
          {state.chessTraining.length === 0 ? (
            <div className="hairline-t hairline-b py-10">
              <p className="text-sm text-text">No training sessions logged yet.</p>
              <p className="mt-1.5 text-sm text-muted">
                Log tactics, endgames, openings, games, or analysis above to track your weekly balance.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-white/10 hairline-t hairline-b">
              {state.chessTraining.map((log) => (
                <li key={log.id} className="flex items-center justify-between gap-4 py-3.5">
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-baseline gap-3">
                      <span className="text-sm capitalize text-text">{log.type}</span>
                      <span className="font-num text-sm text-ember">
                        {formatMinutesCompact(log.durationMinutes)}
                      </span>
                      <span className="font-num text-xs text-muted">{log.dateKey}</span>
                    </div>
                    {log.notes && <p className="text-xs text-muted">{log.notes}</p>}
                  </div>
                  <button
                    type="button"
                    onClick={() => actions.deleteChessTraining(log.id)}
                    aria-label={`Delete ${log.type} session`}
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-muted hover:text-ember"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
