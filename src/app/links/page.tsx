import type { Metadata } from 'next';
import { LinksView } from '@/components/links/LinksView';

export const metadata: Metadata = {
  title: 'Tech Links — 2027 Second Brain',
  robots: { index: false, follow: false },
};

export default function LinksPage() {
  return <LinksView />;
}
