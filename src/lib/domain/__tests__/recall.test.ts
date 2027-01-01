import { describe, expect, it } from 'vitest';
import type { Paper } from '@/lib/schemas';
import {
  buildPaperRecallSchedule,
  getDuePaperRecalls,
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
});
