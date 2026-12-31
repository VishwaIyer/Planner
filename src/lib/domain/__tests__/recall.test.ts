import { describe, expect, it } from 'vitest';
import type { ChessMistake, Paper } from '@/lib/schemas';
import {
  buildPaperRecallSchedule,
  getDueChessMistakes,
  getDuePaperRecalls,
  reviewChessMistake,
} from '../recall';

describe('recall schedules', () => {
  it('builds 3/14/45 day recall schedule for papers and surfaces due recalls', () => {
    const schedule = buildPaperRecallSchedule('2027-02-01');
    expect(schedule).toEqual({
      day3: '2027-02-04',
      day14: '2027-02-15',
      day45: '2027-03-18',
    });

    const paper: Paper = {
      id: 'p1',
      title: 'Attention Is All You Need',
      authors: ['Vaswani et al.'],
      year: 2017,
      venue: 'NeurIPS',
      sourceType: 'reading',
      arxivId: '1706.03762',
      doi: '',
      url: 'https://arxiv.org/abs/1706.03762',
      abstract: '',
      stage: 'understood',
      fiveLineNote: { problem: '', idea: '', evidence: '', weakness: '', howToUse: '' },
      recallSchedule: schedule,
      recallCompleted: { day3: false, day14: false, day45: false },
      draftNotes: '',
      tags: [],
      createdAt: '2027-02-01T10:00:00Z',
      updatedAt: '2027-02-01T10:00:00Z',
    };

    expect(getDuePaperRecalls([paper], '2027-02-03')).toHaveLength(0);
    const dueOnFeb4 = getDuePaperRecalls([paper], '2027-02-04');
    expect(dueOnFeb4).toHaveLength(1);
    expect(dueOnFeb4[0]?.slot).toBe('day3');
  });

  it('updates SM-2 spaced repetition intervals for chess FEN mistakes', () => {
    const mistake: ChessMistake = {
      id: 'cm1',
      fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3',
      sideToMove: 'b',
      playedMove: 'd6',
      bestMove: 'Nf6',
      theme: 'development',
      notes: '',
      intervalDays: 1,
      easeFactor: 2.5,
      repetitions: 0,
      nextReviewDateKey: '2027-01-10',
      lastReviewedAt: null,
      createdAt: '2027-01-09T10:00:00Z',
    };

    expect(getDueChessMistakes([mistake], '2027-01-10')).toHaveLength(1);

    const pass1 = reviewChessMistake(mistake, 4, '2027-01-10');
    expect(pass1.repetitions).toBe(1);
    expect(pass1.intervalDays).toBe(1);
    expect(pass1.nextReviewDateKey).toBe('2027-01-11');

    const pass2 = reviewChessMistake(pass1, 5, '2027-01-11');
    expect(pass2.repetitions).toBe(2);
    expect(pass2.intervalDays).toBe(6);
    expect(pass2.nextReviewDateKey).toBe('2027-01-17');

    const fail = reviewChessMistake(pass2, 1, '2027-01-17');
    expect(fail.repetitions).toBe(0);
    expect(fail.intervalDays).toBe(1);
  });
});
