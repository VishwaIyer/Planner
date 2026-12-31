import {
  CalendarRange,
  Compass,
  Flame,
  Library,
  SlidersHorizontal,
  type LucideIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { useClock } from '../../lib/time/ClockContext';
import { formatHumanDate } from '../../lib/time/localDate';

export type AppViewId =
  | 'today'
  | 'roadmaps'
  | 'trajectory'
  | 'resources'
  | 'settings';

export interface NavItem {
  id: AppViewId;
  label: string;
  icon: LucideIcon;
}

export const NAV_ITEMS: readonly NavItem[] = [
  { id: 'today', label: 'Today', icon: Flame },
  { id: 'roadmaps', label: 'Roadmaps', icon: Compass },
  { id: 'trajectory', label: 'Trajectory', icon: CalendarRange },
  { id: 'resources', label: 'Resources', icon: Library },
  { id: 'settings', label: 'Settings', icon: SlidersHorizontal },
];

interface AppShellProps {
  activeView: AppViewId;
  onSelectView: (view: AppViewId) => void;
  children: ReactNode;
}

export function AppShell({
  activeView,
  onSelectView,
  children,
}: AppShellProps) {
  const { todayDate, newYearPhase, skipNewYearSequence } = useClock();
  const todayHuman = formatHumanDate(todayDate);

  const chromeOpacity =
    newYearPhase.kind !== 'idle' ? newYearPhase.chromeOpacity : 1;

  return (
    <div className="relative z-10 flex min-h-[100dvh] flex-col">
      {/* Top Header (Full top nav on >= md desktop, minimal brand header on < md mobile) */}
      <header
        style={{ opacity: chromeOpacity }}
        className="sticky top-0 z-20 border-b border-[#F4EDE6]/10 bg-[#0A0807]/85 backdrop-blur-md transition-opacity duration-200"
      >
        <div className="mx-auto flex h-12 max-w-6xl items-center justify-between px-4 md:h-14 md:px-8">
          {/* Brand Wordmark */}
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className="inline-block h-2 w-2 rounded-full bg-[#FF6B1A]"
            />
            <span className="font-clock text-sm font-semibold uppercase tracking-[0.2em] text-[#F4EDE6]">
              Ember 27
            </span>
          </div>

          {/* Desktop / Laptop Top Navigation (>= 768px) */}
          <nav
            aria-label="Primary navigation"
            data-testid="desktop-top-nav"
            className="hidden items-center gap-1 md:flex"
          >
            {NAV_ITEMS.map((item) => {
              const isActive = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectView(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  data-testid={`nav-desktop-${item.id}`}
                  className={`relative rounded-md px-3.5 py-1.5 text-sm font-medium transition-opacity duration-150 ${
                    isActive
                      ? 'text-[#F4EDE6]'
                      : 'text-[#A89A8E] hover:text-[#F4EDE6]'
                  }`}
                >
                  {item.label}
                  <span
                    aria-hidden="true"
                    style={{
                      opacity: isActive ? 1 : 0,
                      transform: isActive ? 'scaleX(1)' : 'scaleX(0.4)',
                    }}
                    className="absolute inset-x-3 bottom-0 h-[1.5px] bg-[#FF6B1A] transition-all duration-150"
                  />
                </button>
              );
            })}
          </nav>

          {/* Live Today Pill */}
          <div
            data-testid="header-live-date"
            className="font-clock text-xs tracking-[0.06em] text-[#A89A8E]"
          >
            {todayHuman.full}
          </div>
        </div>
      </header>

      {/* Active New Year Sequence Floating Controls (never dimmed so Skip is always crisp & accessible) */}
      {newYearPhase.kind !== 'idle' && (
        <div
          role="region"
          aria-label="New Year sequence controls"
          data-testid="new-year-banner"
          className="fixed right-4 top-14 z-40 flex items-center gap-3 rounded-full border border-[#F4EDE6]/15 bg-[#120E0C]/95 px-3.5 py-1.5 shadow-lg md:right-8 md:top-16"
        >
          <span className="font-clock text-xs uppercase tracking-[0.14em] text-[#FFB067]">
            {newYearPhase.mode === 'replay' ? 'Replay · ' : ''}
            {newYearPhase.kind === 'dimming'
              ? `T-${newYearPhase.secondsRemaining}s`
              : 'Happy 2027'}
          </span>
          <button
            type="button"
            onClick={skipNewYearSequence}
            data-testid="skip-new-year-button"
            className="rounded-full border border-[#F4EDE6]/20 bg-[#181310] px-2.5 py-0.5 text-xs font-medium text-[#F4EDE6] transition-opacity hover:opacity-85"
          >
            Skip
          </button>
        </div>
      )}

      {/* Main View Content */}
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 pb-20 pt-3 md:px-8 md:pb-10 md:pt-8">
        {children}
      </main>

      {/* Mobile Bottom Navigation (< 768px, e.g. 390x844 phone) */}
      <nav
        aria-label="Mobile primary navigation"
        data-testid="mobile-bottom-nav"
        style={{ opacity: chromeOpacity }}
        className="fixed inset-x-0 bottom-0 z-20 border-t border-[#F4EDE6]/10 bg-[#0A0807]/92 pb-[env(safe-area-inset-bottom)] backdrop-blur-md transition-opacity duration-200 md:hidden"
      >
        <div className="mx-auto grid h-14 max-w-md grid-cols-5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectView(item.id)}
                aria-current={isActive ? 'page' : undefined}
                data-testid={`nav-mobile-${item.id}`}
                className={`relative flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-opacity ${
                  isActive ? 'text-[#F4EDE6]' : 'text-[#A89A8E]'
                }`}
              >
                <span
                  aria-hidden="true"
                  style={{
                    opacity: isActive ? 1 : 0,
                    transform: isActive ? 'scaleX(1)' : 'scaleX(0.3)',
                  }}
                  className="absolute inset-x-4 top-0 h-[1.5px] bg-[#FF6B1A] transition-all duration-150"
                />
                <Icon
                  size={17}
                  strokeWidth={1.5}
                  className={isActive ? 'text-[#FF6B1A]' : 'text-[#A89A8E]'}
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
