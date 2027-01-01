import { describe, expect, it } from 'vitest';
import { DEFAULT_AGENT_RECIPES } from '@/lib/store/seedDefaults';
import { parseAgentReply, renderAgentPrompt } from '../agentTransport';

describe('agentTransport', () => {
  it('enforces hard budget redaction gate unless explicitly ticked', () => {
    const recipe = DEFAULT_AGENT_RECIPES[0]!;
    const redacted = renderAgentPrompt({
      recipe,
      variables: {
        today: '2027-01-15',
        roadmap_step: 'Graphs BFS/DFS',
        task: 'Solve 3 grid problems',
        budget: 'SECRET €5000',
      },
      includeBudget: false,
      budgetContext: 'Safe to spend: €1200',
    });

    expect(redacted).not.toContain('Safe to spend');
    expect(redacted).not.toContain('SECRET');

    const included = renderAgentPrompt({
      recipe,
      variables: {
        today: '2027-01-15',
        roadmap_step: 'Graphs BFS/DFS',
        task: 'Solve 3 grid problems',
      },
      includeBudget: true,
      budgetContext: 'Safe to spend: €1200',
    });
    expect(included).toContain('Safe to spend: €1200');
  });

  it('strictly parses fenced JSON blocks from agent replies via Zod', () => {
    const raw = `Here is your plan:\n\`\`\`json\n{"summary":"3 graph drills","tasks":[{"title":"Implement Dijkstra in Java","estimateMinutes":45,"energy":"deep"}],"contentIdeas":[],"notes":[]}\n\`\`\``;
    const ok = parseAgentReply(raw);
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.payload.tasks).toHaveLength(1);
      expect(ok.payload.tasks[0]?.title).toBe('Implement Dijkstra in Java');
    }

    const bad = parseAgentReply('No json block here at all.');
    expect(bad.ok).toBe(false);
  });
});
