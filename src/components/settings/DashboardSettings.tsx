'use client';

import { useState, type FormEvent } from 'react';
import { instagramProblem } from '@/components/dashboard/ContentCards';
import { notionProblem } from '@/components/dashboard/FeedCards';
import { normalizeUrl } from '@/components/dashboard/links';
import type { Settings } from '@/lib/schemas';
import { INSTAGRAM_ACCOUNTS, type InstagramAccount } from '@/lib/domain/instagramFeed';
import { refreshInstagram, useInstagram } from '@/lib/store/useInstagram';
import { refreshNotion, useNotion } from '@/lib/store/useNotion';
import { useSecondBrain } from '@/lib/store/useSecondBrain';

const BACKGROUNDS: Array<{ value: Settings['dashboardBackground']; label: string }> = [
  { value: 'sunrise', label: 'Shiva, Krishna, Karna: golden sunrise' },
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
  { name: 'Laptop and phone sync', gives: 'The same planner on both devices' },
  { name: 'Google Drive', gives: 'A live file list from your chess folders' },
  { name: 'YouTube', gives: 'Channel numbers and latest videos' },
  { name: 'LinkedIn', gives: 'A link only: LinkedIn isn’t granting apps access to personal posts' },
];

function NotionConnection() {
  const { status, data } = useNotion();
  const [checking, setChecking] = useState(false);
  const missing = data?.missing ?? [];
  const message =
    status === 'loading'
      ? 'Checking…'
      : status === 'ok'
        ? missing.length > 0
          ? `Connected, but the key can’t see: ${missing.join(', ')}.`
          : 'Connected.'
        : notionProblem(status);

  const check = async () => {
    setChecking(true);
    await refreshNotion(true);
    setChecking(false);
  };

  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 hairline-t pt-4">
      <div className="min-w-0">
        <h3 className="text-sm text-text">Notion</h3>
        <p role="status" className="mt-1 text-sm text-muted">
          {message}
        </p>
        <p className="mt-1 max-w-xl text-sm text-muted">
          Brings in Morning Gyan, one concept a day, your latest papers, projects and notes, and what’s
          inside Personal Brand and BrewNova. The planner only
          reads Notion. The key goes in .env.local as NOTION_API_KEY; the steps are in docs/NOTION_SETUP.md.
        </p>
      </div>
      <button type="button" onClick={check} disabled={checking} className="dash-secondary disabled:opacity-50">
        {checking ? 'Checking…' : 'Check connection'}<span className="sr-only"> to Notion</span>
      </button>
    </div>
  );
}

const INSTAGRAM_NAMES: Record<InstagramAccount, { name: string; key: string }> = {
  main: { name: 'Tech, AI and lifestyle', key: 'INSTAGRAM_TOKEN_MAIN' },
  chess: { name: 'Chess', key: 'INSTAGRAM_TOKEN_CHESS' },
  brewnova: { name: 'BrewNova', key: 'INSTAGRAM_TOKEN_BREWNOVA' },
};

function InstagramConnection() {
  const accounts = useInstagram();
  const [checking, setChecking] = useState(false);
  const check = async () => {
    setChecking(true);
    await refreshInstagram(true);
    setChecking(false);
  };
  return (
    <div className="mt-6 hairline-t pt-4">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h3 className="text-sm text-text">Instagram</h3>
          <p className="mt-1 max-w-xl text-sm text-muted">
            Brings in followers and your three latest posts. The planner only reads; it can’t post. Each account needs
            to be Business or Creator, and its own token in .env.local. The steps are in docs/INSTAGRAM_SETUP.md.
          </p>
        </div>
        <button type="button" onClick={check} disabled={checking} className="dash-secondary disabled:opacity-50">
          {checking ? 'Checking…' : 'Check connection'}
          <span className="sr-only"> to Instagram</span>
        </button>
      </div>
      <ul role="status" className="mt-3 divide-y divide-[rgba(255,214,160,0.12)]">
        {INSTAGRAM_ACCOUNTS.map((id) => {
          const { status, data } = accounts[id];
          return (
            <li key={id} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 py-3 text-sm">
              <span className="min-w-0 text-text">
                {INSTAGRAM_NAMES[id].name}{' '}
                <span className="break-all text-[13px] text-muted">{INSTAGRAM_NAMES[id].key}</span>
              </span>
              <span className="text-muted">
                {status === 'loading'
                  ? 'Checking…'
                  : status === 'ok'
                    ? `Connected as @${data?.username}.`
                    : instagramProblem(status)}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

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
      <NotionConnection />
      <InstagramConnection />
      <p className="mt-6 text-sm text-muted">These aren’t live. The dashboard opens them as links.</p>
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
