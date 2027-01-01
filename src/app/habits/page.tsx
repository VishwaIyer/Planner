import type { Metadata } from 'next';
import { HabitsFoodView } from '@/components/habits/HabitsFoodView';

export const metadata: Metadata = {
  title: 'Habits & food — 2027 Second Brain',
  robots: { index: false, follow: false },
};

export default function HabitsPage() {
  return <HabitsFoodView />;
}
