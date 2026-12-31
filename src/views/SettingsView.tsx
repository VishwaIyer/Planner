import { Sparkles } from 'lucide-react';
import { useClock } from '../lib/time/ClockContext';

interface SettingsViewProps {
  onNavigateToday: () => void;
}

export function SettingsView({ onNavigateToday }: SettingsViewProps) {
  const { startNewYearReplay } = useClock();

  const handleReplay = () => {
    onNavigateToday();
    startNewYearReplay(0);
  };

  return (
    <div className="mx-auto w-full max-w-2xl space-y-6 py-2">
      <header className="border-b border-[#F4EDE6]/10 pb-4">
        <p className="font-clock text-xs uppercase tracking-[0.16em] text-[#A89A8E]">
          Configuration
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-[-0.01em] text-[#F4EDE6]">
          Settings
        </h1>
      </header>

      {/* Active Phase 1 Control: Replay New Year */}
      <section
        aria-labelledby="replay-new-year-heading"
        className="rounded-xl border border-[#F4EDE6]/10 bg-[#120E0C] p-5"
      >
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="space-y-1">
            <h2
              id="replay-new-year-heading"
              className="text-base font-medium text-[#F4EDE6]"
            >
              New Year Sequence
            </h2>
            <p className="text-sm leading-relaxed text-[#A89A8E]">
              Simulates 31 December 2026 from 23:59:50: the interface dims into
              midnight, the clock flares at 00:00, embers burst, all 365 marks
              sweep around the ring, and 1 January ignites.
            </p>
          </div>
          <button
            type="button"
            onClick={handleReplay}
            data-testid="replay-new-year-button"
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-[#FF6B1A]/50 bg-[#181310] px-4 py-2.5 text-sm font-medium text-[#FFB067] transition-opacity hover:opacity-90"
          >
            <Sparkles size={16} strokeWidth={1.6} />
            <span>Replay New Year</span>
          </button>
        </div>
      </section>

      {/* Honest placeholders for Phase 2 / Phase 5 settings (zero fake controls or mock data) */}
      <section
        aria-labelledby="upcoming-settings-heading"
        className="rounded-xl border border-[#F4EDE6]/10 bg-[#120E0C]/60 p-5"
      >
        <h2
          id="upcoming-settings-heading"
          className="text-sm font-medium text-[#F4EDE6]"
        >
          Study Hours, Date Overrides & Backup
        </h2>
        <p className="mt-1.5 text-xs leading-relaxed text-[#A89A8E]">
          Default weekly capacity (6h Mon–Fri, 8h Sat–Sun · 46h/week), custom
          per-date overrides, roadmap import, and full JSON export/restore will
          be wired in Phases 2 and 5.
        </p>
      </section>
    </div>
  );
}
