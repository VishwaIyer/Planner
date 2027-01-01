'use client';

import React, { useMemo, useState } from 'react';
import { ArrowRight, Check, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { useSecondBrain, makeId } from '@/lib/store/useSecondBrain';
import type { AgentRecipe, AgentRecipeCategory } from '@/lib/schemas';

const CATEGORIES: Array<{ value: AgentRecipeCategory | 'all'; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'dsa', label: 'DSA' },
  { value: 'learning', label: 'Learning' },
  { value: 'papers', label: 'Papers' },
  { value: 'content', label: 'Content' },
  { value: 'clients', label: 'Clients' },
  { value: 'startup', label: 'Startup' },
  { value: 'career', label: 'Career' },
  { value: 'chess', label: 'Chess' },
  { value: 'planning', label: 'Planning' },
];

const VARIABLE_CHIPS = [
  'today',
  'task',
  'roadmap_step',
  'paper_note',
  'client',
  'content_item',
  'career_role',
  'chess_mistake',
  'goal',
];

interface RecipesLibraryProps {
  onSelectRecipe: (recipeId: string) => void;
}

export function RecipesLibrary({ onSelectRecipe }: RecipesLibraryProps) {
  const { state, actions } = useSecondBrain();

  const [categoryFilter, setCategoryFilter] = useState<AgentRecipeCategory | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<AgentRecipeCategory>('learning');
  const [description, setDescription] = useState('');
  const [recommendedAgentId, setRecommendedAgentId] = useState(
    state.agents[0]?.id ?? 'agent-claude'
  );
  const [promptTemplate, setPromptTemplate] = useState('');

  const agentMap = useMemo(
    () => new Map(state.agents.map((a) => [a.id, a])),
    [state.agents]
  );

  const filteredRecipes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return state.agentRecipes.filter((r) => {
      if (categoryFilter !== 'all' && r.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q) ||
        r.variables.some((v) => v.toLowerCase().includes(q))
      );
    });
  }, [state.agentRecipes, categoryFilter, searchQuery]);

  const resetForm = () => {
    setTitle('');
    setCategory('learning');
    setDescription('');
    setRecommendedAgentId(state.agents[0]?.id ?? 'agent-claude');
    setPromptTemplate('');
    setEditingId(null);
    setShowForm(false);
  };

  const startEdit = (recipe: AgentRecipe) => {
    setEditingId(recipe.id);
    setTitle(recipe.title);
    setCategory(recipe.category);
    setDescription(recipe.description);
    setRecommendedAgentId(recipe.recommendedAgentId);
    setPromptTemplate(recipe.promptTemplate);
    setShowForm(true);
  };

  const insertVariable = (varName: string) => {
    setPromptTemplate((prev) => `${prev}${prev.endsWith(' ') || prev === '' ? '' : ' '}{{${varName}}}`);
  };

  const extractVariables = (tpl: string): string[] => {
    const found = new Set<string>();
    for (const match of tpl.matchAll(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g)) {
      if (match[1]) found.add(match[1]);
    }
    return [...found];
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !promptTemplate.trim()) return;

    actions.upsertAgentRecipe({
      id: editingId ?? makeId('recipe'),
      title: title.trim(),
      category,
      description: description.trim(),
      recommendedAgentId: recommendedAgentId || state.agents[0]?.id || 'agent-claude',
      promptTemplate: promptTemplate.trim(),
      variables: extractVariables(promptTemplate),
      allowBudgetContext: false,
    });
    resetForm();
  };

  return (
    <section className="space-y-8" aria-label="Recipes Library">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-title-display text-2xl text-text">
            Recipes Library{' '}
            <span className="font-num text-base text-muted">({state.agentRecipes.length})</span>
          </h2>
          <p className="mt-1 text-sm text-muted">
            Reusable structured prompts with context variables and fenced JSON reply schemas.
          </p>
        </div>

        <button
          type="button"
          onClick={() => (showForm ? resetForm() : setShowForm(true))}
          className="inline-flex min-h-[44px] items-center gap-2 border border-[rgba(255,214,160,0.24)] bg-raised px-4 text-sm text-text transition-colors hover:border-ember hover:text-ember"
        >
          {showForm ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
          <span>{showForm ? 'Close' : 'New Recipe'}</span>
        </button>
      </div>

      {/* Create / Edit Recipe Form */}
      {showForm && (
        <form
          onSubmit={handleSave}
          className="space-y-4 bg-surface p-6 hairline-t hairline-b"
        >
          <p className="text-sm font-medium text-text">
            {editingId ? 'Edit recipe' : 'Create recipe'}
          </p>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="sm:col-span-1">
              <label htmlFor="recipe-title" className="block text-xs text-muted">
                Title
              </label>
              <input
                id="recipe-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. System Design Critique"
                className="mt-1.5 min-h-[44px] w-full border border-[rgba(255,214,160,0.24)] bg-ink px-3 text-sm text-text"
                required
              />
            </div>

            <div>
              <label htmlFor="recipe-cat" className="block text-xs text-muted">
                Category
              </label>
              <select
                id="recipe-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value as AgentRecipeCategory)}
                className="mt-1.5 min-h-[44px] w-full border border-[rgba(255,214,160,0.24)] bg-ink px-3 text-sm text-text"
              >
                {CATEGORIES.filter((c) => c.value !== 'all').map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="recipe-agent" className="block text-xs text-muted">
                Recommended agent
              </label>
              <select
                id="recipe-agent"
                value={recommendedAgentId}
                onChange={(e) => setRecommendedAgentId(e.target.value)}
                className="mt-1.5 min-h-[44px] w-full border border-[rgba(255,214,160,0.24)] bg-ink px-3 text-sm text-text"
              >
                {state.agents.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="recipe-desc" className="block text-xs text-muted">
              Short description
            </label>
            <input
              id="recipe-desc"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What this recipe produces"
              className="mt-1.5 min-h-[44px] w-full border border-[rgba(255,214,160,0.24)] bg-ink px-3 text-sm text-text"
            />
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="recipe-tpl" className="text-xs text-muted">
                Prompt template (click chips to insert variables)
              </label>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {VARIABLE_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => insertVariable(chip)}
                  className="min-h-[36px] border border-[rgba(255,214,160,0.24)] bg-ink px-2.5 font-num text-xs text-muted transition-colors hover:border-ember hover:text-text"
                >
                  {`{{${chip}}}`}
                </button>
              ))}
            </div>
            <textarea
              id="recipe-tpl"
              rows={6}
              value={promptTemplate}
              onChange={(e) => setPromptTemplate(e.target.value)}
              placeholder="Date: {{today}}. Help me break down {{task}}..."
              className="w-full border border-[rgba(255,214,160,0.24)] bg-ink px-3 py-2.5 font-num text-xs leading-relaxed text-text"
              required
            />
          </div>

          <div className="flex flex-wrap gap-3 pt-1">
            <button
              type="submit"
              className="inline-flex min-h-[44px] items-center gap-2 bg-ember px-5 text-sm font-medium text-ink"
            >
              <Check className="h-4 w-4" aria-hidden="true" />
              <span>Save recipe</span>
            </button>
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex min-h-[44px] items-center px-4 text-sm text-muted hover:text-text"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Search & Category Filter */}
      <div className="space-y-4">
        <div className="relative max-w-md">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter recipes by title or variable..."
            aria-label="Filter recipes"
            className="min-h-[44px] w-full border border-[rgba(255,214,160,0.24)] bg-surface pl-10 pr-3 text-sm text-text placeholder:text-muted/90"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map((c) => (
            <button
              key={c.value}
              type="button"
              onClick={() => setCategoryFilter(c.value)}
              className={`min-h-[44px] px-3 text-xs transition-colors ${
                categoryFilter === c.value
                  ? 'border-b-2 border-ember text-text'
                  : 'text-muted hover:text-text'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      {/* Recipes List */}
      {filteredRecipes.length === 0 ? (
        <div className="hairline-t hairline-b py-12">
          <p className="text-sm text-text">No recipes match that filter.</p>
          <button
            type="button"
            onClick={() => {
              setCategoryFilter('all');
              setSearchQuery('');
            }}
            className="mt-4 inline-flex min-h-[44px] items-center border-b border-ember pb-1 text-sm text-text hover:text-ember"
          >
            Reset filters
          </button>
        </div>
      ) : (
        <ul className="divide-y divide-white/10 hairline-t hairline-b">
          {filteredRecipes.map((recipe) => {
            const recAgent = agentMap.get(recipe.recommendedAgentId);
            return (
              <li
                key={recipe.id}
                className="flex flex-col gap-4 py-6 lg:flex-row lg:items-center lg:justify-between"
              >
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex flex-wrap items-center gap-3">
                    <h3 className="text-base font-medium text-text">{recipe.title}</h3>
                    <span className="text-xs text-muted capitalize">{recipe.category}</span>
                    {recAgent && (
                      <span className="inline-flex items-center gap-1.5 text-xs text-muted">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: recAgent.color }}
                          aria-hidden="true"
                        />
                        {recAgent.name}
                      </span>
                    )}
                  </div>

                  {recipe.description && (
                    <p className="text-sm text-muted">{recipe.description}</p>
                  )}

                  {recipe.variables.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {recipe.variables.map((v) => (
                        <span
                          key={v}
                          className="border border-[rgba(255,214,160,0.16)] bg-surface px-2 py-0.5 font-num text-xs text-muted"
                        >
                          {`{{${v}}}`}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectRecipe(recipe.id)}
                    className="inline-flex min-h-[44px] items-center gap-2 border border-ember bg-surface px-4 text-xs font-medium text-text transition-colors hover:bg-ember hover:text-ink"
                  >
                    <span>Use in Round-Trip</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => startEdit(recipe)}
                    aria-label={`Edit ${recipe.title}`}
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-muted hover:text-text"
                  >
                    <Pencil className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => actions.deleteAgentRecipe(recipe.id)}
                    aria-label={`Delete ${recipe.title}`}
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-muted hover:text-ember"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
