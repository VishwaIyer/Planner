import type { Metadata } from 'next';
import { HabitsView } from '@/components/habits/HabitsView';

export const metadata: Metadata = {
  title: 'Habits — 2027 Second Brain',
  robots: { index: false, follow: false },
};

export default function HabitsPage() {
  return <HabitsView />;
}
