'use client';

import { useState, type FormEvent } from 'react';
import { normalizeUrl } from '@/components/dashboard/links';
import type { Settings } from '@/lib/schemas';
import { useSecondBrain } from '@/lib/store/useSecondBrain';

const BACKGROUNDS: Array<{ value: Settings['dashboardBackground']; label: string }> = [
  { value: 'art', label: 'Shiva, Krishna, Karna: night' },
  { value: 'sunset', label: 'Shiva, Krishna, Karna: sunset' },
  { value: 'custom', label: 'My own image' },
  { value: 'plain', label: 'Plain black' },
];

export function DashboardSettings() {
  const { state, actions } = useSecondBrain();
  const { dashboardHeading, dashboardBackground, customBackgroundUrl } = state.settings;
  const [heading, setHeading] = useState(dashboardHeading);
  const [imageUrl, setImageUrl] = useState(customBackgroundUrl);

  const save = (e: FormEvent) => {
    e.preventDefault();
    actions.updateSettings({
      dashboardHeading: heading.trim() || dashboardHeading,
      customBackgroundUrl: normalizeUrl(imageUrl),
    });
  };

  return (
    <form onSubmit={save} className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
      <label className="space-y-1.5 text-sm text-muted">
        <span>Dashboard heading</span>
        <input
          value={heading}
          maxLength={60}
          onChange={(e) => setHeading(e.target.value)}
          className="dash-input"
        />
      </label>
      <label className="space-y-1.5 text-sm text-muted">
        <span>Background</span>
        <select
          value={dashboardBackground}
          onChange={(e) => {
            const picked = BACKGROUNDS.find((b) => b.value === e.target.value);
            if (picked) actions.updateSettings({ dashboardBackground: picked.value });
          }}
          className="dash-input"
        >
          {BACKGROUNDS.map((b) => (
            <option key={b.value} value={b.value}>
              {b.label}
            </option>
          ))}
        </select>
      </label>
      {dashboardBackground === 'custom' && (
        <label className="space-y-1.5 text-sm text-muted sm:col-span-2">
          <span>Image address</span>
          <input
            value={imageUrl}
            inputMode="url"
            placeholder="https://"
            onChange={(e) => setImageUrl(e.target.value)}
            className="dash-input"
          />
        </label>
      )}
      <div className="sm:col-span-2">
        <button type="submit" className="dash-secondary">
          Save heading{dashboardBackground === 'custom' && ' and image'}
        </button>
      </div>
    </form>
  );
}

const CONNECTIONS = [
  { name: 'Notion', gives: 'Morning Gyan, one concept a day, and your latest papers, projects and notes' },
  { name: 'Laptop and phone sync', gives: 'The same planner on both devices' },
  { name: 'Google Drive', gives: 'A live file list from your chess folders' },
  { name: 'YouTube', gives: 'Channel numbers and latest videos' },
  { name: 'Instagram', gives: 'Followers and recent posts for three accounts' },
];

export function ConnectionsSection() {
  return (
    <section
      id="connections"
      aria-labelledby="settings-connections-heading"
      className="mt-10 scroll-mt-6 hairline-t pt-6"
    >
      <h2 id="settings-connections-heading" className="font-title-display text-lg text-text">
        Connections
      </h2>
      <p className="mt-1 text-sm text-muted">
        None of these are connected yet. Until then, the dashboard opens them as links.
      </p>
      <ul className="mt-4 divide-y divide-[rgba(243,236,228,0.08)]">
        {CONNECTIONS.map((c) => (
          <li key={c.name} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 py-3">
            <span className="text-sm text-text">{c.name}</span>
            <span className="text-sm text-muted">{c.gives}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
