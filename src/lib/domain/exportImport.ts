import { SecondBrainStateSchema, type SecondBrainState } from '@/lib/schemas';
import { migrateState } from '@/lib/store/migrate';

export interface ImportResult {
  ok: true;
  state: SecondBrainState;
}

export interface ImportError {
  ok: false;
  error: string;
}

/**
 * Serializes the full SecondBrainState to formatted JSON for backup/export.
 */
export function exportStateToJson(state: SecondBrainState): string {
  return JSON.stringify(state, null, 2);
}

/**
 * Parses and strictly validates an exported JSON backup against SecondBrainStateSchema.
 */
export function importStateFromJson(rawJson: string): ImportResult | ImportError {
  try {
    const parsed: unknown = JSON.parse(rawJson);
    const result = SecondBrainStateSchema.safeParse(parsed);
    if (!result.success) {
      const firstIssue = result.error.issues[0];
      const path = firstIssue ? firstIssue.path.join('.') : 'root';
      const msg = firstIssue ? firstIssue.message : 'Schema validation failed';
      return { ok: false, error: `Invalid backup at ${path}: ${msg}` };
    }
    return { ok: true, state: migrateState(result.data) };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? `Invalid JSON: ${err.message}` : 'Invalid JSON',
    };
  }
}

/**
 * Formats integer EUR minor units (cents) as a readable string, e.g. 1250 -> "EUR 12.50".
 */
function formatEurMinor(minor: number): string {
  const sign = minor < 0 ? '-' : '';
  const abs = Math.abs(minor);
  const euros = Math.floor(abs / 100);
  const cents = abs % 100;
  return `${sign}EUR ${euros}.${String(cents).padStart(2, '0')}`;
}

/**
 * Exports the full SecondBrainState to clean, human-readable Markdown.
 * Budget amounts can optionally be redacted when hideBudgetAmounts is true.
 */
export function exportStateToMarkdown(
  state: SecondBrainState,
  options: { includeBudget?: boolean } = {}
): string {
  const includeBudget = options.includeBudget ?? !state.settings.hideBudgetAmounts;
  const lines: string[] = [];

  lines.push(`# ${state.settings.ownerName}'s 2027 Second Brain`);
  lines.push(`Exported: ${state.updatedAt}`);
  lines.push('');

  // Goals
  lines.push('## Goals (Priority Order)');
  const sortedGoals = [...state.goals].sort((a, b) => a.priority - b.priority);
  for (const g of sortedGoals) {
    lines.push(`${g.priority}. **${g.title}** (#${g.shortTag}) — ${g.weeklyTargetHours}h/wk — _${g.evidence}_`);
  }
  lines.push('');

  // Fixed points
  lines.push('## Fixed Points');
  for (const fp of state.fixedPoints) {
    lines.push(`- **${fp.displayDate}**: ${fp.title}${fp.notes ? ` — ${fp.notes}` : ''}`);
  }
  lines.push('');

  // Tasks
  lines.push(`## Tasks (${state.tasks.length})`);
  for (const t of state.tasks) {
    const check = t.status === 'done' ? 'x' : ' ';
    const due = t.dueDateKey ? ` due:${t.dueDateKey}` : '';
    lines.push(`- [${check}] ${t.title} (${t.estimateMinutes}m, ${t.energy}, ${t.status}${due})`);
  }
  lines.push('');

  // Roadmaps
  if (state.roadmaps.length > 0) {
    lines.push(`## Roadmaps (${state.roadmaps.length})`);
    for (const rm of state.roadmaps) {
      const allSteps = rm.phases.flatMap((p) => p.steps);
      const doneSteps = allSteps.filter((s) => s.done).length;
      lines.push(`### ${rm.name} (${doneSteps}/${allSteps.length} steps)`);
      if (rm.driveUrl) lines.push(`Drive: ${rm.driveUrl}`);
      for (const phase of rm.phases) {
        lines.push(`- **${phase.title}**`);
        for (const step of phase.steps) {
          lines.push(`  - [${step.done ? 'x' : ' '}] ${step.title} (${step.estimateMinutes}m)`);
        }
      }
      lines.push('');
    }
  }

  // Papers
  if (state.papers.length > 0) {
    lines.push(`## Research Papers (${state.papers.length})`);
    for (const p of state.papers) {
      lines.push(`### ${p.title} [${p.stage}]`);
      if (p.authors.length > 0) lines.push(`Authors: ${p.authors.join(', ')}`);
      if (p.fiveLineNote.problem) lines.push(`- Problem: ${p.fiveLineNote.problem}`);
      if (p.fiveLineNote.idea) lines.push(`- Idea: ${p.fiveLineNote.idea}`);
      if (p.fiveLineNote.evidence) lines.push(`- Evidence: ${p.fiveLineNote.evidence}`);
      if (p.fiveLineNote.weakness) lines.push(`- Weakness: ${p.fiveLineNote.weakness}`);
      if (p.fiveLineNote.howToUse) lines.push(`- How to use: ${p.fiveLineNote.howToUse}`);
      lines.push('');
    }
  }

  // Content
  if (state.contentItems.length > 0) {
    lines.push(`## Content Studio (${state.contentItems.length})`);
    for (const c of state.contentItems) {
      lines.push(`- **${c.title}** [${c.pillar} · ${c.stage}]${c.hook ? ` — Hook: ${c.hook}` : ''}`);
    }
    lines.push('');
  }

  // Clients
  if (state.clients.length > 0) {
    lines.push(`## Clients (${state.clients.length})`);
    for (const cl of state.clients) {
      lines.push(
        `- **${cl.name}** (${cl.serviceType} · ${cl.stage}) — Next: ${cl.nextAction || 'none'}${
          cl.nextActionDateKey ? ` (${cl.nextActionDateKey})` : ''
        }`
      );
    }
    lines.push('');
  }

  // Career & Proof Map
  if (state.careerApplications.length > 0 || state.proofMap.length > 0) {
    lines.push('## Career & Proof Map');
    for (const app of state.careerApplications) {
      lines.push(`- **${app.company}** — ${app.role} [${app.stage}]`);
    }
    for (const pm of state.proofMap) {
      lines.push(`- Skill: ${pm.skill} [${pm.status}]${pm.evidenceTitle ? ` → ${pm.evidenceTitle}` : ''}`);
    }
    lines.push('');
  }

  // Budget
  if (includeBudget && state.budgetEntries.length > 0) {
    lines.push(`## Budget Entries (${state.budgetEntries.length})`);
    for (const e of state.budgetEntries) {
      lines.push(
        `- ${e.dateKey} | ${e.kind} | ${e.category} | ${formatEurMinor(e.amountMinorEur)} | ${e.description}`
      );
    }
    lines.push('');
  }

  // Chess
  if (state.chessRatings.length > 0 || state.chessMistakes.length > 0) {
    lines.push('## Chess');
    for (const r of state.chessRatings) {
      lines.push(`- ${r.dateKey}: ${r.rating} (${r.platform} ${r.timeControl})`);
    }
    for (const m of state.chessMistakes) {
      lines.push(`- Mistake (${m.theme || 'tactic'}): played ${m.playedMove || '?'}, best ${m.bestMove} | FEN: \`${m.fen}\``);
    }
    lines.push('');
  }

  // Weekly Reviews
  if (state.weeklyReviews.length > 0) {
    lines.push(`## Weekly Reviews (${state.weeklyReviews.length})`);
    for (const w of state.weeklyReviews) {
      lines.push(`- Week of ${w.weekStartKey}: ${w.wins || '(no wins logged)'}`);
    }
    lines.push('');
  }

  return lines.join('\n');
}
