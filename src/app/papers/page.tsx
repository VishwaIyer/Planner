import { EmptySection } from '@/components/shared/EmptySection';

export default function Page() {
  return (
    <EmptySection
      title="Research papers"
      phase={6}
      description="Add papers by arXiv ID, DOI, or URL through an SSRF-safe server route, with five-line notes and 3/14/45-day recall."
    />
  );
}
