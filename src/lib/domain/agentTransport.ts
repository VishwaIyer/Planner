import {
  AgentReplyPayloadSchema,
  type Agent,
  type AgentRecipe,
  type AgentReplyPayload,
} from '@/lib/schemas';

export interface AgentSendRequest {
  agent: Agent;
  prompt: string;
}

export interface AgentSendResult {
  copied: boolean;
  openedUrl: string | null;
  note: string;
}

/**
 * Transport boundary for agent interactions.
 * v1 uses copy-and-open (zero paid API calls); future live transports can implement this interface.
 */
export interface AgentTransport {
  readonly kind: 'copy_and_open' | 'live';
  send(request: AgentSendRequest): Promise<AgentSendResult>;
}

export class CopyAndOpenTransport implements AgentTransport {
  readonly kind = 'copy_and_open' as const;

  async send(request: AgentSendRequest): Promise<AgentSendResult> {
    let copied = false;
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(request.prompt);
        copied = true;
      } catch {
        copied = false;
      }
    }

    let openedUrl: string | null = null;
    const trimmedUrl = request.agent.url.trim();
    if (trimmedUrl && typeof window !== 'undefined') {
      window.open(trimmedUrl, '_blank', 'noopener,noreferrer');
      openedUrl = trimmedUrl;
    }

    return {
      copied,
      openedUrl,
      note: openedUrl
        ? `Copied prompt and opened ${request.agent.name}.`
        : `Copied prompt. Add a URL for ${request.agent.name} to auto-open it next time.`,
    };
  }
}

export interface RenderRecipeInput {
  recipe: AgentRecipe;
  variables: Record<string, string>;
  /** Hard privacy gate: budgetContext is NEVER included unless includeBudget === true */
  includeBudget: boolean;
  budgetContext?: string;
}

/**
 * Renders a recipe template by substituting {{variable}} tokens.
 * Enforces the hard budget redaction gate: budget data is strictly excluded unless
 * `includeBudget` is explicitly ticked `true` for this single prompt.
 */
export function renderAgentPrompt(input: RenderRecipeInput): string {
  const safeVars = { ...input.variables };
  // Never allow callers to sneak budget into generic variables when includeBudget is false
  if (!input.includeBudget) {
    delete safeVars.budget;
    delete safeVars.budget_summary;
  }

  let rendered = input.recipe.promptTemplate.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, key: string) => {
    const val = safeVars[key];
    return val !== undefined && val.trim().length > 0 ? val.trim() : `[not specified: ${key}]`;
  });

  if (input.includeBudget && input.budgetContext && input.budgetContext.trim().length > 0) {
    rendered += `\n\n[Explicitly shared budget context for this prompt only]\n${input.budgetContext.trim()}`;
  }

  return rendered;
}

export type ParseAgentReplyResult =
  | { ok: true; payload: AgentReplyPayload }
  | { ok: false; error: string };

/**
 * Extracts and strictly validates the last fenced ```json ... ``` block from an agent reply
 * using AgentReplyPayloadSchema.
 */
export function parseAgentReply(rawReply: string): ParseAgentReplyResult {
  const matches = [...rawReply.matchAll(/```(?:json)?\s*([\s\S]*?)```/gi)];
  let jsonCandidate = '';

  if (matches.length > 0) {
    const lastMatch = matches[matches.length - 1];
    jsonCandidate = (lastMatch?.[1] ?? '').trim();
  } else {
    // Allow raw JSON reply if the user pasted just the JSON object
    const trimmed = rawReply.trim();
    if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
      jsonCandidate = trimmed;
    }
  }

  if (!jsonCandidate) {
    return {
      ok: false,
      error: 'No fenced ```json ... ``` block found in the reply.',
    };
  }

  try {
    const parsed: unknown = JSON.parse(jsonCandidate);
    const validated = AgentReplyPayloadSchema.safeParse(parsed);
    if (!validated.success) {
      const issue = validated.error.issues[0];
      return {
        ok: false,
        error: `Reply JSON failed schema check at ${issue?.path.join('.') || 'root'}: ${issue?.message || 'invalid'}`,
      };
    }
    return { ok: true, payload: validated.data };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? `Invalid JSON block: ${err.message}` : 'Invalid JSON block',
    };
  }
}
