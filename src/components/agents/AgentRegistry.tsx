'use client';

import React, { useState } from 'react';
import { ArrowUpRight, Check, Pencil, Plus, Trash2, X } from 'lucide-react';
import { useSecondBrain, makeId } from '@/lib/store/useSecondBrain';
import type { Agent } from '@/lib/schemas';

const QUIET_SWATCHES = [
  { label: 'Ember', value: '#FF7A1A' },
  { label: 'Bone', value: '#F3ECE4' },
  { label: 'Stone', value: '#A3978B' },
  { label: 'Copper', value: '#B86228' },
  { label: 'Amber', value: '#D98B3A' },
];

export function AgentRegistry() {
  const { state, actions } = useSecondBrain();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);

  const [name, setName] = useState('');
  const [strengths, setStrengths] = useState('');
  const [url, setUrl] = useState('');
  const [color, setColor] = useState('#FF7A1A');
  const [notes, setNotes] = useState('');

  const resetForm = () => {
    setName('');
    setStrengths('');
    setUrl('');
    setColor('#FF7A1A');
    setNotes('');
    setEditingId(null);
    setShowAddForm(false);
  };

  const startEdit = (agent: Agent) => {
    setShowAddForm(false);
    setEditingId(agent.id);
    setName(agent.name);
    setStrengths(agent.strengths);
    setUrl(agent.url);
    setColor(agent.color || '#FF7A1A');
    setNotes(agent.notes);
  };

  const startAdd = () => {
    setEditingId(null);
    setName('');
    setStrengths('');
    setUrl('');
    setColor('#FF7A1A');
    setNotes('');
    setShowAddForm(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    actions.upsertAgent({
      id: editingId ?? makeId('agent'),
      name: name.trim(),
      strengths: strengths.trim(),
      url: url.trim(),
      color,
      notes: notes.trim(),
    });
    resetForm();
  };

  return (
    <section className="space-y-8" aria-label="Agent Registry">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-title-display text-2xl text-text">Agent Registry</h2>
          <p className="mt-1 text-sm text-muted">
            Zero paid API calls. Prompts copy cleanly and open each agent&apos;s normal web app through AgentTransport.
          </p>
        </div>

        <button
          type="button"
          onClick={() => (showAddForm ? resetForm() : startAdd())}
          className="inline-flex min-h-[44px] items-center gap-2 border border-[rgba(255,214,160,0.24)] bg-raised px-4 text-sm text-text transition-colors hover:border-ember hover:text-ember"
        >
          {showAddForm ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
          <span>{showAddForm ? 'Close' : 'Add Agent'}</span>
        </button>
      </div>

      {/* Add / Edit Form */}
      {(showAddForm || editingId) && (
        <form
          onSubmit={handleSave}
          className="space-y-4 bg-surface p-6 hairline-t hairline-b"
        >
          <p className="text-sm font-medium text-text">
            {editingId ? 'Edit agent' : 'New agent'}
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="agent-name" className="block text-xs text-muted">
                Name
              </label>
              <input
                id="agent-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Claude, Gemini Pro, Muse"
                className="mt-1.5 min-h-[44px] w-full border border-[rgba(255,214,160,0.24)] bg-ink px-3 text-sm text-text"
                required
              />
            </div>

            <div>
              <label htmlFor="agent-url" className="block text-xs text-muted">
                Web app URL
              </label>
              <input
                id="agent-url"
                type="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://..."
                className="mt-1.5 min-h-[44px] w-full border border-[rgba(255,214,160,0.24)] bg-ink px-3 text-sm text-text"
              />
            </div>
          </div>

          <div>
            <label htmlFor="agent-strengths" className="block text-xs text-muted">
              Strengths
            </label>
            <input
              id="agent-strengths"
              type="text"
              value={strengths}
              onChange={(e) => setStrengths(e.target.value)}
              placeholder="Scripting, coding, market research, video teardowns..."
              className="mt-1.5 min-h-[44px] w-full border border-[rgba(255,214,160,0.24)] bg-ink px-3 text-sm text-text"
            />
          </div>

          <div>
            <label htmlFor="agent-notes" className="block text-xs text-muted">
              Notes
            </label>
            <textarea
              id="agent-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="When to pick this agent..."
              className="mt-1.5 w-full border border-[rgba(255,214,160,0.24)] bg-ink px-3 py-2 text-sm text-text"
            />
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs text-muted">Marker colour</span>
            <div className="flex flex-wrap gap-2">
              {QUIET_SWATCHES.map((swatch) => (
                <button
                  key={swatch.value}
                  type="button"
                  onClick={() => setColor(swatch.value)}
                  className={`inline-flex min-h-[44px] items-center gap-2 border px-3 text-xs transition-colors ${
                    color === swatch.value
                      ? 'border-ember text-text'
                      : 'border-[rgba(255,214,160,0.24)] text-muted hover:text-text'
                  }`}
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: swatch.value }}
                    aria-hidden="true"
                  />
                  <span>{swatch.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="submit"
              className="inline-flex min-h-[44px] items-center gap-2 bg-ember px-5 text-sm font-medium text-ink"
            >
              <Check className="h-4 w-4" aria-hidden="true" />
              <span>Save agent</span>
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

      {/* Registry List */}
      <ul className="divide-y divide-white/10 hairline-t hairline-b">
        {state.agents.map((agent) => {
          const missingUrl = !agent.url.trim();
          return (
            <li
              key={agent.id}
              className="flex flex-col gap-4 py-6 sm:flex-row sm:items-start sm:justify-between"
            >
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-3">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: agent.color || '#FF7A1A' }}
                    aria-hidden="true"
                  />
                  <h3 className="text-lg font-medium text-text">{agent.name}</h3>
                  {missingUrl && (
                    <span className="text-xs text-ember">URL needed — click Edit to add</span>
                  )}
                </div>

                {agent.strengths && (
                  <p className="text-sm text-text/90">{agent.strengths}</p>
                )}

                {agent.notes && (
                  <p className="text-xs leading-relaxed text-muted">{agent.notes}</p>
                )}

                {agent.url && (
                  <a
                    href={agent.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 pt-1 text-xs text-muted hover:text-ember"
                  >
                    <span>{agent.url}</span>
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => startEdit(agent)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 border border-[rgba(255,214,160,0.24)] bg-surface px-3.5 text-xs text-text transition-colors hover:border-ember hover:text-ember"
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{missingUrl ? 'Add URL' : 'Edit'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => actions.deleteAgent(agent.id)}
                  aria-label={`Delete agent ${agent.name}`}
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-muted transition-colors hover:text-ember"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
