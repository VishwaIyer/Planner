'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ClipboardPaste,
  Clock,
  Trash2,
} from 'lucide-react';
import { useSecondBrain } from '@/lib/store/useSecondBrain';
import type { AgentMission, AgentMissionStage } from '@/lib/schemas';

const COLUMNS: Array<{ stage: AgentMissionStage; label: string }> = [
  { stage: 'ready', label: 'Ready' },
  { stage: 'sent', label: 'Sent' },
  { stage: 'reply_in', label: 'Reply in' },
  { stage: 'reviewed', label: 'Reviewed' },
];

function formatElapsedWait(iso: string | null, nowMs: number): string {
  if (!iso) return '—';
  const start = new Date(iso).getTime();
  if (Number.isNaN(start)) return '—';
  const diffSec = Math.max(0, Math.floor((nowMs - start) / 1000));
  if (diffSec < 60) return 'just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  if (hrs < 24) return remMins > 0 ? `${hrs}h ${remMins}m` : `${hrs}h`;
  const days = Math.floor(hrs / 24);
  return `${days}d ${hrs % 24}h`;
}

interface MissionBoardProps {
  onOpenReply: (missionId: string) => void;
  onStartNewMission: () => void;
}

export function MissionBoard({ onOpenReply, onStartNewMission }: MissionBoardProps) {
  const { state, actions } = useSecondBrain();
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const agentMap = useMemo(
    () => new Map(state.agents.map((a) => [a.id, a])),
    [state.agents]
  );

  const moveStage = (mission: AgentMission, delta: -1 | 1) => {
    const idx = COLUMNS.findIndex((c) => c.stage === mission.stage);
    const nextCol = COLUMNS[idx + delta];
    if (!nextCol) return;

    const nowIso = new Date().toISOString();
    actions.upsertAgentMission({
      ...mission,
      stage: nextCol.stage,
      sentAt: nextCol.stage === 'sent' && !mission.sentAt ? nowIso : mission.sentAt,
      replyReceivedAt:
        nextCol.stage === 'reply_in' && !mission.replyReceivedAt
          ? nowIso
          : mission.replyReceivedAt,
      updatedAt: nowIso,
    });
  };

  if (state.agentMissions.length === 0) {
    return (
      <section className="hairline-t hairline-b py-14" aria-label="Mission Board">
        <p className="font-title-display text-2xl text-text">No missions in flight.</p>
        <p className="mt-2 max-w-lg text-sm leading-relaxed text-muted">
          When you send a prompt to Claude, Gemini Pro, or Muse from the Round-Trip Builder, it tracks here across Ready, Sent, Reply in, and Reviewed.
        </p>
        <button
          type="button"
          onClick={onStartNewMission}
          className="mt-6 inline-flex min-h-[44px] items-center border-b border-ember pb-1 text-sm text-text transition-colors hover:text-ember"
        >
          Build your first mission
        </button>
      </section>
    );
  }

  return (
    <section className="space-y-6" aria-label="Mission Board">
      <div>
        <h2 className="font-title-display text-2xl text-text">Mission Board</h2>
        <p className="mt-1 text-sm text-muted">
          Track which agent holds each mission and how long it has been waiting.
        </p>
      </div>

      <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-4">
        {COLUMNS.map((col, colIdx) => {
          const items = state.agentMissions.filter((m) => m.stage === col.stage);
          const needsAttention = col.stage === 'sent' || col.stage === 'reply_in';

          return (
            <div key={col.stage} className="space-y-4">
              <div className="flex items-baseline justify-between pb-3 hairline-b">
                <h3 className="text-sm font-medium text-text">{col.label}</h3>
                <span
                  className={`font-num text-xs ${
                    needsAttention && items.length > 0 ? 'text-ember' : 'text-muted'
                  }`}
                >
                  {items.length}
                </span>
              </div>

              {items.length === 0 ? (
                <p className="py-4 text-xs text-muted">None</p>
              ) : (
                <ul className="divide-y divide-white/10">
                  {items.map((mission) => {
                    const agent = agentMap.get(mission.agentId);
                    const referenceTime =
                      mission.stage === 'sent'
                        ? mission.sentAt ?? mission.createdAt
                        : mission.stage === 'reply_in'
                          ? mission.replyReceivedAt ?? mission.updatedAt
                          : mission.updatedAt;

                    return (
                      <li key={mission.id} className="py-4 space-y-3">
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2 text-xs text-muted">
                            <span className="inline-flex items-center gap-1.5">
                              <span
                                className="h-2 w-2 rounded-full"
                                style={{ backgroundColor: agent?.color ?? '#FF7A1A' }}
                                aria-hidden="true"
                              />
                              <span>{agent?.name ?? 'Agent'}</span>
                            </span>
                            <span className="inline-flex items-center gap-1 font-num">
                              <Clock className="h-3 w-3" aria-hidden="true" />
                              {formatElapsedWait(referenceTime, nowMs)}
                            </span>
                          </div>

                          <p className="text-sm font-medium text-text leading-snug">
                            {mission.title}
                          </p>

                          {mission.parsedReply?.summary && (
                            <p className="text-xs text-muted line-clamp-2">
                              {mission.parsedReply.summary}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-1 pt-1">
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => moveStage(mission, -1)}
                              disabled={colIdx === 0}
                              aria-label={`Move ${mission.title} to previous stage`}
                              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center border border-[rgba(255,214,160,0.16)] bg-surface text-muted transition-colors hover:border-ember hover:text-text disabled:opacity-30"
                            >
                              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveStage(mission, 1)}
                              disabled={colIdx === COLUMNS.length - 1}
                              aria-label={`Move ${mission.title} to next stage`}
                              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center border border-[rgba(255,214,160,0.16)] bg-surface text-muted transition-colors hover:border-ember hover:text-text disabled:opacity-30"
                            >
                              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>

                          <div className="flex items-center gap-1">
                            {mission.stage !== 'reviewed' && (
                              <button
                                type="button"
                                onClick={() => onOpenReply(mission.id)}
                                className="inline-flex min-h-[44px] items-center gap-1.5 border border-[rgba(255,214,160,0.24)] bg-surface px-3 text-xs text-text hover:border-ember hover:text-ember"
                              >
                                <ClipboardPaste className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Reply</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => actions.deleteAgentMission(mission.id)}
                              aria-label={`Delete mission ${mission.title}`}
                              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-muted hover:text-ember"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
