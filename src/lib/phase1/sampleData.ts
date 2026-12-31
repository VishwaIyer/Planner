export type SampleEnergy = 'deep' | 'light';

export interface SampleBlock {
  id: string;
  title: string;
  goalLabel: string;
  estimateMinutes: number;
  actualMinutes: number;
  energy: SampleEnergy;
  isThreeThatMatter: boolean;
  done: boolean;
  reason: string;
}

/**
 * CLEARLY LABELLED SAMPLE DATA — PHASE 1 PREVIEW ONLY.
 * Used exclusively so Vishwa can compare the two Today layouts with realistic proportions.
 * Replaced by Firestore + honest empty states in Phase 2.
 */
export const PHASE1_SAMPLE_CAPACITY_MINUTES = 360; // 6h weekday capacity

export const PHASE1_SAMPLE_BLOCKS: SampleBlock[] = [
  {
    id: 'sample-1',
    title: 'Ship RAG evaluation harness benchmark write-up',
    goalLabel: 'AI job in Ireland',
    estimateMinutes: 90,
    actualMinutes: 52,
    energy: 'deep',
    isThreeThatMatter: true,
    done: false,
    reason: 'Highest-priority goal and adds direct portfolio proof for Ireland EUR 100k+ roles.',
  },
  {
    id: 'sample-2',
    title: 'Java contest problem set: graph shortest paths',
    goalLabel: 'Programming contest · 14 Mar',
    estimateMinutes: 60,
    actualMinutes: 0,
    energy: 'deep',
    isThreeThatMatter: true,
    done: false,
    reason: 'Fixed deadline in 10 weeks; keeps timed Java fluency sharp.',
  },
  {
    id: 'sample-3',
    title: 'Draft outreach notes for three Cork SMB leads',
    goalLabel: 'AI consulting',
    estimateMinutes: 45,
    actualMinutes: 0,
    energy: 'light',
    isThreeThatMatter: true,
    done: false,
    reason: 'Consulting has gone 4 days without touch; light block breaks up deep work.',
  },
  {
    id: 'sample-4',
    title: 'Cut 60s rough timeline for weekend tech reel',
    goalLabel: 'Content & video',
    estimateMinutes: 45,
    actualMinutes: 0,
    energy: 'light',
    isThreeThatMatter: false,
    done: false,
    reason: 'Keeps weekly publishing cadence steady without displacing top goal.',
  },
  {
    id: 'sample-5',
    title: 'Review 8 missed endgame positions in mistake deck',
    goalLabel: 'Chess',
    estimateMinutes: 30,
    actualMinutes: 0,
    energy: 'light',
    isThreeThatMatter: false,
    done: false,
    reason: 'Spaced review due today ahead of February chess AI hackathon.',
  },
  {
    id: 'sample-6',
    title: 'Clean up Spring Boot microservice README & arch diagram',
    goalLabel: 'AI job in Ireland',
    estimateMinutes: 35,
    actualMinutes: 35,
    energy: 'light',
    isThreeThatMatter: false,
    done: true,
    reason: 'Small closing pass to turn existing backend work into recruiter-ready proof.',
  },
];

export const PHASE1_FIXED_POINTS = [
  { label: 'UCC chess AI hackathon', when: 'Feb 2027 · Date TBD' },
  { label: 'Programming contest (Java)', when: '14 Mar 2027' },
  { label: 'MSc AI & Data Science ends', when: 'Sep 2027' },
];
