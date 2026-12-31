import { useEffect, useState } from 'react';
import { EmberField } from './components/canvas/EmberField';
import { AppShell, NAV_ITEMS, type AppViewId } from './components/shell/AppShell';
import { ClockProvider, useClock } from './lib/time/ClockContext';
import { EmptyPhaseView } from './views/EmptyPhaseView';
import { SettingsView } from './views/SettingsView';
import { TodayView } from './views/TodayView';

function readInitialViewFromHash(): AppViewId {
  if (typeof window === 'undefined') {
    return 'today';
  }
  const raw = window.location.hash.replace(/^#/, '').toLowerCase();
  const match = NAV_ITEMS.find((item) => item.id === raw);
  return match ? match.id : 'today';
}

function ForgeWorkspace() {
  const [activeView, setActiveView] = useState<AppViewId>(
    readInitialViewFromHash,
  );
  const { newYearPhase } = useClock();

  useEffect(() => {
    const onHashChange = () => {
      setActiveView(readInitialViewFromHash());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const handleSelectView = (view: AppViewId) => {
    setActiveView(view);
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', `#${view}`);
    }
  };

  return (
    <div className="relative min-h-[100dvh] bg-[#0A0807] text-[#F4EDE6]">
      <EmberField newYearPhase={newYearPhase} />

      <AppShell activeView={activeView} onSelectView={handleSelectView}>
        {activeView === 'today' && <TodayView />}
        {activeView === 'roadmaps' && (
          <EmptyPhaseView
            eyebrow="Roadmaps · Empty"
            title="No roadmaps imported yet"
            description="Place your raw HTML, PDF, Word, and Markdown files in roadmaps/raw/ for Phase 2 validation, import, and scheduling."
          />
        )}
        {activeView === 'trajectory' && (
          <EmptyPhaseView
            eyebrow="2027 Timeline"
            title="Trajectory arrives in Phase 5"
            description="The 12-month timeline, editable milestones, yearly goals, and skill progress will populate from real roadmap data in Phase 5."
          />
        )}
        {activeView === 'resources' && (
          <EmptyPhaseView
            eyebrow="Resource Index"
            title="No roadmap links loaded yet"
            description="Every link extracted verbatim from your imported roadmaps will be searchable and filterable here in Phase 4."
          />
        )}
        {activeView === 'settings' && (
          <SettingsView onNavigateToday={() => handleSelectView('today')} />
        )}
      </AppShell>
    </div>
  );
}

export function App() {
  return (
    <ClockProvider>
      <ForgeWorkspace />
    </ClockProvider>
  );
}
