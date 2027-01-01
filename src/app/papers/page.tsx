import type { Metadata } from 'next';
import { PapersView } from '@/components/papers/PapersView';

export const metadata: Metadata = {
  title: 'Research Papers — 2027 Second Brain',
  robots: { index: false, follow: false },
};

export default function PapersPage() {
  return <PapersView />;
}
