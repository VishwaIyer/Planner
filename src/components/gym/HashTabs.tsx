'use client';

import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';

export interface TabItem {
  id: string;
  label: string;
  content: ReactNode;
}

/** Tabs that remember their place in the address, so other pages can link straight to one. */
export function HashTabs({ label, tabs }: { label: string; tabs: TabItem[] }) {
  const [active, setActive] = useState(tabs[0]!.id);
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const ids = tabs.map((t) => t.id).join(' ');

  useEffect(() => {
    const read = () => {
      const id = window.location.hash.slice(1);
      if (ids.split(' ').includes(id)) setActive(id);
    };
    read();
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, [ids]);

  const open = (id: string) => {
    setActive(id);
    window.history.replaceState(window.history.state, '', `#${id}`);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const at = tabs.findIndex((t) => t.id === active);
    const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: tabs.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    const next = tabs[(to + tabs.length) % tabs.length]!.id;
    open(next);
    buttons.current.get(next)?.focus();
  };

  const current = tabs.find((t) => t.id === active) ?? tabs[0]!;
  return (
    <>
      <div role="tablist" aria-label={label} onKeyDown={onKeyDown} className="mt-6 flex flex-wrap gap-x-5 hairline-b">
        {tabs.map((t) => (
          <button
            key={t.id}
            ref={(el) => {
              if (el) buttons.current.set(t.id, el);
            }}
            type="button"
            role="tab"
            id={`tab-${t.id}`}
            aria-selected={t.id === current.id}
            aria-controls={`panel-${t.id}`}
            tabIndex={t.id === current.id ? 0 : -1}
            onClick={() => open(t.id)}
            className={`-mb-px min-h-[44px] border-b-2 text-sm ${
              t.id === current.id ? 'border-text text-text' : 'border-transparent text-muted hover:text-text'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`panel-${current.id}`} aria-labelledby={`tab-${current.id}`} className="pt-6">
        {current.content}
      </div>
    </>
  );
}
