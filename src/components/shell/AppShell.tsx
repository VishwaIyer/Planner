'use client';

import * as Dialog from '@radix-ui/react-dialog';
import {
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Undo2,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { MOBILE_PRIMARY_NAV, NAV_GROUPS } from '@/lib/navigation';
import { subscribeFocus } from '@/lib/focus/deepFocus';
import { useSecondBrain } from '@/lib/store/useSecondBrain';
import { CommandBar } from './CommandBar';
import { MidnightCutOverlay } from './MidnightCutOverlay';
import { NavIcon } from './NavIcon';
import { QuickCaptureModal } from './QuickCaptureModal';
import { FileNotice } from './FileNotice';
import { UnreadableDataNotice } from './UnreadableDataNotice';

const STORAGE_KEY = 'sb2027:sidebar-collapsed';

export function AppShell({ children }: { children: ReactNode }) {
  // A focus session keeps counting, and its bell rings, whichever page is open.
  useEffect(() => subscribeFocus(() => {}), []);
  const pathname = usePathname();
  const { state, canUndo, actions } = useSecondBrain();
  const [collapsed, setCollapsed] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [captureOpen, setCaptureOpen] = useState(false);

  const untriagedCount = state.inbox.filter((item) => !item.triagedTo).length;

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
      // Ctrl/Cmd + K opens Command Bar anywhere
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
        return;
      }

      const target = e.target as HTMLElement | null;
      const inField =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (!inField && !e.metaKey && !e.ctrlKey && !e.altKey) {
        if (e.key === '[') {
          e.preventDefault();
          toggleCollapsed();
        } else if (e.key.toLowerCase() === 'c' && !commandOpen && !captureOpen) {
          e.preventDefault();
          setCaptureOpen(true);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [commandOpen, captureOpen]);

  return (
    <div className="warm-page flex min-h-[100dvh] text-text">
      {/* Desktop Collapsible Sidebar (>= 640px) */}
      <aside
        aria-label="Primary navigation"
        className={`sticky top-0 z-20 hidden h-[100dvh] shrink-0 flex-col hairline-r warm-side transition-[width] duration-200 ease-out sm:flex ${
          collapsed ? 'w-[68px]' : 'w-[228px]'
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

        {/* Command Bar & Quick Capture triggers */}
        <div className={`px-2 pb-3 ${collapsed ? 'space-y-1' : 'flex items-center gap-1.5'}`}>
          <button
            type="button"
            onClick={() => setCommandOpen(true)}
            aria-label="Open command bar"
            title="Command bar (Ctrl/Cmd+K)"
            className={`flex min-h-[40px] items-center rounded-md border border-[rgba(255,214,160,0.15)] bg-surface/60 text-xs text-muted transition-colors hover:border-[rgba(255,214,160,0.3)] hover:text-text ${
              collapsed ? 'w-full justify-center' : 'flex-1 justify-between px-2.5'
            }`}
          >
            <span className="inline-flex items-center gap-2">
              <Search className="h-3.5 w-3.5 shrink-0" strokeWidth={1.5} />
              {!collapsed && <span>Search</span>}
            </span>
            {!collapsed && <kbd className="font-num text-[10px] text-muted/90">⌘K</kbd>}
          </button>

          <button
            type="button"
            onClick={() => setCaptureOpen(true)}
            aria-label="Quick capture"
            title="Quick capture (C)"
            className={`flex h-10 items-center justify-center rounded-md border border-[rgba(255,214,160,0.15)] bg-surface/60 text-muted transition-colors hover:border-ember/50 hover:text-ember ${
              collapsed ? 'w-full' : 'w-10 shrink-0'
            }`}
          >
            <Plus className="h-4 w-4" strokeWidth={1.6} />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-2 pb-6">
          {NAV_GROUPS.map((group, groupIndex) => (
            <div key={group.label} className={groupIndex === 0 ? 'mt-1' : 'mt-5'}>
              {!collapsed ? (
                <div className="px-3 pb-1.5 text-[11px] font-medium tracking-[0.04em] text-muted/90">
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
                  const showInboxBadge = item.href === '/inbox' && untriagedCount > 0;
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        aria-current={active ? 'page' : undefined}
                        title={collapsed ? item.label : undefined}
                        className={`group relative flex min-h-[38px] items-center pointer-coarse:min-h-[44px] rounded-md text-[13.5px] transition-colors duration-150 ${
                          collapsed ? 'justify-center px-0 py-2' : 'gap-2.5 px-3 py-1.5'
                        } ${
                          active
                            ? 'bg-[rgba(255,214,160,0.13)] text-text'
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
                            active ? 'text-ember' : 'text-muted group-hover:text-text'
                          }`}
                        />
                        {!collapsed && (
                          <span className="flex min-w-0 flex-1 items-center justify-between gap-2">
                            <span className="truncate">{item.label}</span>
                            {showInboxBadge && (
                              <span className="font-num text-[11px] text-ember">
                                {untriagedCount}
                              </span>
                            )}
                          </span>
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
          <div className="flex items-center justify-between hairline-t px-4 py-3 text-[11px] text-muted/90">
            <span>
              <kbd className="rounded bg-raised px-1.5 py-0.5 font-num text-text/80">[</kbd>{' '}
              sidebar ·{' '}
              <kbd className="rounded bg-raised px-1.5 py-0.5 font-num text-text/80">c</kbd>{' '}
              capture
            </span>
            {canUndo && (
              <button
                type="button"
                onClick={actions.undo}
                aria-label="Undo last change"
                title="Undo last change"
                className="inline-flex h-8 w-8 items-center justify-center rounded text-muted hover:bg-surface hover:text-text"
              >
                <Undo2 className="h-3.5 w-3.5" strokeWidth={1.5} />
              </button>
            )}
          </div>
        )}
      </aside>

      {/* Main Content Area */}
      <main className="flex min-w-0 flex-1 flex-col pb-24 sm:pb-0">
        <FileNotice />
        <UnreadableDataNotice />
        {children}
      </main>

      {/* Mobile Quick Capture Floating Action Button (< 640px) */}
      <button
        type="button"
        onClick={() => setCaptureOpen(true)}
        aria-label="Quick capture"
        className="fixed bottom-[calc(env(safe-area-inset-bottom)+76px)] right-4 z-30 flex h-12 w-12 items-center justify-center rounded-full bg-ember text-ink shadow-lg transition-transform duration-150 active:scale-95 sm:hidden"
      >
        <Plus className="h-5 w-5" strokeWidth={2.2} />
      </button>

      {/* Mobile Bottom Navigation (< 640px) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 hairline-t bg-ink/95 pb-[env(safe-area-inset-bottom)] sm:hidden"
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
              <Dialog.Content
                aria-describedby={undefined}
                className="fixed inset-x-0 bottom-0 z-50 max-h-[82dvh] overflow-y-auto hairline-t bg-raised px-5 pb-[calc(env(safe-area-inset-bottom)+24px)] pt-5 text-text"
              >
                <div className="mb-4 flex items-center justify-between">
                  <Dialog.Title className="font-title-display text-lg text-text">
                    All sections
                  </Dialog.Title>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setMoreOpen(false);
                        setCommandOpen(true);
                      }}
                      aria-label="Search everything"
                      className="flex h-11 w-11 items-center justify-center rounded-md text-muted hover:bg-surface hover:text-text"
                    >
                      <Search className="h-4 w-4" strokeWidth={1.5} />
                    </button>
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
                </div>

                <div className="space-y-5">
                  {NAV_GROUPS.map((group) => (
                    <div key={group.label}>
                      <div className="mb-2 text-xs text-muted/90">{group.label}</div>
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

      {/* Global Overlays */}
      <CommandBar open={commandOpen} onOpenChange={setCommandOpen} />
      <QuickCaptureModal open={captureOpen} onOpenChange={setCaptureOpen} />
      <MidnightCutOverlay />
    </div>
  );
}
