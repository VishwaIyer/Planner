import type { Metadata } from 'next';
import { RoadmapsView } from '@/components/roadmaps/RoadmapsView';

export const metadata: Metadata = {
  title: 'Roadmaps — 2027 Second Brain',
  robots: { index: false, follow: false },
};

export default function RoadmapsPage() {
  return <RoadmapsView />;
}
