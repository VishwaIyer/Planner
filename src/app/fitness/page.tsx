import type { Metadata } from 'next';
import { FitnessView } from '@/components/fitness/FitnessView';

export const metadata: Metadata = {
  title: 'Fitness Regime — 2027 Second Brain',
  robots: { index: false, follow: false },
};

export default function FitnessPage() {
  return <FitnessView />;
}
