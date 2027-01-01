import { Suspense } from 'react';
import { ChessView } from '@/components/chess/ChessView';

export default function ChessPage() {
  return (
    <Suspense fallback={<div className="min-h-[60vh]" />}>
      <ChessView />
    </Suspense>
  );
}
