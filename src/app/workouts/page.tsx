import type { Metadata } from 'next';
import { WorkoutsView } from '@/components/workouts/WorkoutsView';

export const metadata: Metadata = {
  title: 'Workout Routine — 2027 Second Brain',
  robots: { index: false, follow: false },
};

export default function WorkoutsPage() {
  return <WorkoutsView />;
}
