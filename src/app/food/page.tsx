import type { Metadata } from 'next';
import { FoodView } from '@/components/food/FoodView';

export const metadata: Metadata = {
  title: 'Food — 2027 Second Brain',
  robots: { index: false, follow: false },
};

export default function FoodPage() {
  return <FoodView />;
}
