'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useSecondBrain } from '@/lib/store/useSecondBrain';
import { AgentRegistry } from './AgentRegistry';
import { RecipesLibrary } from './RecipesLibrary';
import { RoundTripBuilder } from './RoundTripBuilder';
import { MissionBoard } from './MissionBoard';

type AgentsTab = 'roundtrip' | 'missions' | 'recipes' | 'registry';

export function AgentsControlRoom() {
  const { state } = useSecondBrain();
  const [activeTab, setActiveTab] = useState<AgentsTab>('roundtrip');
  const [selectedRecipeId, setSelectedRecipeId] = useState<string | null>(null);
  const [selectedMissionId, setSelectedMissionId] = useState<string | null>(null);

  // Allow deep-linking from Command Bar (e.g. /agents?recipe=recipe-tuf-dsa-breakdown)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const recParam = params.get('recipe');
    const tabParam = params.get('tab');
    if (recParam) {
      setSelectedRecipeId(recParam);
      setActiveTab('roundtrip');
    } else if (
      tabParam === 'roundtrip' ||
      tabParam === 'missions' ||
      tabParam === 'recipes' ||
      tabParam === 'registry'
    ) {
      setActiveTab(tabParam);
    }
  }, []);

  const waitingMissionsCount = useMemo(
    () =>
      state.agentMissions.filter((m) => m.stage === 'sent' || m.stage === 'reply_in').length,
    [state.agentMissions]
  );

  const missingAgentUrlCount = useMemo(
    () => state.agents.filter((a) => !a.url.trim()).length,
    [state.agents]
  );

  const handleSelectRecipe = (recipeId: string) => {
    setSelectedRecipeId(recipeId);
    setActiveTab('roundtrip');
  };

  const handleOpenReply = (missionId: string) => {
    setSelectedMissionId(missionId);
    setActiveTab('roundtrip');
  };

  return (
    <div className="mx-auto w-full max-w-6xl px-6 py-10 lg:px-12 lg:py-14">
      {/* Header */}
      <header className="flex flex-col gap-4 pb-8 hairline-b md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="font-title-wide text-[clamp(2rem,4.5vw,3.25rem)] leading-[1.05] text-text">
            Agents Control Room
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted">
            Coordinate Claude, Gemini Pro, and Muse with structured recipes, explicit context review, and Zod-validated JSON replies. Zero paid API calls.
          </p>
        </div>

        <p className="font-num text-xs text-muted">
          Transport: Copy &amp; Open (v1)
        </p>
      </header>

      {/* Tabs */}
      <nav
        aria-label="Agents sections"
        role="tablist"
        className="flex flex-wrap gap-6 hairline-b pt-2"
      >
        {(
          [
            {
              id: 'roundtrip' as const,
              label: 'Round-Trip Builder',
              badge: null,
              needsYou: false,
            },
            {
              id: 'missions' as const,
              label: 'Mission Board',
              badge:
                waitingMissionsCount > 0
                  ? `${waitingMissionsCount} waiting`
                  : `${state.agentMissions.length}`,
              needsYou: waitingMissionsCount > 0,
            },
            {
              id: 'recipes' as const,
              label: 'Recipes Library',
              badge: `${state.agentRecipes.length}`,
              needsYou: false,
            },
            {
              id: 'registry' as const,
              label: 'Agent Registry',
              badge:
                missingAgentUrlCount > 0
                  ? `${missingAgentUrlCount} needs URL`
                  : `${state.agents.length}`,
              needsYou: missingAgentUrlCount > 0,
            },
          ] as const
        ).map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex min-h-[44px] items-center gap-2.5 border-b-2 px-1 text-sm transition-colors ${
                active
                  ? 'border-ember text-text'
                  : 'border-transparent text-muted hover:text-text'
              }`}
            >
              <span>{tab.label}</span>
              {tab.badge && (
                <span
                  className={`font-num text-xs ${
                    tab.needsYou ? 'text-ember' : 'text-muted'
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Active View */}
      <div className="mt-10">
        {activeTab === 'roundtrip' && (
          <RoundTripBuilder
            initialRecipeId={selectedRecipeId}
            initialMissionId={selectedMissionId}
            onMissionCreated={(id) => setSelectedMissionId(id)}
          />
        )}

        {activeTab === 'missions' && (
          <MissionBoard
            onOpenReply={handleOpenReply}
            onStartNewMission={() => setActiveTab('roundtrip')}
          />
        )}

        {activeTab === 'recipes' && (
          <RecipesLibrary onSelectRecipe={handleSelectRecipe} />
        )}

        {activeTab === 'registry' && <AgentRegistry />}
      </div>
    </div>
  );
}
