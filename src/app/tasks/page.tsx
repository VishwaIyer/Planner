import { EmptySection } from '@/components/shared/EmptySection';

export default function Page() {
  return (
    <EmptySection
      title="Tasks"
      phase={2}
      description="One pool holding every roadmap step and manual task, with Board (Pool, This week, Today, Doing, Done), List filters, and one-line quick add."
    />
  );
}
