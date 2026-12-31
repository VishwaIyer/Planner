import type { Metadata } from 'next';
import { GuidesView } from '@/components/guides/GuidesView';

export const metadata: Metadata = {
  title: 'Guides — 2027 Second Brain',
  robots: { index: false, follow: false },
};

export default function GuidesPage() {
  return <GuidesView />;
}
