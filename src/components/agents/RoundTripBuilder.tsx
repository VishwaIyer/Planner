'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  ClipboardPaste,
  Copy,
  ExternalLink,
  Layers,
  ShieldCheck,
} from 'lucide-react';
import { buildOutlines, getNextCourseTasks } from '@/lib/domain/courses';
import { isOpen } from '@/lib/domain/tasks';
import { useSecondBrain, makeId } from '@/lib/store/useSecondBrain';
import type { AgentMission, AgentReplyPayload } from '@/lib/schemas';
import {
  CopyAndOpenTransport,
  parseAgentReply,
  renderAgentPrompt,
} from '@/lib/domain/agentTransport';
import { computeSafeToSpend, formatMinorUnits } from '@/lib/domain/budget';
import { getDublinParts } from '@/lib/domain/time';

const transport = new CopyAndOpenTransport();

interface RoundTripBuilderProps {
  initialRecipeId: string | null;
  initialMissionId: string | null;
  onMissionCreated?: (missionId: string) => void;
}

export function RoundTripBuilder({
  initialRecipeId,
  initialMissionId,
  onMissionCreated,
}: RoundTripBuilderProps) {
  const { state, actions } = useSecondBrain();
  const todayKey = useMemo(() => getDublinParts().dateKey, []);
  const monthKey = todayKey.slice(0, 7);

  // Recipe & Agent selection
  const [recipeId, setRecipeId] = useState<string>(
    initialRecipeId ?? state.agentRecipes[0]?.id ?? ''
  );
  const selectedRecipe = useMemo(
    () => state.agentRecipes.find((r) => r.id === recipeId) ?? state.agentRecipes[0] ?? null,
    [state.agentRecipes, recipeId]
  );

  const [agentId, setAgentId] = useState<string>(
    selectedRecipe?.recommendedAgentId ?? state.agents[0]?.id ?? ''
  );

  // Store item pickers for template variables
  const [selectedTaskId, setSelectedTaskId] = useState('');
  const [selectedStepKey, setSelectedStepKey] = useState('');
  const [selectedPaperId, setSelectedPaperId] = useState('');
  const [selectedContentId, setSelectedContentId] = useState('');
  const [selectedClientId, setSelectedClientId] = useState('');
  const [selectedCareerId, setSelectedCareerId] = useState('');
  const [selectedMistakeId, setSelectedMistakeId] = useState('');
  const [selectedGoalId, setSelectedGoalId] = useState('');
  const [customContext, setCustomContext] = useState('');

  // Hard privacy gate: ALWAYS unchecked by default, resets when recipe changes
  const [includeBudget, setIncludeBudget] = useState(false);

  // Prompt override & transport feedback
  const [promptOverride, setPromptOverride] = useState<string | null>(null);
  const [sendFeedback, setSendFeedback] = useState<string | null>(null);

  // Paste Reply state
  const [activeMissionId, setActiveMissionId] = useState<string>(initialMissionId ?? '');
  const [rawReply, setRawReply] = useState('');
  const [acceptedTaskIndices, setAcceptedTaskIndices] = useState<Set<number>>(new Set());
  const [acceptedContentIndices, setAcceptedContentIndices] = useState<Set<number>>(new Set());
  const [acceptedNoteIndices, setAcceptedNoteIndices] = useState<Set<number>>(new Set());
  const [commitFeedback, setCommitFeedback] = useState<string | null>(null);

  // Sync external recipe selection
  useEffect(() => {
    if (initialRecipeId) {
      setRecipeId(initialRecipeId);
      const rec = state.agentRecipes.find((r) => r.id === initialRecipeId);
      if (rec) setAgentId(rec.recommendedAgentId);
      setIncludeBudget(false);
      setPromptOverride(null);
    }
  }, [initialRecipeId, state.agentRecipes]);

  // Sync external mission selection (e.g. clicking "Paste reply" from Mission Board)
  useEffect(() => {
    if (initialMissionId) {
      setActiveMissionId(initialMissionId);
      const mission = state.agentMissions.find((m) => m.id === initialMissionId);
      if (mission?.rawReply) {
        setRawReply(mission.rawReply);
      }
    }
  }, [initialMissionId, state.agentMissions]);

  const selectedAgent = useMemo(
    () => state.agents.find((a) => a.id === agentId) ?? state.agents[0] ?? null,
    [state.agents, agentId]
  );

  // The next tasks of each course; listing every one would run to thousands.
  const outlines = useMemo(() => buildOutlines(state.courses, state.tasks), [state.courses, state.tasks]);
  const courseTaskOptions = useMemo(
    () =>
      outlines.courses.flatMap((outline) =>
        getNextCourseTasks(outline, new Set(), 10).map((task) => {
          const section = outline.course.sections.find((x) => x.id === task.sectionId)?.title ?? '';
          return {
            key: task.id,
            label: `${outline.course.name} — ${section}: ${task.title}`,
            summary: `${outline.course.name} (${section}) -> ${task.title} [${task.estimateMinutes}m${task.topic ? `, topic: ${task.topic}` : ''}]`,
          };
        }),
      ),
    [outlines],
  );
  // Your own tasks, and any course task you have planned.
  const taskOptions = useMemo(() => {
    const planned = state.tasks.filter((t) => t.courseId && isOpen(t) && t.status !== 'pool');
    return [...new Set([...outlines.own, ...planned])];
  }, [outlines, state.tasks]);

  // Build sanitized budget summary ONLY when explicitly ticked for this prompt
  const budgetContextSummary = useMemo(() => {
    if (!includeBudget) return '';
    const month = state.budgetMonths[monthKey];
    const report = computeSafeToSpend(month, state.budgetEntries, monthKey);
    return [
      `Month: ${monthKey}`,
      `Income (planned/actual max): ${formatMinorUnits(report.incomeTotalMinorEur, 'EUR', false)}`,
      `Spent so far: ${formatMinorUnits(report.totalSpentMinorEur, 'EUR', false)}`,
      `Safe to spend remaining: ${formatMinorUnits(report.safeToSpendMinorEur, 'EUR', false)}`,
    ].join('\n');
  }, [includeBudget, state.budgetMonths, state.budgetEntries, monthKey]);

  // Assemble variables & explicit "What will be shared" list
  const { variables, sharedSummary } = useMemo(() => {
    const vars: Record<string, string> = { today: todayKey };
    const summary: Array<{ label: string; value: string; sensitive?: boolean }> = [
      { label: 'Today (Europe/Dublin)', value: todayKey },
    ];

    const task = state.tasks.find((t) => t.id === selectedTaskId);
    if (task) {
      const val = `${task.title} (${task.estimateMinutes}m, ${task.energy} energy${task.notes ? ` — ${task.notes}` : ''})`;
      vars.task = val;
      summary.push({ label: 'Task', value: task.title });
    }

    const stepOpt = courseTaskOptions.find((s) => s.key === selectedStepKey);
    if (stepOpt) {
      vars.course_task = stepOpt.summary;
      summary.push({ label: 'Course task', value: stepOpt.label });
    }

    const paper = state.papers.find((p) => p.id === selectedPaperId);
    if (paper) {
      const lines = [
        `Title: ${paper.title}`,
        paper.authors.length ? `Authors: ${paper.authors.join(', ')}` : '',
        paper.fiveLineNote.problem ? `Problem: ${paper.fiveLineNote.problem}` : '',
        paper.fiveLineNote.idea ? `Idea: ${paper.fiveLineNote.idea}` : '',
        paper.fiveLineNote.evidence ? `Evidence: ${paper.fiveLineNote.evidence}` : '',
        paper.fiveLineNote.weakness ? `Weakness: ${paper.fiveLineNote.weakness}` : '',
        paper.fiveLineNote.howToUse ? `How to use: ${paper.fiveLineNote.howToUse}` : '',
        paper.draftNotes ? `Draft notes: ${paper.draftNotes}` : '',
      ].filter(Boolean);
      vars.paper_note = lines.join('\n');
      summary.push({ label: 'Research paper', value: paper.title });
    }

    const content = state.contentItems.find((c) => c.id === selectedContentId);
    if (content) {
      vars.content_item = `${content.title} (${content.pillar}, ${content.format}${content.hook ? ` — Hook: ${content.hook}` : ''})`;
      summary.push({ label: 'Content item', value: content.title });
    }

    const client = state.clients.find((c) => c.id === selectedClientId);
    if (client) {
      vars.client = `${client.name}${client.company ? ` (${client.company})` : ''} — ${client.serviceType.replace('_', ' ')} [Stage: ${client.stage}]${client.notes ? `. Notes: ${client.notes}` : ''}`;
      summary.push({ label: 'Client', value: `${client.name}${client.company ? ` (${client.company})` : ''}` });
    }

    const career = state.careerApplications.find((c) => c.id === selectedCareerId);
    if (career) {
      vars.career_role = `${career.role} at ${career.company} (${career.location}, ${career.compensationRange})${career.notes ? ` — ${career.notes}` : ''}`;
      summary.push({ label: 'Career role', value: `${career.role} @ ${career.company}` });
    }

    const mistake = state.chessMistakes.find((m) => m.id === selectedMistakeId);
    if (mistake) {
      vars.chess_mistake = `FEN: ${mistake.fen} | Side: ${mistake.sideToMove === 'w' ? 'White' : 'Black'} | Played: ${mistake.playedMove || 'n/a'} | Best: ${mistake.bestMove} | Theme: ${mistake.theme || 'general'} | Notes: ${mistake.notes}`;
      summary.push({ label: 'Chess mistake', value: `${mistake.theme || 'Position'} (${mistake.bestMove})` });
    }

    const goal = state.goals.find((g) => g.id === selectedGoalId);
    if (goal) {
      vars.goal = `${goal.title} (Priority #${goal.priority})`;
      summary.push({ label: 'Goal', value: goal.title });
    }

    if (customContext.trim()) {
      // Fill any missing variables requested by the recipe with custom context
      for (const v of selectedRecipe?.variables ?? []) {
        if (v !== 'today' && !vars[v]) {
          vars[v] = customContext.trim();
        }
      }
      summary.push({ label: 'Custom note', value: customContext.trim().slice(0, 80) });
    }

    summary.push({
      label: 'Budget data',
      value: includeBudget
        ? `Included for this prompt only (${monthKey} summary, no account numbers)`
        : 'Excluded (hard privacy gate)',
      sensitive: includeBudget,
    });

    return { variables: vars, sharedSummary: summary };
  }, [
    todayKey,
    monthKey,
    includeBudget,
    selectedRecipe,
    selectedTaskId,
    selectedStepKey,
    selectedPaperId,
    selectedContentId,
    selectedClientId,
    selectedCareerId,
    selectedMistakeId,
    selectedGoalId,
    customContext,
    state.tasks,
    state.papers,
    state.contentItems,
    state.clients,
    state.careerApplications,
    state.chessMistakes,
    state.goals,
    courseTaskOptions,
  ]);

  const renderedPrompt = useMemo(() => {
    if (!selectedRecipe) return '';
    return renderAgentPrompt({
      recipe: selectedRecipe,
      variables,
      includeBudget,
      budgetContext: budgetContextSummary,
    });
  }, [selectedRecipe, variables, includeBudget, budgetContextSummary]);

  const finalPrompt = promptOverride ?? renderedPrompt;

  // Parse pasted reply live with Zod via agentTransport.parseAgentReply
  const parsedReplyResult = useMemo(() => {
    if (!rawReply.trim()) return null;
    return parseAgentReply(rawReply);
  }, [rawReply]);

  // Select all parsed items by default whenever a new valid reply is parsed
  useEffect(() => {
    if (parsedReplyResult?.ok) {
      setAcceptedTaskIndices(new Set(parsedReplyResult.payload.tasks.map((_, i) => i)));
      setAcceptedContentIndices(new Set(parsedReplyResult.payload.contentIdeas.map((_, i) => i)));
      setAcceptedNoteIndices(new Set(parsedReplyResult.payload.notes.map((_, i) => i)));
    }
  }, [parsedReplyResult]);

  const handleCopyAndOpen = async () => {
    if (!selectedAgent || !finalPrompt.trim()) return;

    const result = await transport.send({
      agent: selectedAgent,
      prompt: finalPrompt,
    });

    const now = new Date().toISOString();
    const missionId = makeId('mission');
    const mission: AgentMission = {
      id: missionId,
      title: selectedRecipe?.title ?? 'Custom agent mission',
      recipeId: selectedRecipe?.id ?? null,
      agentId: selectedAgent.id,
      stage: 'sent',
      promptText: finalPrompt,
      includeBudget,
      rawReply: '',
      parsedReply: null,
      sentAt: now,
      replyReceivedAt: null,
      createdAt: now,
      updatedAt: now,
    };

    actions.upsertAgentMission(mission);
    setActiveMissionId(missionId);
    onMissionCreated?.(missionId);
    setSendFeedback(result.note);
    // Reset per-prompt budget opt-in immediately after sending
    setIncludeBudget(false);
  };

  const handleQueueReady = () => {
    if (!selectedAgent || !finalPrompt.trim()) return;
    const now = new Date().toISOString();
    const missionId = makeId('mission');
    const mission: AgentMission = {
      id: missionId,
      title: selectedRecipe?.title ?? 'Queued agent mission',
      recipeId: selectedRecipe?.id ?? null,
      agentId: selectedAgent.id,
      stage: 'ready',
      promptText: finalPrompt,
      includeBudget,
      rawReply: '',
      parsedReply: null,
      sentAt: null,
      replyReceivedAt: null,
      createdAt: now,
      updatedAt: now,
    };

    actions.upsertAgentMission(mission);
    setActiveMissionId(missionId);
    onMissionCreated?.(missionId);
    setSendFeedback(`Queued "${mission.title}" in Ready on the Mission Board.`);
    setIncludeBudget(false);
  };

  const toggleIndex = (
    setter: React.Dispatch<React.SetStateAction<Set<number>>>,
    idx: number
  ) => {
    setter((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const handleCommitAccepted = () => {
    if (!parsedReplyResult?.ok) return;
    const fullPayload = parsedReplyResult.payload;

    const acceptedPayload: AgentReplyPayload = {
      summary: fullPayload.summary,
      tasks: fullPayload.tasks.filter((_, i) => acceptedTaskIndices.has(i)),
      contentIdeas: fullPayload.contentIdeas.filter((_, i) => acceptedContentIndices.has(i)),
      notes: fullPayload.notes.filter((_, i) => acceptedNoteIndices.has(i)),
    };

    let targetMissionId = activeMissionId;
    const now = new Date().toISOString();

    if (!targetMissionId || !state.agentMissions.some((m) => m.id === targetMissionId)) {
      targetMissionId = makeId('mission');
      actions.upsertAgentMission({
        id: targetMissionId,
        title: selectedRecipe?.title ?? 'Imported agent reply',
        recipeId: selectedRecipe?.id ?? null,
        agentId: selectedAgent?.id ?? state.agents[0]?.id ?? 'agent-claude',
        stage: 'reply_in',
        promptText: finalPrompt,
        includeBudget: false,
        rawReply,
        parsedReply: acceptedPayload,
        sentAt: now,
        replyReceivedAt: now,
        createdAt: now,
        updatedAt: now,
      });
    } else {
      const existing = state.agentMissions.find((m) => m.id === targetMissionId);
      if (existing) {
        actions.upsertAgentMission({
          ...existing,
          rawReply,
          replyReceivedAt: existing.replyReceivedAt ?? now,
          updatedAt: now,
        });
      }
    }

    const { tasksCreated, contentCreated } = actions.applyAgentReply(
      targetMissionId,
      acceptedPayload
    );

    // Also route accepted notes into Capture Inbox (source: 'agent') so they are never lost
    for (const note of acceptedPayload.notes) {
      actions.addInboxItem({
        title: note.title,
        text: note.body || note.title,
        url: '',
        source: 'agent',
      });
    }

    setCommitFeedback(
      `Committed ${tasksCreated} task${tasksCreated === 1 ? '' : 's'}, ${contentCreated} content idea${contentCreated === 1 ? '' : 's'}, and ${acceptedPayload.notes.length} note${acceptedPayload.notes.length === 1 ? '' : 's'}. Mission marked Reviewed.`
    );
    setRawReply('');
  };

  const recipeVars = selectedRecipe?.variables ?? [];
  const openMissions = state.agentMissions.filter((m) => m.stage !== 'reviewed');

  return (
    <div className="space-y-12">
      {/* STEP 1 & 2: BUILD PROMPT */}
      <section className="grid gap-10 lg:grid-cols-[1fr_1.15fr]" aria-label="Build Agent Prompt">
        {/* Left: Recipe, Agent & Context Selectors */}
        <div className="space-y-6">
          <div>
            <h2 className="font-title-display text-2xl text-text">1. Build &amp; Send</h2>
            <p className="mt-1 text-sm text-muted">
              Pick a recipe and item from your Second Brain. Review what will be shared before copying.
            </p>
          </div>

          <div className="space-y-4">
            <div>
              <label htmlFor="rt-recipe" className="block text-xs text-muted">
                Recipe
              </label>
              <select
                id="rt-recipe"
                value={selectedRecipe?.id ?? ''}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setRecipeId(nextId);
                  const nextRec = state.agentRecipes.find((r) => r.id === nextId);
                  if (nextRec) setAgentId(nextRec.recommendedAgentId);
                  setIncludeBudget(false);
                  setPromptOverride(null);
                  setSendFeedback(null);
                }}
                className="mt-1.5 min-h-[44px] w-full border border-[rgba(255,214,160,0.24)] bg-surface px-3 text-sm text-text"
              >
                {state.agentRecipes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.title} ({r.category})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="rt-agent" className="block text-xs text-muted">
                Target agent
              </label>
              <select
                id="rt-agent"
                value={selectedAgent?.id ?? ''}
                onChange={(e) => setAgentId(e.target.value)}
                className="mt-1.5 min-h-[44px] w-full border border-[rgba(255,214,160,0.24)] bg-surface px-3 text-sm text-text"
              >
                {state.agents.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                    {!a.url.trim() ? ' (URL not set)' : ''}
                  </option>
                ))}
              </select>
              {selectedAgent && !selectedAgent.url.trim() && (
                <p className="mt-1.5 text-xs text-ember">
                  {selectedAgent.name} has no URL yet. Copy still works, or add the URL in the Registry tab.
                </p>
              )}
            </div>

            {/* Dynamic Context Pickers */}
            <div className="space-y-3 pt-2 hairline-t">
              <p className="text-xs text-muted">Attach context from store</p>

              {(recipeVars.includes('task') || recipeVars.length === 0) && (
                <div>
                  <label htmlFor="rt-task" className="block text-xs text-muted">
                    Task <span className="font-num">{'{{task}}'}</span>
                  </label>
                  <select
                    id="rt-task"
                    value={selectedTaskId}
                    onChange={(e) => {
                      setSelectedTaskId(e.target.value);
                      setPromptOverride(null);
                    }}
                    className="mt-1 min-h-[44px] w-full border border-[rgba(255,214,160,0.24)] bg-surface px-3 text-sm text-text"
                  >
                    <option value="">None selected</option>
                    {taskOptions.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title} ({t.estimateMinutes}m)
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {recipeVars.includes('course_task') && (
                <div>
                  <label htmlFor="rt-step" className="block text-xs text-muted">
                    Course task <span className="font-num">{'{{course_task}}'}</span>
                  </label>
                  <select
                    id="rt-step"
                    value={selectedStepKey}
                    onChange={(e) => {
                      setSelectedStepKey(e.target.value);
                      setPromptOverride(null);
                    }}
                    className="mt-1 min-h-[44px] w-full border border-[rgba(255,214,160,0.24)] bg-surface px-3 text-sm text-text"
                  >
                    <option value="">None selected</option>
                    {courseTaskOptions.map((opt) => (
                      <option key={opt.key} value={opt.key}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {recipeVars.includes('paper_note') && (
                <div>
                  <label htmlFor="rt-paper" className="block text-xs text-muted">
                    Research paper <span className="font-num">{'{{paper_note}}'}</span>
                  </label>
                  <select
                    id="rt-paper"
                    value={selectedPaperId}
                    onChange={(e) => {
                      setSelectedPaperId(e.target.value);
                      setPromptOverride(null);
                    }}
                    className="mt-1 min-h-[44px] w-full border border-[rgba(255,214,160,0.24)] bg-surface px-3 text-sm text-text"
                  >
                    <option value="">None selected</option>
                    {state.papers.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {recipeVars.includes('content_item') && (
                <div>
                  <label htmlFor="rt-content" className="block text-xs text-muted">
                    Content item <span className="font-num">{'{{content_item}}'}</span>
                  </label>
                  <select
                    id="rt-content"
                    value={selectedContentId}
                    onChange={(e) => {
                      setSelectedContentId(e.target.value);
                      setPromptOverride(null);
                    }}
                    className="mt-1 min-h-[44px] w-full border border-[rgba(255,214,160,0.24)] bg-surface px-3 text-sm text-text"
                  >
                    <option value="">None selected</option>
                    {state.contentItems.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title} ({c.stage})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {recipeVars.includes('client') && (
                <div>
                  <label htmlFor="rt-client" className="block text-xs text-muted">
                    Client <span className="font-num">{'{{client}}'}</span>
                  </label>
                  <select
                    id="rt-client"
                    value={selectedClientId}
                    onChange={(e) => {
                      setSelectedClientId(e.target.value);
                      setPromptOverride(null);
                    }}
                    className="mt-1 min-h-[44px] w-full border border-[rgba(255,214,160,0.24)] bg-surface px-3 text-sm text-text"
                  >
                    <option value="">None selected</option>
                    {state.clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} {c.company ? `(${c.company})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {recipeVars.includes('career_role') && (
                <div>
                  <label htmlFor="rt-career" className="block text-xs text-muted">
                    Career role <span className="font-num">{'{{career_role}}'}</span>
                  </label>
                  <select
                    id="rt-career"
                    value={selectedCareerId}
                    onChange={(e) => {
                      setSelectedCareerId(e.target.value);
                      setPromptOverride(null);
                    }}
                    className="mt-1 min-h-[44px] w-full border border-[rgba(255,214,160,0.24)] bg-surface px-3 text-sm text-text"
                  >
                    <option value="">None selected</option>
                    {state.careerApplications.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.role} — {c.company}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {recipeVars.includes('chess_mistake') && (
                <div>
                  <label htmlFor="rt-chess" className="block text-xs text-muted">
                    Chess mistake <span className="font-num">{'{{chess_mistake}}'}</span>
                  </label>
                  <select
                    id="rt-chess"
                    value={selectedMistakeId}
                    onChange={(e) => {
                      setSelectedMistakeId(e.target.value);
                      setPromptOverride(null);
                    }}
                    className="mt-1 min-h-[44px] w-full border border-[rgba(255,214,160,0.24)] bg-surface px-3 text-sm text-text"
                  >
                    <option value="">None selected</option>
                    {state.chessMistakes.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.theme || 'Position'} — missed {m.bestMove}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {recipeVars.includes('goal') && (
                <div>
                  <label htmlFor="rt-goal" className="block text-xs text-muted">
                    Goal <span className="font-num">{'{{goal}}'}</span>
                  </label>
                  <select
                    id="rt-goal"
                    value={selectedGoalId}
                    onChange={(e) => {
                      setSelectedGoalId(e.target.value);
                      setPromptOverride(null);
                    }}
                    className="mt-1 min-h-[44px] w-full border border-[rgba(255,214,160,0.24)] bg-surface px-3 text-sm text-text"
                  >
                    <option value="">None selected</option>
                    {state.goals.map((g) => (
                      <option key={g.id} value={g.id}>
                        #{g.priority} {g.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label htmlFor="rt-custom" className="block text-xs text-muted">
                  Additional context / manual fallback
                </label>
                <textarea
                  id="rt-custom"
                  rows={2}
                  value={customContext}
                  onChange={(e) => {
                    setCustomContext(e.target.value);
                    setPromptOverride(null);
                  }}
                  placeholder="Paste any extra details if the item isn't in the store yet..."
                  className="mt-1 w-full border border-[rgba(255,214,160,0.24)] bg-surface px-3 py-2 text-sm text-text placeholder:text-muted/90"
                />
              </div>
            </div>

            {/* Hard Budget Redaction Gate */}
            <div className="border border-[rgba(255,214,160,0.24)] bg-surface p-4">
              <label className="flex min-h-[44px] cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  checked={includeBudget}
                  onChange={(e) => {
                    setIncludeBudget(e.target.checked);
                    setPromptOverride(null);
                  }}
                  className="mt-1 h-4 w-4 accent-[#FF7A1A]"
                />
                <span className="space-y-1 text-sm">
                  <span className="block text-text">
                    Include budget data for this prompt only
                  </span>
                  <span className="block text-xs text-muted">
                    Unchecked by default. Budget figures are never shared with agents unless you tick this box for a single prompt.
                  </span>
                </span>
              </label>
            </div>
          </div>
        </div>

        {/* Right: What will be shared + Rendered Prompt + Send */}
        <div className="space-y-6">
          {/* Explicit "What will be shared" summary */}
          <div className="border-l-2 border-ember bg-surface p-5 space-y-3">
            <div className="flex items-center gap-2 text-xs text-text">
              <ShieldCheck className="h-4 w-4 text-ember" aria-hidden="true" />
              <span>What will be shared with {selectedAgent?.name ?? 'agent'}</span>
            </div>
            <ul className="space-y-1.5 text-xs">
              {sharedSummary.map((row) => (
                <li key={row.label} className="flex flex-wrap gap-2">
                  <span className="text-muted">{row.label}:</span>
                  <span className={row.sensitive ? 'text-ember' : 'text-text'}>
                    {row.value}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          {/* Rendered Prompt */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label htmlFor="rt-rendered-prompt" className="text-xs text-muted">
                Rendered prompt (editable)
              </label>
              {promptOverride !== null && (
                <button
                  type="button"
                  onClick={() => setPromptOverride(null)}
                  className="text-xs text-ember hover:underline"
                >
                  Reset to template
                </button>
              )}
            </div>
            <textarea
              id="rt-rendered-prompt"
              rows={11}
              value={finalPrompt}
              onChange={(e) => setPromptOverride(e.target.value)}
              className="w-full border border-[rgba(255,214,160,0.24)] bg-surface p-4 font-num text-xs leading-relaxed text-text"
            />
          </div>

          {/* Actions via AgentTransport */}
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleCopyAndOpen}
              disabled={!selectedAgent || !finalPrompt.trim()}
              className="inline-flex min-h-[48px] items-center gap-2 bg-ember px-6 text-sm font-medium text-ink transition-opacity hover:opacity-90 disabled:opacity-40"
            >
              <Copy className="h-4 w-4" aria-hidden="true" />
              <span>Copy &amp; Open {selectedAgent?.name ?? 'Agent'}</span>
              {selectedAgent?.url.trim() && (
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={handleQueueReady}
              disabled={!selectedAgent || !finalPrompt.trim()}
              className="inline-flex min-h-[48px] items-center gap-2 border border-[rgba(255,214,160,0.24)] bg-surface px-4 text-sm text-text transition-colors hover:border-ember hover:text-ember disabled:opacity-40"
            >
              <Layers className="h-4 w-4" aria-hidden="true" />
              <span>Save as Ready</span>
            </button>
          </div>

          {sendFeedback && (
            <p className="text-xs text-ember" role="status" aria-live="polite">
              {sendFeedback}
            </p>
          )}
        </div>
      </section>

      {/* STEP 3: PASTE REPLY & ZOD VALIDATION */}
      <section className="space-y-6 pt-10 hairline-t" aria-label="Paste Agent Reply">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-title-display text-2xl text-text">2. Paste Reply &amp; Commit</h2>
            <p className="mt-1 text-sm text-muted">
              Paste the agent&apos;s response below. The fenced JSON block is validated with Zod before anything touches your store.
            </p>
          </div>

          {openMissions.length > 0 && (
            <div className="min-w-[240px]">
              <label htmlFor="rt-active-mission" className="block text-xs text-muted">
                Active mission
              </label>
              <select
                id="rt-active-mission"
                value={activeMissionId}
                onChange={(e) => setActiveMissionId(e.target.value)}
                className="mt-1 min-h-[44px] w-full border border-[rgba(255,214,160,0.24)] bg-surface px-3 text-sm text-text"
              >
                <option value="">Create new mission on commit</option>
                {openMissions.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.title} ({m.stage.replace('_', ' ')})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="grid gap-8 lg:grid-cols-2">
          <div className="space-y-2">
            <label htmlFor="rt-paste-reply" className="flex items-center gap-2 text-xs text-muted">
              <ClipboardPaste className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Raw reply from agent (must include fenced ```json block)</span>
            </label>
            <textarea
              id="rt-paste-reply"
              rows={10}
              value={rawReply}
              onChange={(e) => {
                setRawReply(e.target.value);
                setCommitFeedback(null);
              }}
              placeholder={'Paste the full reply here — including the ```json { ... } ``` block at the end.'}
              className="w-full border border-[rgba(255,214,160,0.24)] bg-surface p-4 font-num text-xs leading-relaxed text-text placeholder:text-muted/90"
            />
          </div>

          <div className="space-y-4">
            <p className="text-xs text-muted">Validated preview</p>

            {!parsedReplyResult && (
              <div className="hairline-t hairline-b py-10 text-sm text-muted">
                Paste an agent reply on the left to validate its JSON block and select which tasks, content ideas, or notes to import.
              </div>
            )}

            {parsedReplyResult && !parsedReplyResult.ok && (
              <div
                className="flex items-start gap-3 border-l-2 border-ember bg-surface p-4 text-sm text-text"
                role="alert"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-ember" aria-hidden="true" />
                <div>
                  <p className="font-medium text-ember">Validation failed</p>
                  <p className="mt-1 text-xs text-muted">{parsedReplyResult.error}</p>
                </div>
              </div>
            )}

            {parsedReplyResult?.ok && (
              <div className="space-y-5 bg-surface p-5">
                {parsedReplyResult.payload.summary && (
                  <p className="text-sm text-text border-b border-[rgba(255,214,160,0.16)] pb-3">
                    {parsedReplyResult.payload.summary}
                  </p>
                )}

                {parsedReplyResult.payload.tasks.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs text-muted">
                      Tasks ({acceptedTaskIndices.size}/{parsedReplyResult.payload.tasks.length})
                    </p>
                    <ul className="space-y-2">
                      {parsedReplyResult.payload.tasks.map((t, idx) => (
                        <li key={idx}>
                          <label className="flex min-h-[44px] cursor-pointer items-start gap-3 text-sm">
                            <input
                              type="checkbox"
                              checked={acceptedTaskIndices.has(idx)}
                              onChange={() => toggleIndex(setAcceptedTaskIndices, idx)}
                              className="mt-1 h-4 w-4 accent-[#FF7A1A]"
                            />
                            <span>
                              <span className="text-text">{t.title}</span>
                              <span className="ml-2 font-num text-xs text-muted">
                                {t.estimateMinutes}m · {t.energy}
                              </span>
                            </span>
                          </label>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {parsedReplyResult.payload.contentIdeas.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs text-muted">
                      Content Ideas ({acceptedContentIndices.size}/
                      {parsedReplyResult.payload.contentIdeas.length})
                    </p>
                    <ul className="space-y-2">
                      {parsedReplyResult.payload.contentIdeas.map((c, idx) => (
                        <li key={idx}>
                          <label className="flex min-h-[44px] cursor-pointer items-start gap-3 text-sm">
                            <input
                              type="checkbox"
                              checked={acceptedContentIndices.has(idx)}
                              onChange={() => toggleIndex(setAcceptedContentIndices, idx)}
                              className="mt-1 h-4 w-4 accent-[#FF7A1A]"
                            />
                            <span>
                              <span className="text-text">{c.title}</span>
                              <span className="ml-2 text-xs text-muted">
                                {c.pillar} · {c.format.replace('_', ' ')}
                              </span>
                            </span>
                          </label>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {parsedReplyResult.payload.notes.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs text-muted">
                      Notes ({acceptedNoteIndices.size}/{parsedReplyResult.payload.notes.length})
                    </p>
                    <ul className="space-y-2">
                      {parsedReplyResult.payload.notes.map((n, idx) => (
                        <li key={idx}>
                          <label className="flex min-h-[44px] cursor-pointer items-start gap-3 text-sm">
                            <input
                              type="checkbox"
                              checked={acceptedNoteIndices.has(idx)}
                              onChange={() => toggleIndex(setAcceptedNoteIndices, idx)}
                              className="mt-1 h-4 w-4 accent-[#FF7A1A]"
                            />
                            <span>
                              <span className="block text-text">{n.title}</span>
                              {n.body && <span className="block text-xs text-muted">{n.body}</span>}
                            </span>
                          </label>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleCommitAccepted}
                  className="inline-flex min-h-[48px] items-center gap-2 bg-ember px-6 text-sm font-medium text-ink transition-opacity hover:opacity-90"
                >
                  <Check className="h-4 w-4" aria-hidden="true" />
                  <span>Commit accepted items</span>
                </button>
              </div>
            )}

            {commitFeedback && (
              <p className="text-xs text-ember" role="status" aria-live="polite">
                {commitFeedback}
              </p>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
