import type { Metadata } from 'next';
import { GymView } from '@/components/gym/GymView';

export const metadata: Metadata = {
  title: 'Gym — 2027 Second Brain',
  robots: { index: false, follow: false },
};

export default function WorkoutsPage() {
  return <GymView />;
}
