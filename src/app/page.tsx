import { Suspense } from 'react';
import { TodayExperience } from '@/components/today/TodayExperience';

export default function TodayPage() {
  return (
    <Suspense fallback={<div className="min-h-[60vh] bg-ink" />}>
      <TodayExperience />
    </Suspense>
  );
}
