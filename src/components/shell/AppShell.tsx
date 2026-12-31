'use client';

import * as Dialog from '@radix-ui/react-dialog';
import { Menu, PanelLeftClose, PanelLeftOpen, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { MOBILE_PRIMARY_NAV, NAV_GROUPS } from '@/lib/navigation';
import { NavIcon } from './NavIcon';

const STORAGE_KEY = 'sb2027:sidebar-collapsed';

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === '1') setCollapsed(true);
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(STORAGE_KEY, next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inField =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (!inField && !e.metaKey && !e.ctrlKey && !e.altKey && e.key === '[') {
        e.preventDefault();
        toggleCollapsed();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <div className="flex min-h-[100dvh] bg-ink text-text">
      {/* Desktop Collapsible Sidebar (>= 1024px) */}
      <aside
        aria-label="Primary navigation"
        className={`sticky top-0 hidden h-[100dvh] shrink-0 flex-col hairline-r bg-ink transition-[width] duration-200 ease-out lg:flex ${
          collapsed ? 'w-[68px]' : 'w-[224px]'
        }`}
      >
        <div className="flex h-16 items-center justify-between px-4">
          {!collapsed && (
            <Link
              href="/"
              className="flex min-h-[44px] items-center gap-2.5 text-sm font-medium tracking-[0.06em] text-text"
            >
              <span
                aria-hidden="true"
                className="inline-block h-1.5 w-1.5 rounded-full bg-ember"
              />
              <span className="font-num">2027</span>
            </Link>
          )}
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar ([)' : 'Collapse sidebar ([)'}
            className={`flex h-11 w-11 items-center justify-center rounded-md text-muted transition-colors duration-150 hover:bg-surface hover:text-text ${
              collapsed ? 'mx-auto' : ''
            }`}
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" strokeWidth={1.5} />
            ) : (
              <PanelLeftClose className="h-4 w-4" strokeWidth={1.5} />
            )}
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-2 pb-6">
          {NAV_GROUPS.map((group, groupIndex) => (
            <div
              key={group.label}
              className={groupIndex === 0 ? 'mt-1' : 'mt-5'}
            >
              {!collapsed ? (
                <div className="px-3 pb-1.5 text-[11px] font-medium tracking-[0.04em] text-muted/70">
                  {group.label}
                </div>
              ) : (
                <div className="mx-3 mb-2 hairline-t" aria-hidden="true" />
              )}
              <ul className="space-y-0.5">
                {group.items.map((item) => {
                  const active =
                    item.href === '/'
                      ? pathname === '/'
                      : pathname.startsWith(item.href);
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        aria-current={active ? 'page' : undefined}
                        title={collapsed ? item.label : undefined}
                        className={`group relative flex min-h-[38px] items-center rounded-md text-[13.5px] transition-colors duration-150 ${
                          collapsed
                            ? 'justify-center px-0 py-2'
                            : 'gap-2.5 px-3 py-1.5'
                        } ${
                          active
                            ? 'bg-surface text-text'
                            : 'text-muted hover:bg-surface/60 hover:text-text'
                        }`}
                      >
                        {active && (
                          <span
                            aria-hidden="true"
                            className="absolute left-0 top-2 bottom-2 w-[2px] rounded-full bg-ember"
                          />
                        )}
                        <NavIcon
                          name={item.icon}
                          className={`h-4 w-4 shrink-0 ${
                            active
                              ? 'text-ember'
                              : 'text-muted group-hover:text-text'
                          }`}
                        />
                        {!collapsed && (
                          <span className="truncate">{item.label}</span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        {!collapsed && (
          <div className="hairline-t px-4 py-3 text-[11px] text-muted/80">
            Press <kbd className="rounded bg-raised px-1.5 py-0.5 font-num text-text/80">[</kbd> to collapse
          </div>
        )}
      </aside>

      {/* Main Content Area */}
      <main className="flex min-w-0 flex-1 flex-col pb-20 lg:pb-0">
        {children}
      </main>

      {/* Mobile Bottom Navigation (< 1024px) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 hairline-t bg-ink/95 pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        <div className="mx-auto grid h-16 max-w-lg grid-cols-5">
          {MOBILE_PRIMARY_NAV.map((item) => {
            const active =
              item.href === '/'
                ? pathname === '/'
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`relative flex min-h-[44px] flex-col items-center justify-center gap-1 text-[11px] transition-colors duration-150 ${
                  active ? 'text-text' : 'text-muted'
                }`}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 left-5 right-5 h-[2px] bg-ember"
                  />
                )}
                <NavIcon
                  name={item.icon}
                  className={`h-[18px] w-[18px] ${
                    active ? 'text-ember' : 'text-muted'
                  }`}
                />
                <span>{item.label}</span>
              </Link>
            );
          })}

          <Dialog.Root open={moreOpen} onOpenChange={setMoreOpen}>
            <Dialog.Trigger asChild>
              <button
                type="button"
                aria-label="More navigation"
                className="flex min-h-[44px] flex-col items-center justify-center gap-1 text-[11px] text-muted transition-colors duration-150 hover:text-text"
              >
                <Menu className="h-[18px] w-[18px]" strokeWidth={1.5} />
                <span>More</span>
              </button>
            </Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Overlay className="fixed inset-0 z-40 bg-ink/80" />
              <Dialog.Content className="fixed inset-x-0 bottom-0 z-50 max-h-[82dvh] overflow-y-auto hairline-t bg-raised px-5 pb-[calc(env(safe-area-inset-bottom)+24px)] pt-5 text-text">
                <div className="mb-5 flex items-center justify-between">
                  <Dialog.Title className="font-title-display text-lg text-text">
                    All sections
                  </Dialog.Title>
                  <Dialog.Close asChild>
                    <button
                      type="button"
                      aria-label="Close menu"
                      className="flex h-11 w-11 items-center justify-center rounded-md text-muted hover:bg-surface hover:text-text"
                    >
                      <X className="h-5 w-5" strokeWidth={1.5} />
                    </button>
                  </Dialog.Close>
                </div>

                <div className="space-y-5">
                  {NAV_GROUPS.map((group) => (
                    <div key={group.label}>
                      <div className="mb-2 text-xs text-muted/80">
                        {group.label}
                      </div>
                      <ul className="grid grid-cols-1 gap-1 sm:grid-cols-2">
                        {group.items.map((item) => {
                          const active =
                            item.href === '/'
                              ? pathname === '/'
                              : pathname.startsWith(item.href);
                          return (
                            <li key={item.href}>
                              <Link
                                href={item.href}
                                onClick={() => setMoreOpen(false)}
                                className={`flex min-h-[44px] items-center gap-3 rounded-md px-3 text-sm transition-colors ${
                                  active
                                    ? 'bg-surface text-ember'
                                    : 'text-text hover:bg-surface'
                                }`}
                              >
                                <NavIcon
                                  name={item.icon}
                                  className="h-4 w-4 shrink-0"
                                />
                                <span>{item.label}</span>
                              </Link>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  ))}
                </div>
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
        </div>
      </nav>
    </div>
  );
}
