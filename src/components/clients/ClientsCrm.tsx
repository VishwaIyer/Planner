'use client';

import React, { useMemo, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import {
  AlertCircle,
  Check,
  ChevronLeft,
  ChevronRight,
  FileText,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useSecondBrain, makeId } from '@/lib/store/useSecondBrain';
import type { Client, ClientInvoice, ClientProject, ClientStage } from '@/lib/schemas';
import { getDublinParts } from '@/lib/domain/time';
import { formatMinorUnits, parseAmountToMinor } from '@/lib/domain/budget';

const STAGES: { key: ClientStage; label: string }[] = [
  { key: 'lead', label: 'Lead' },
  { key: 'contacted', label: 'Contacted' },
  { key: 'call_booked', label: 'Call booked' },
  { key: 'proposal', label: 'Proposal' },
  { key: 'active', label: 'Active' },
  { key: 'done', label: 'Done' },
];

const SERVICE_TYPES: { value: Client['serviceType']; label: string }[] = [
  { value: 'ai_consulting', label: 'AI consulting' },
  { value: 'video_editing', label: 'Video editing' },
  { value: 'brand_content', label: 'Brand content' },
  { value: 'startup', label: 'Startup venture' },
];

function formatMoneyMinor(minor: number, currency: 'EUR' | 'INR'): string {
  return formatMinorUnits(minor, currency, false);
}

function parseMajorToMinor(raw: string): number {
  const parsed = parseAmountToMinor(raw);
  return parsed !== null && parsed > 0 ? parsed : 0;
}

function createDraftClient(stage: ClientStage = 'lead'): Client {
  const now = new Date().toISOString();
  const today = getDublinParts().dateKey;
  return {
    id: makeId('client'),
    name: '',
    company: '',
    serviceType: 'ai_consulting',
    stage,
    nextAction: '',
    nextActionDateKey: stage === 'done' ? null : today,
    contactInfo: '',
    notes: '',
    projects: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function ClientsCrm() {
  const { state, actions } = useSecondBrain();
  const dublinToday = useMemo(() => getDublinParts().dateKey, []);

  const [serviceFilter, setServiceFilter] = useState<'all' | Client['serviceType']>('all');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [draft, setDraft] = useState<Client>(() => createDraftClient());
  const [isNew, setIsNew] = useState(true);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Inline new-project state inside drawer
  const [newProjTitle, setNewProjTitle] = useState('');
  const [newProjWeeklyFee, setNewProjWeeklyFee] = useState('');
  const [newProjCurrency, setNewProjCurrency] = useState<'EUR' | 'INR'>('EUR');

  // Inline new-invoice state keyed by projectId
  const [invoiceDrafts, setInvoiceDrafts] = useState<Record<string, { label: string; amount: string }>>({});

  const filteredClients = useMemo(() => {
    return state.clients.filter((c) => {
      if (serviceFilter !== 'all' && c.serviceType !== serviceFilter) return false;
      return true;
    });
  }, [state.clients, serviceFilter]);

  const clientsByStage = useMemo(() => {
    const map: Record<ClientStage, Client[]> = {
      lead: [],
      contacted: [],
      call_booked: [],
      proposal: [],
      active: [],
      done: [],
    };
    for (const c of filteredClients) {
      map[c.stage].push(c);
    }
    return map;
  }, [filteredClients]);

  // Keep drawer draft in sync when invoice paid status changes in store
  const liveClient = useMemo(
    () => (isNew ? null : state.clients.find((c) => c.id === draft.id) ?? null),
    [state.clients, draft.id, isNew]
  );

  function openNew(stage: ClientStage = 'lead') {
    setDraft(createDraftClient(stage));
    setIsNew(true);
    setValidationError(null);
    setNewProjTitle('');
    setNewProjWeeklyFee('');
    setDrawerOpen(true);
  }

  function openExisting(client: Client) {
    setDraft({
      ...client,
      projects: client.projects.map((p) => ({
        ...p,
        invoices: p.invoices.map((inv) => ({ ...inv })),
      })),
    });
    setIsNew(false);
    setValidationError(null);
    setNewProjTitle('');
    setNewProjWeeklyFee('');
    setDrawerOpen(true);
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.name.trim()) {
      setValidationError('Enter a client or contact name.');
      return;
    }
    const isOpenLead = draft.stage !== 'done';
    if (isOpenLead && (!draft.nextAction.trim() || !draft.nextActionDateKey)) {
      setValidationError('Every open lead requires both a Next Action and a Next Action Date.');
      return;
    }

    const now = new Date().toISOString();
    actions.upsertClient({
      ...draft,
      name: draft.name.trim(),
      company: draft.company.trim(),
      nextAction: draft.nextAction.trim(),
      nextActionDateKey: draft.nextActionDateKey || null,
      updatedAt: now,
    });
    setDrawerOpen(false);
  }

  function stepStage(client: Client, direction: -1 | 1) {
    const idx = STAGES.findIndex((s) => s.key === client.stage);
    const nextStage = STAGES[idx + direction];
    if (!nextStage) return;
    actions.upsertClient({
      ...client,
      stage: nextStage.key,
      updatedAt: new Date().toISOString(),
    });
  }

  function handleAddProject() {
    if (!newProjTitle.trim()) return;
    const project: ClientProject = {
      id: makeId('cproj'),
      title: newProjTitle.trim(),
      weeklyFeeMinor: parseMajorToMinor(newProjWeeklyFee),
      currency: newProjCurrency,
      invoices: [],
    };
    const nextDraft: Client = {
      ...draft,
      projects: [...draft.projects, project],
      updatedAt: new Date().toISOString(),
    };
    setDraft(nextDraft);
    if (!isNew) {
      actions.upsertClient(nextDraft);
    }
    setNewProjTitle('');
    setNewProjWeeklyFee('');
  }

  function handleAddInvoice(projectId: string) {
    const form = invoiceDrafts[projectId];
    if (!form || !form.label.trim()) return;
    const amountMinor = parseMajorToMinor(form.amount);
    if (amountMinor <= 0) return;

    const project = draft.projects.find((p) => p.id === projectId);
    if (!project) return;

    const invoice: ClientInvoice = {
      id: makeId('inv'),
      label: form.label.trim(),
      amountMinor,
      currency: project.currency,
      fxRateToEur: project.currency === 'EUR' ? 1 : state.settings.defaultEurInrRate,
      paid: false,
      paidDateKey: null,
      syncedBudgetEntryId: null,
    };

    const nextDraft: Client = {
      ...draft,
      projects: draft.projects.map((p) =>
        p.id === projectId ? { ...p, invoices: [...p.invoices, invoice] } : p
      ),
      updatedAt: new Date().toISOString(),
    };
    setDraft(nextDraft);
    if (!isNew) {
      actions.upsertClient(nextDraft);
    }
    setInvoiceDrafts((prev) => ({ ...prev, [projectId]: { label: '', amount: '' } }));
  }

  function handleToggleInvoicePaid(project: ClientProject, inv: ClientInvoice) {
    // Ensure client is saved before syncing to budget
    if (isNew) {
      if (!draft.name.trim()) {
        setValidationError('Save the client name before marking an invoice paid.');
        return;
      }
      if (draft.stage !== 'done' && (!draft.nextAction.trim() || !draft.nextActionDateKey)) {
        setValidationError('Add a Next Action and Date before syncing an invoice.');
        return;
      }
      actions.upsertClient(draft);
      setIsNew(false);
    }

    if (!inv.paid) {
      actions.markClientInvoicePaid(draft.id, project.id, inv.id, dublinToday);
      setDraft((prev) => ({
        ...prev,
        projects: prev.projects.map((p) =>
          p.id !== project.id
            ? p
            : {
                ...p,
                invoices: p.invoices.map((i) =>
                  i.id === inv.id ? { ...i, paid: true, paidDateKey: i.paidDateKey ?? dublinToday } : i
                ),
              }
        ),
      }));
      setFeedback(`Marked "${inv.label}" paid and synced a single income entry to Budget.`);
    } else {
      // Unmark paid and remove synced budget entry to avoid double-counting
      const syncedId =
        liveClient?.projects
          .find((p) => p.id === project.id)
          ?.invoices.find((i) => i.id === inv.id)?.syncedBudgetEntryId ?? inv.syncedBudgetEntryId;
      if (syncedId) {
        actions.deleteBudgetEntry(syncedId);
      }
      const nextDraft: Client = {
        ...draft,
        projects: draft.projects.map((p) =>
          p.id !== project.id
            ? p
            : {
                ...p,
                invoices: p.invoices.map((i) =>
                  i.id === inv.id
                    ? { ...i, paid: false, paidDateKey: null, syncedBudgetEntryId: null }
                    : i
                ),
              }
        ),
        updatedAt: new Date().toISOString(),
      };
      setDraft(nextDraft);
      actions.upsertClient(nextDraft);
      setFeedback(`Marked "${inv.label}" unpaid and removed its linked Budget income entry.`);
    }
  }

  function handleCreateCaseStudy(client: Client) {
    const now = new Date().toISOString();
    const contentId = makeId('content');
    const title = `Case study: ${client.company || client.name} (${
      SERVICE_TYPES.find((s) => s.value === client.serviceType)?.label ?? client.serviceType
    })`;
    actions.upsertContentItem({
      id: contentId,
      title,
      pillar: 'tech',
      stage: 'idea',
      hook: `How we solved ${client.projects[0]?.title ?? 'the core bottleneck'} for ${client.company || client.name}.`,
      format: 'case_study',
      platforms: ['LinkedIn', 'YouTube'],
      script: client.notes ? `Client context:\n${client.notes}` : '',
      shotList: '',
      driveUrl: '',
      publishDateKey: null,
      result: '',
      parentContentId: null,
      createdAt: now,
      updatedAt: now,
    });
    actions.addBacklink({
      fromType: 'client',
      fromId: client.id,
      fromTitle: client.company ? `${client.name} (${client.company})` : client.name,
      toType: 'content',
      toId: contentId,
      toTitle: title,
      relation: 'case_study_idea',
    });
    setFeedback(`Created case study idea "${title}" in Content Studio.`);
  }

  const overdueCount = useMemo(() => {
    return state.clients.filter(
      (c) =>
        c.stage !== 'done' &&
        (!c.nextAction.trim() || !c.nextActionDateKey || c.nextActionDateKey <= dublinToday)
    ).length;
  }, [state.clients, dublinToday]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-8 sm:py-12">
      {/* Header */}
      <header className="flex flex-col gap-6 pb-8 hairline-b sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-title-wide text-3xl sm:text-4xl text-text">Clients & startup</h1>
          <p className="mt-2 max-w-xl text-sm text-muted">
            AI consulting, video editing, brand content, and startup ventures. Every open lead carries a next action and date.
          </p>
          {overdueCount > 0 && (
            <p className="mt-3 inline-flex items-center gap-2 text-sm text-ember">
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="font-num">{overdueCount}</span> open{' '}
              {overdueCount === 1 ? 'lead needs' : 'leads need'} action today or earlier.
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by service type"
            value={serviceFilter}
            onChange={(e) => setServiceFilter(e.target.value as 'all' | Client['serviceType'])}
            className="min-h-[44px] border border-[var(--hairline)] bg-surface px-3 text-sm text-text"
          >
            <option value="all">All work</option>
            {SERVICE_TYPES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => openNew('lead')}
            className="inline-flex min-h-[44px] items-center gap-2 bg-ember px-4 text-sm font-medium text-ink transition-opacity hover:opacity-90"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            New lead
          </button>
        </div>
      </header>

      {feedback && (
        <div className="mt-6 flex items-center justify-between border border-ember-dim bg-surface px-4 py-3 text-sm text-text">
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Dismiss notification"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-muted hover:text-text"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Empty state */}
      {state.clients.length === 0 ? (
        <section className="py-16">
          <h2 className="font-title-display text-xl text-text">No leads or clients yet</h2>
          <p className="mt-2 max-w-md text-sm text-muted">
            Track Irish AI consulting prospects, video editing retainers, and startup partners here. Paid invoices sync automatically to Budget without double-counting.
          </p>
          <button
            type="button"
            onClick={() => openNew('lead')}
            className="mt-6 inline-flex min-h-[44px] items-center gap-2 border border-ember px-4 text-sm text-ember transition-colors hover:bg-ember hover:text-ink"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add your first lead
          </button>
        </section>
      ) : (
        <section className="mt-8 overflow-x-auto pb-6" aria-label="Clients pipeline">
          <div className="grid min-w-[960px] grid-cols-6 gap-6">
            {STAGES.map((stage) => {
              const list = clientsByStage[stage.key];
              return (
                <div key={stage.key} className="flex flex-col">
                  <div className="flex items-baseline justify-between pb-3 hairline-b">
                    <h2 className="text-sm font-medium text-text">{stage.label}</h2>
                    <div className="flex items-center gap-2">
                      <span className="font-num text-xs text-muted">{list.length}</span>
                      <button
                        type="button"
                        onClick={() => openNew(stage.key)}
                        aria-label={`Add lead to ${stage.label}`}
                        className="inline-flex h-8 w-8 items-center justify-center text-muted hover:text-text"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-col divide-y divide-[var(--hairline)]">
                    {list.length === 0 ? (
                      <p className="py-6 text-xs text-muted/70">Empty.</p>
                    ) : (
                      list.map((client) => {
                        const stageIdx = STAGES.findIndex((s) => s.key === client.stage);
                        const needsAction =
                          client.stage !== 'done' &&
                          (!client.nextAction.trim() ||
                            !client.nextActionDateKey ||
                            client.nextActionDateKey <= dublinToday);
                        const totalPaidMinor = client.projects.reduce(
                          (acc, p) =>
                            acc + p.invoices.filter((i) => i.paid).reduce((s, i) => s + i.amountMinor, 0),
                          0
                        );
                        const unpaidCount = client.projects.reduce(
                          (acc, p) => acc + p.invoices.filter((i) => !i.paid).length,
                          0
                        );

                        return (
                          <article key={client.id} className="py-3.5">
                            <button
                              type="button"
                              onClick={() => openExisting(client)}
                              className="w-full text-left group"
                            >
                              <p className="text-xs text-muted">
                                {SERVICE_TYPES.find((s) => s.value === client.serviceType)?.label}
                              </p>
                              <h3 className="mt-1 text-sm font-medium text-text group-hover:text-ember transition-colors">
                                {client.name}
                              </h3>
                              {client.company && (
                                <p className="text-xs text-muted">{client.company}</p>
                              )}

                              {client.stage !== 'done' && (
                                <div
                                  className={`mt-2 text-xs ${
                                    needsAction ? 'text-ember' : 'text-muted'
                                  }`}
                                >
                                  <p className="line-clamp-2">
                                    {client.nextAction ? `Next: ${client.nextAction}` : 'Missing next action'}
                                  </p>
                                  <p className="mt-0.5 font-num">
                                    {client.nextActionDateKey ?? 'No date set'}
                                  </p>
                                </div>
                              )}

                              {(totalPaidMinor > 0 || unpaidCount > 0) && (
                                <p className="mt-2 font-num text-xs text-muted">
                                  {totalPaidMinor > 0 && `Paid ${formatMoneyMinor(totalPaidMinor, 'EUR')}`}
                                  {totalPaidMinor > 0 && unpaidCount > 0 && ' · '}
                                  {unpaidCount > 0 && `${unpaidCount} unpaid`}
                                </p>
                              )}
                            </button>

                            <div className="mt-2.5 flex items-center justify-between gap-1">
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={stageIdx <= 0}
                                  onClick={() => stepStage(client, -1)}
                                  aria-label={`Move ${client.name} back`}
                                  className="inline-flex h-8 w-8 items-center justify-center text-muted hover:text-text disabled:opacity-25"
                                >
                                  <ChevronLeft className="h-4 w-4" />
                                </button>
                                <button
                                  type="button"
                                  disabled={stageIdx >= STAGES.length - 1}
                                  onClick={() => stepStage(client, 1)}
                                  aria-label={`Move ${client.name} forward`}
                                  className="inline-flex h-8 w-8 items-center justify-center text-muted hover:text-text disabled:opacity-25"
                                >
                                  <ChevronRight className="h-4 w-4" />
                                </button>
                              </div>

                              {(client.stage === 'active' || client.stage === 'done') && (
                                <button
                                  type="button"
                                  onClick={() => handleCreateCaseStudy(client)}
                                  className="inline-flex min-h-[32px] items-center gap-1 px-2 text-xs text-muted hover:text-ember"
                                  title="Create a case study idea in Content Studio"
                                >
                                  <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                                  Case study
                                </button>
                              )}
                            </div>
                          </article>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Client Detail Drawer */}
      <Dialog.Root open={drawerOpen} onOpenChange={setDrawerOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-black/70" />
          <Dialog.Content className="fixed inset-y-0 right-0 z-50 flex w-full max-w-xl flex-col bg-surface hairline-l focus:outline-none">
            <div className="flex items-center justify-between px-6 py-4 hairline-b">
              <Dialog.Title className="font-title-display text-lg text-text">
                {isNew ? 'New lead' : draft.name || 'Edit client'}
              </Dialog.Title>
              <Dialog.Close asChild>
                <button
                  type="button"
                  aria-label="Close drawer"
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-muted hover:text-text"
                >
                  <X className="h-5 w-5" />
                </button>
              </Dialog.Close>
            </div>

            <form onSubmit={handleSave} className="flex flex-1 flex-col gap-5 overflow-y-auto px-6 py-6">
              {validationError && (
                <p className="border border-ember px-3 py-2 text-sm text-ember" role="alert">
                  {validationError}
                </p>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="client-name" className="block text-xs text-muted">
                    Contact / lead name
                  </label>
                  <input
                    id="client-name"
                    type="text"
                    value={draft.name}
                    onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                    placeholder="Aoife Byrne"
                    className="mt-1.5 min-h-[44px] w-full border border-[var(--hairline)] bg-ink px-3 text-sm text-text placeholder:text-muted/50"
                  />
                </div>
                <div>
                  <label htmlFor="client-company" className="block text-xs text-muted">
                    Company / venture
                  </label>
                  <input
                    id="client-company"
                    type="text"
                    value={draft.company}
                    onChange={(e) => setDraft({ ...draft, company: e.target.value })}
                    placeholder="Harbour Logistics Cork"
                    className="mt-1.5 min-h-[44px] w-full border border-[var(--hairline)] bg-ink px-3 text-sm text-text placeholder:text-muted/50"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="client-service" className="block text-xs text-muted">
                    Track
                  </label>
                  <select
                    id="client-service"
                    value={draft.serviceType}
                    onChange={(e) =>
                      setDraft({ ...draft, serviceType: e.target.value as Client['serviceType'] })
                    }
                    className="mt-1.5 min-h-[44px] w-full border border-[var(--hairline)] bg-ink px-3 text-sm text-text"
                  >
                    {SERVICE_TYPES.map((s) => (
                      <option key={s.value} value={s.value}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="client-stage" className="block text-xs text-muted">
                    Pipeline stage
                  </label>
                  <select
                    id="client-stage"
                    value={draft.stage}
                    onChange={(e) => setDraft({ ...draft, stage: e.target.value as ClientStage })}
                    className="mt-1.5 min-h-[44px] w-full border border-[var(--hairline)] bg-ink px-3 text-sm text-text"
                  >
                    {STAGES.map((s) => (
                      <option key={s.key} value={s.key}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Required Next Action + Date for open leads */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label htmlFor="client-next-action" className="block text-xs text-muted">
                    Next action {draft.stage !== 'done' && <span className="text-ember">(required)</span>}
                  </label>
                  <input
                    id="client-next-action"
                    type="text"
                    value={draft.nextAction}
                    onChange={(e) => setDraft({ ...draft, nextAction: e.target.value })}
                    placeholder="Send 2-page AI audit scope"
                    className="mt-1.5 min-h-[44px] w-full border border-[var(--hairline)] bg-ink px-3 text-sm text-text placeholder:text-muted/50"
                  />
                </div>
                <div>
                  <label htmlFor="client-next-date" className="block text-xs text-muted">
                    Action date {draft.stage !== 'done' && <span className="text-ember">(required)</span>}
                  </label>
                  <input
                    id="client-next-date"
                    type="date"
                    value={draft.nextActionDateKey ?? ''}
                    onChange={(e) => setDraft({ ...draft, nextActionDateKey: e.target.value || null })}
                    className="mt-1.5 min-h-[44px] w-full border border-[var(--hairline)] bg-ink px-3 font-num text-sm text-text"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="client-contact" className="block text-xs text-muted">
                  Contact info (email / LinkedIn / phone)
                </label>
                <input
                  id="client-contact"
                  type="text"
                  value={draft.contactInfo}
                  onChange={(e) => setDraft({ ...draft, contactInfo: e.target.value })}
                  className="mt-1.5 min-h-[44px] w-full border border-[var(--hairline)] bg-ink px-3 text-sm text-text"
                />
              </div>

              <div>
                <label htmlFor="client-notes" className="block text-xs text-muted">
                  Notes
                </label>
                <textarea
                  id="client-notes"
                  rows={3}
                  value={draft.notes}
                  onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
                  placeholder="Pain points, deliverables, scope..."
                  className="mt-1.5 w-full border border-[var(--hairline)] bg-ink p-3 text-sm text-text placeholder:text-muted/50"
                />
              </div>

              {/* Projects & Weekly Fees + Invoices */}
              <div className="pt-4 hairline-t">
                <h3 className="text-sm font-medium text-text">Projects, weekly fees & payments</h3>
                <p className="mt-1 text-xs text-muted">
                  Marking an invoice Paid syncs a single income entry to Budget automatically.
                </p>

                {draft.projects.length > 0 && (
                  <div className="mt-4 space-y-5">
                    {draft.projects.map((project) => {
                      const invForm = invoiceDrafts[project.id] ?? { label: '', amount: '' };
                      return (
                        <div key={project.id} className="border-l-2 border-[var(--hairline-strong)] pl-4">
                          <div className="flex items-baseline justify-between gap-2">
                            <p className="text-sm font-medium text-text">{project.title}</p>
                            <p className="font-num text-xs text-muted">
                              {formatMoneyMinor(project.weeklyFeeMinor, project.currency)} / wk
                            </p>
                          </div>

                          {project.invoices.length > 0 && (
                            <ul className="mt-2 divide-y divide-[var(--hairline)]">
                              {project.invoices.map((inv) => (
                                <li key={inv.id} className="flex items-center justify-between gap-2 py-2">
                                  <div>
                                    <p className="text-xs text-text">{inv.label}</p>
                                    <p className="font-num text-xs text-muted">
                                      {formatMoneyMinor(inv.amountMinor, inv.currency)}
                                      {inv.paid && inv.paidDateKey ? ` · Paid ${inv.paidDateKey}` : ' · Unpaid'}
                                    </p>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => handleToggleInvoicePaid(project, inv)}
                                    className={`inline-flex min-h-[44px] items-center gap-1.5 border px-3 text-xs transition-colors ${
                                      inv.paid
                                        ? 'border-ember bg-raised text-ember'
                                        : 'border-[var(--hairline)] bg-ink text-muted hover:text-text'
                                    }`}
                                  >
                                    {inv.paid && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                                    {inv.paid ? 'Paid' : 'Mark paid'}
                                  </button>
                                </li>
                              ))}
                            </ul>
                          )}

                          {/* Add invoice inline */}
                          <div className="mt-2 flex flex-wrap items-center gap-2">
                            <input
                              type="text"
                              value={invForm.label}
                              onChange={(e) =>
                                setInvoiceDrafts((prev) => ({
                                  ...prev,
                                  [project.id]: { ...invForm, label: e.target.value },
                                }))
                              }
                              placeholder="Week 1 retainer"
                              className="min-h-[44px] flex-1 min-w-[140px] border border-[var(--hairline)] bg-ink px-2.5 text-xs text-text placeholder:text-muted/50"
                            />
                            <input
                              type="text"
                              inputMode="decimal"
                              value={invForm.amount}
                              onChange={(e) =>
                                setInvoiceDrafts((prev) => ({
                                  ...prev,
                                  [project.id]: { ...invForm, amount: e.target.value },
                                }))
                              }
                              placeholder={`Amount (${project.currency})`}
                              className="min-h-[44px] w-28 border border-[var(--hairline)] bg-ink px-2.5 font-num text-xs text-text placeholder:text-muted/50"
                            />
                            <button
                              type="button"
                              onClick={() => handleAddInvoice(project.id)}
                              className="min-h-[44px] border border-[var(--hairline)] bg-raised px-3 text-xs text-text hover:border-ember"
                            >
                              Add invoice
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Add project form */}
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={newProjTitle}
                    onChange={(e) => setNewProjTitle(e.target.value)}
                    placeholder="New project title"
                    className="min-h-[44px] flex-1 min-w-[160px] border border-[var(--hairline)] bg-ink px-3 text-sm text-text placeholder:text-muted/50"
                  />
                  <input
                    type="text"
                    inputMode="decimal"
                    value={newProjWeeklyFee}
                    onChange={(e) => setNewProjWeeklyFee(e.target.value)}
                    placeholder="Weekly fee"
                    className="min-h-[44px] w-28 border border-[var(--hairline)] bg-ink px-3 font-num text-sm text-text placeholder:text-muted/50"
                  />
                  <select
                    aria-label="Project currency"
                    value={newProjCurrency}
                    onChange={(e) => setNewProjCurrency(e.target.value as 'EUR' | 'INR')}
                    className="min-h-[44px] border border-[var(--hairline)] bg-ink px-2 text-sm text-text"
                  >
                    <option value="EUR">EUR</option>
                    <option value="INR">INR</option>
                  </select>
                  <button
                    type="button"
                    onClick={handleAddProject}
                    className="min-h-[44px] border border-[var(--hairline)] bg-raised px-3.5 text-sm text-text hover:border-ember"
                  >
                    Add project
                  </button>
                </div>
              </div>

              {/* Case study connection when won */}
              {!isNew && (draft.stage === 'active' || draft.stage === 'done') && (
                <div className="flex items-center justify-between gap-3 pt-4 hairline-t">
                  <div>
                    <p className="text-sm font-medium text-text">Turn this win into content</p>
                    <p className="text-xs text-muted">Adds a linked case study idea to Content Studio.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCreateCaseStudy(draft)}
                    className="inline-flex min-h-[44px] items-center gap-2 border border-ember px-3.5 text-sm text-ember hover:bg-ember hover:text-ink transition-colors"
                  >
                    <FileText className="h-4 w-4" aria-hidden="true" />
                    Create case study idea
                  </button>
                </div>
              )}

              {/* Footer */}
              <div className="mt-auto flex items-center justify-between gap-3 pt-6 hairline-t">
                {!isNew ? (
                  <button
                    type="button"
                    onClick={() => {
                      actions.deleteClient(draft.id);
                      setDrawerOpen(false);
                    }}
                    className="inline-flex min-h-[44px] items-center gap-1.5 px-3 text-sm text-muted hover:text-ember"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    Delete
                  </button>
                ) : (
                  <span />
                )}
                <div className="flex items-center gap-2">
                  <Dialog.Close asChild>
                    <button
                      type="button"
                      className="min-h-[44px] border border-[var(--hairline)] px-4 text-sm text-muted hover:text-text"
                    >
                      Cancel
                    </button>
                  </Dialog.Close>
                  <button
                    type="submit"
                    className="min-h-[44px] bg-ember px-5 text-sm font-medium text-ink hover:opacity-90"
                  >
                    Save lead
                  </button>
                </div>
              </div>
            </form>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
