'use client';

import React, { useMemo, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import {
  AlertCircle,
  Briefcase,
  Check,
  ExternalLink,
  Plus,
  ShieldCheck,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { useSecondBrain, makeId } from '@/lib/store/useSecondBrain';
import type {
  CareerApplication,
  CareerContact,
  CareerStage,
  ProofMapItem,
} from '@/lib/schemas';
import { getDublinParts } from '@/lib/domain/time';

const CAREER_STAGES: { key: CareerStage; label: string }[] = [
  { key: 'target', label: 'Target' },
  { key: 'applied', label: 'Applied' },
  { key: 'screen', label: 'Screen' },
  { key: 'interview', label: 'Interview' },
  { key: 'offer', label: 'Offer' },
  { key: 'rejected', label: 'Rejected' },
  { key: 'withdrawn', label: 'Withdrawn' },
];

const EVIDENCE_TYPES: { value: ProofMapItem['evidenceType']; label: string }[] = [
  { value: 'none', label: 'No evidence yet' },
  { value: 'project', label: 'Project' },
  { value: 'certificate', label: 'Certificate' },
  { value: 'post', label: 'Post / Article' },
  { value: 'paper', label: 'Research paper' },
  { value: 'client', label: 'Client work' },
];

function createDraftApp(stage: CareerStage = 'target'): CareerApplication {
  const now = new Date().toISOString();
  return {
    id: makeId('career'),
    company: '',
    role: '',
    location: 'Dublin / Cork, Ireland',
    compensationRange: 'EUR 100k+',
    stage,
    url: '',
    notes: '',
    interviewNotes: '',
    appliedDateKey: stage === 'applied' ? getDublinParts().dateKey : null,
    nextFollowUpDateKey: null,
    contacts: [],
    createdAt: now,
    updatedAt: now,
  };
}

function createDraftProof(): ProofMapItem {
  return {
    id: makeId('proof'),
    skill: '',
    category: 'AI / ML',
    evidenceTitle: '',
    evidenceType: 'none',
    evidenceUrl: '',
    status: 'gap',
    notes: '',
  };
}

export function CareerWorkspace() {
  const { state, actions } = useSecondBrain();
  const dublinToday = useMemo(() => getDublinParts().dateKey, []);

  const [tab, setTab] = useState<'applications' | 'proof'>('applications');
  const [stageFilter, setStageFilter] = useState<'all' | CareerStage>('all');
  const [proofFilter, setProofFilter] = useState<'all' | 'gap' | 'in_progress' | 'proven'>('all');

  // Application drawer
  const [appDrawerOpen, setAppDrawerOpen] = useState(false);
  const [appDraft, setAppDraft] = useState<CareerApplication>(() => createDraftApp());
  const [isNewApp, setIsNewApp] = useState(true);
  const [appError, setAppError] = useState<string | null>(null);

  // Inline new contact inside app drawer
  const [contactName, setContactName] = useState('');
  const [contactRole, setContactRole] = useState('');
  const [contactLastDate, setContactLastDate] = useState(dublinToday);
  const [contactFollowUp, setContactFollowUp] = useState('');

  // Proof map dialog
  const [proofDialogOpen, setProofDialogOpen] = useState(false);
  const [proofDraft, setProofDraft] = useState<ProofMapItem>(() => createDraftProof());
  const [isNewProof, setIsNewProof] = useState(true);
  const [proofError, setProofError] = useState<string | null>(null);

  const dueFollowUps = useMemo(() => {
    const items: Array<{ appId: string; company: string; label: string; dateKey: string }> = [];
    for (const app of state.careerApplications) {
      if (app.stage === 'rejected' || app.stage === 'withdrawn') continue;
      if (app.nextFollowUpDateKey && app.nextFollowUpDateKey <= dublinToday) {
        items.push({
          appId: app.id,
          company: app.company,
          label: `Follow up on ${app.role}`,
          dateKey: app.nextFollowUpDateKey,
        });
      }
      for (const c of app.contacts) {
        if (c.followUpDateKey && c.followUpDateKey <= dublinToday) {
          items.push({
            appId: app.id,
            company: app.company,
            label: `Ping ${c.name}${c.role ? ` (${c.role})` : ''}`,
            dateKey: c.followUpDateKey,
          });
        }
      }
    }
    return items.sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  }, [state.careerApplications, dublinToday]);

  const filteredApps = useMemo(() => {
    return state.careerApplications.filter((a) =>
      stageFilter === 'all' ? true : a.stage === stageFilter
    );
  }, [state.careerApplications, stageFilter]);

  const filteredProof = useMemo(() => {
    return state.proofMap.filter((p) => (proofFilter === 'all' ? true : p.status === proofFilter));
  }, [state.proofMap, proofFilter]);

  const gapCount = useMemo(
    () => state.proofMap.filter((p) => p.status === 'gap').length,
    [state.proofMap]
  );

  function openNewApp(stage: CareerStage = 'target') {
    setAppDraft(createDraftApp(stage));
    setIsNewApp(true);
    setAppError(null);
    setContactName('');
    setContactRole('');
    setContactLastDate(dublinToday);
    setContactFollowUp('');
    setAppDrawerOpen(true);
  }

  function openExistingApp(app: CareerApplication) {
    setAppDraft({ ...app, contacts: app.contacts.map((c) => ({ ...c })) });
    setIsNewApp(false);
    setAppError(null);
    setContactName('');
    setContactRole('');
    setContactLastDate(dublinToday);
    setContactFollowUp('');
    setAppDrawerOpen(true);
  }

  function handleSaveApp(e: React.FormEvent) {
    e.preventDefault();
    if (!appDraft.company.trim() || !appDraft.role.trim()) {
      setAppError('Enter both company and role.');
      return;
    }
    actions.upsertCareerApplication({
      ...appDraft,
      company: appDraft.company.trim(),
      role: appDraft.role.trim(),
      appliedDateKey: appDraft.appliedDateKey || null,
      nextFollowUpDateKey: appDraft.nextFollowUpDateKey || null,
      updatedAt: new Date().toISOString(),
    });
    setAppDrawerOpen(false);
  }

  function handleAddContact() {
    if (!contactName.trim()) return;
    const contact: CareerContact = {
      id: makeId('ccontact'),
      name: contactName.trim(),
      role: contactRole.trim(),
      lastContactDateKey: contactLastDate || null,
      followUpDateKey: contactFollowUp || null,
      notes: '',
    };
    setAppDraft((prev) => ({ ...prev, contacts: [...prev.contacts, contact] }));
    setContactName('');
    setContactRole('');
    setContactFollowUp('');
  }

  function openNewProof() {
    setProofDraft(createDraftProof());
    setIsNewProof(true);
    setProofError(null);
    setProofDialogOpen(true);
  }

  function openExistingProof(item: ProofMapItem) {
    setProofDraft({ ...item });
    setIsNewProof(false);
    setProofError(null);
    setProofDialogOpen(true);
  }

  function handleSaveProof(e: React.FormEvent) {
    e.preventDefault();
    if (!proofDraft.skill.trim()) {
      setProofError('Enter the skill roles ask for.');
      return;
    }
    const inferredStatus: ProofMapItem['status'] =
      proofDraft.status === 'gap' && proofDraft.evidenceTitle.trim()
        ? 'proven'
        : proofDraft.status;
    actions.upsertProofMapItem({
      ...proofDraft,
      skill: proofDraft.skill.trim(),
      category: proofDraft.category.trim() || 'AI / ML',
      evidenceTitle: proofDraft.evidenceTitle.trim(),
      evidenceUrl: proofDraft.evidenceUrl.trim(),
      status: inferredStatus,
    });
    setProofDialogOpen(false);
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-8 sm:py-12">
      {/* Header */}
      <header className="flex flex-col gap-6 pb-8 hairline-b sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-title-wide text-3xl sm:text-4xl text-text">Career & proof map</h1>
          <p className="mt-2 max-w-xl text-sm text-muted">
            EUR 100k+ AI roles in Ireland. Track target companies, warm contacts, interview notes, and the evidence behind every required skill.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex border border-[var(--hairline)] bg-surface" role="tablist" aria-label="Career sections">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'applications'}
              onClick={() => setTab('applications')}
              className={`inline-flex min-h-[44px] items-center gap-2 px-4 text-sm transition-colors ${
                tab === 'applications' ? 'bg-raised text-text' : 'text-muted hover:text-text'
              }`}
            >
              <Briefcase className="h-4 w-4" aria-hidden="true" />
              Applications
              <span className="font-num text-xs text-muted">{state.careerApplications.length}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'proof'}
              onClick={() => setTab('proof')}
              className={`inline-flex min-h-[44px] items-center gap-2 px-4 text-sm transition-colors ${
                tab === 'proof' ? 'bg-raised text-text' : 'text-muted hover:text-text'
              }`}
            >
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              Proof map
              {gapCount > 0 && <span className="font-num text-xs text-ember">{gapCount} gaps</span>}
            </button>
          </div>

          {tab === 'applications' ? (
            <button
              type="button"
              onClick={() => openNewApp('target')}
              className="inline-flex min-h-[44px] items-center gap-2 bg-ember px-4 text-sm font-medium text-ink hover:opacity-90"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add role
            </button>
          ) : (
            <button
              type="button"
              onClick={openNewProof}
              className="inline-flex min-h-[44px] items-center gap-2 bg-ember px-4 text-sm font-medium text-ink hover:opacity-90"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add skill
            </button>
          )}
        </div>
      </header>

      {/* Follow-up radar */}
      {tab === 'applications' && dueFollowUps.length > 0 && (
        <section className="mt-6 border-l-2 border-ember bg-surface px-4 py-3.5" aria-label="Due follow-ups">
          <div className="flex items-center gap-2 text-sm font-medium text-ember">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            Follow-ups due now ({dueFollowUps.length})
          </div>
          <ul className="mt-2 divide-y divide-[var(--hairline)]">
            {dueFollowUps.map((f, i) => (
              <li key={`${f.appId}-${i}`} className="flex items-center justify-between gap-4 py-2 text-sm">
                <button
                  type="button"
                  onClick={() => {
                    const target = state.careerApplications.find((a) => a.id === f.appId);
                    if (target) openExistingApp(target);
                  }}
                  className="text-left text-text hover:text-ember"
                >
                  <span className="font-medium">{f.company}</span>
                  <span className="text-muted"> — {f.label}</span>
                </button>
                <span className="font-num text-xs text-ember">{f.dateKey}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {tab === 'applications' ? (
        /* Applications & Contacts Tab */
        <section className="mt-8">
          {state.careerApplications.length === 0 ? (
            <div className="py-12">
              <h2 className="font-title-display text-xl text-text">No target roles tracked yet</h2>
              <p className="mt-2 max-w-md text-sm text-muted">
                Add target Irish AI / ML engineering companies, log hiring manager contacts with follow-up dates, and keep interview notes in one quiet ledger.
              </p>
              <button
                type="button"
                onClick={() => openNewApp('target')}
                className="mt-6 inline-flex min-h-[44px] items-center gap-2 border border-ember px-4 text-sm text-ember hover:bg-ember hover:text-ink transition-colors"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add your first target company
              </button>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2 pb-6">
                <button
                  type="button"
                  onClick={() => setStageFilter('all')}
                  className={`min-h-[44px] border px-3.5 text-xs transition-colors ${
                    stageFilter === 'all'
                      ? 'border-ember bg-raised text-text'
                      : 'border-[var(--hairline)] bg-surface text-muted hover:text-text'
                  }`}
                >
                  All ({state.careerApplications.length})
                </button>
                {CAREER_STAGES.map((st) => {
                  const count = state.careerApplications.filter((a) => a.stage === st.key).length;
                  return (
                    <button
                      key={st.key}
                      type="button"
                      onClick={() => setStageFilter(st.key)}
                      className={`min-h-[44px] border px-3.5 text-xs transition-colors ${
                        stageFilter === st.key
                          ? 'border-ember bg-raised text-text'
                          : 'border-[var(--hairline)] bg-surface text-muted hover:text-text'
                      }`}
                    >
                      {st.label} <span className="font-num text-muted">({count})</span>
                    </button>
                  );
                })}
              </div>

              <div className="divide-y divide-[var(--hairline)] hairline-t">
                {filteredApps.map((app) => {
                  const isDue =
                    app.stage !== 'rejected' &&
                    app.stage !== 'withdrawn' &&
                    Boolean(app.nextFollowUpDateKey && app.nextFollowUpDateKey <= dublinToday);
                  return (
                    <article
                      key={app.id}
                      className="flex flex-col gap-3 py-5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <button
                        type="button"
                        onClick={() => openExistingApp(app)}
                        className="flex-1 text-left group"
                      >
                        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                          <h3 className="text-base font-medium text-text group-hover:text-ember transition-colors">
                            {app.company}
                          </h3>
                          <span className="text-sm text-muted">{app.role}</span>
                          <span className="font-num text-xs text-muted">{app.compensationRange}</span>
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
                          <span>{app.location}</span>
                          {app.appliedDateKey && (
                            <span className="font-num">Applied {app.appliedDateKey}</span>
                          )}
                          {app.contacts.length > 0 && (
                            <span>
                              {app.contacts.length}{' '}
                              {app.contacts.length === 1 ? 'contact' : 'contacts'}
                            </span>
                          )}
                          {app.nextFollowUpDateKey && (
                            <span className={`font-num ${isDue ? 'text-ember' : ''}`}>
                              Follow-up {app.nextFollowUpDateKey}
                            </span>
                          )}
                        </div>
                      </button>

                      <div className="flex items-center gap-2">
                        <select
                          aria-label={`Stage for ${app.company}`}
                          value={app.stage}
                          onChange={(e) =>
                            actions.upsertCareerApplication({
                              ...app,
                              stage: e.target.value as CareerStage,
                              updatedAt: new Date().toISOString(),
                            })
                          }
                          className="min-h-[44px] border border-[var(--hairline)] bg-surface px-3 text-xs text-text"
                        >
                          {CAREER_STAGES.map((s) => (
                            <option key={s.key} value={s.key}>
                              {s.label}
                            </option>
                          ))}
                        </select>
                        {app.url && (
                          <a
                            href={app.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Open job posting for ${app.company}`}
                            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center border border-[var(--hairline)] text-muted hover:text-text"
                          >
                            <ExternalLink className="h-4 w-4" />
                          </a>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </>
          )}
        </section>
      ) : (
        /* Proof Map Tab — Crisp 2-Column Layout */
        <section className="mt-8" aria-label="Proof Map">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-6">
            <p className="text-sm text-muted">
              Left: what EUR 100k+ AI roles ask for. Right: your public proof. Gaps stay lit in ember until backed by evidence.
            </p>
            <div className="inline-flex border border-[var(--hairline)] bg-surface">
              {(
                [
                  ['all', 'All'],
                  ['gap', 'Gaps'],
                  ['in_progress', 'In progress'],
                  ['proven', 'Proven'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setProofFilter(key)}
                  className={`min-h-[44px] px-3.5 text-xs transition-colors ${
                    proofFilter === key ? 'bg-raised text-ember' : 'text-muted hover:text-text'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {state.proofMap.length === 0 ? (
            <div className="py-12">
              <h2 className="font-title-display text-xl text-text">Your proof map is empty</h2>
              <p className="mt-2 max-w-md text-sm text-muted">
                List the skills hiring managers look for (RAG evaluation, PyTorch fine-tuning, distributed inference, MLOps) and pair each with a shipped project, paper, certificate, or post.
              </p>
              <button
                type="button"
                onClick={openNewProof}
                className="mt-6 inline-flex min-h-[44px] items-center gap-2 border border-ember px-4 text-sm text-ember hover:bg-ember hover:text-ink transition-colors"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add your first skill
              </button>
            </div>
          ) : (
            <div className="hairline-t">
              {/* Column headers */}
              <div className="hidden grid-cols-12 gap-6 py-3 text-xs text-muted hairline-b sm:grid">
                <div className="col-span-5">Skill roles ask for</div>
                <div className="col-span-7">Vishwa&apos;s evidence</div>
              </div>

              <div className="divide-y divide-[var(--hairline)]">
                {filteredProof.map((item) => {
                  const isGap = item.status === 'gap';
                  return (
                    <div
                      key={item.id}
                      className={`grid grid-cols-1 gap-4 py-5 sm:grid-cols-12 sm:gap-6 ${
                        isGap ? 'border-l-2 border-ember pl-4' : 'pl-0'
                      }`}
                    >
                      {/* Left column: Required skill */}
                      <div className="sm:col-span-5">
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-muted">{item.category}</span>
                          <span className="text-xs text-muted">·</span>
                          <span
                            className={`text-xs ${
                              isGap
                                ? 'font-medium text-ember'
                                : item.status === 'proven'
                                  ? 'text-text'
                                  : 'text-muted'
                            }`}
                          >
                            {isGap ? 'Gap — needs proof' : item.status === 'proven' ? 'Proven' : 'In progress'}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => openExistingProof(item)}
                          className="mt-1 text-left text-base font-medium text-text hover:text-ember transition-colors"
                        >
                          {item.skill}
                        </button>
                      </div>

                      {/* Right column: Evidence */}
                      <div className="flex items-start justify-between gap-4 sm:col-span-7">
                        <div className="flex-1">
                          {item.evidenceTitle ? (
                            <>
                              <div className="flex items-center gap-2">
                                <span className="text-xs text-muted">
                                  {EVIDENCE_TYPES.find((t) => t.value === item.evidenceType)?.label ??
                                    item.evidenceType}
                                </span>
                                {item.status === 'proven' && (
                                  <Check className="h-3.5 w-3.5 text-text" aria-hidden="true" />
                                )}
                              </div>
                              <p className="mt-1 text-sm text-text">{item.evidenceTitle}</p>
                              {item.notes && <p className="mt-1 text-xs text-muted">{item.notes}</p>}
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => openExistingProof(item)}
                              className="min-h-[44px] text-left text-sm text-ember hover:underline"
                            >
                              No evidence attached yet — add a project, certificate, or post
                            </button>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          {item.evidenceUrl && (
                            <a
                              href={item.evidenceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={`Open evidence for ${item.skill}`}
                              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center border border-[var(--hairline)] text-muted hover:text-text"
                            >
                              <ExternalLink className="h-4 w-4" />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => openExistingProof(item)}
                            className="min-h-[44px] border border-[var(--hairline)] px-3 text-xs text-muted hover:text-text"
                          >
                            Edit
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Application Detail Drawer */}
      <Dialog.Root open={appDrawerOpen} onOpenChange={setAppDrawerOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-black/70" />
          <Dialog.Content className="fixed inset-y-0 right-0 z-50 flex w-full max-w-xl flex-col bg-surface hairline-l focus:outline-none">
            <div className="flex items-center justify-between px-6 py-4 hairline-b">
              <Dialog.Title className="font-title-display text-lg text-text">
                {isNewApp ? 'New target role' : `${appDraft.company} — ${appDraft.role}`}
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

            <form onSubmit={handleSaveApp} className="flex flex-1 flex-col gap-5 overflow-y-auto px-6 py-6">
              {appError && (
                <p className="border border-ember px-3 py-2 text-sm text-ember" role="alert">
                  {appError}
                </p>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="career-company" className="block text-xs text-muted">
                    Company
                  </label>
                  <input
                    id="career-company"
                    type="text"
                    value={appDraft.company}
                    onChange={(e) => setAppDraft({ ...appDraft, company: e.target.value })}
                    placeholder="Stripe Dublin"
                    className="mt-1.5 min-h-[44px] w-full border border-[var(--hairline)] bg-ink px-3 text-sm text-text"
                  />
                </div>
                <div>
                  <label htmlFor="career-role" className="block text-xs text-muted">
                    Role
                  </label>
                  <input
                    id="career-role"
                    type="text"
                    value={appDraft.role}
                    onChange={(e) => setAppDraft({ ...appDraft, role: e.target.value })}
                    placeholder="Senior Applied AI Engineer"
                    className="mt-1.5 min-h-[44px] w-full border border-[var(--hairline)] bg-ink px-3 text-sm text-text"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="career-stage" className="block text-xs text-muted">
                    Stage
                  </label>
                  <select
                    id="career-stage"
                    value={appDraft.stage}
                    onChange={(e) => setAppDraft({ ...appDraft, stage: e.target.value as CareerStage })}
                    className="mt-1.5 min-h-[44px] w-full border border-[var(--hairline)] bg-ink px-3 text-sm text-text"
                  >
                    {CAREER_STAGES.map((s) => (
                      <option key={s.key} value={s.key}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="career-location" className="block text-xs text-muted">
                    Location
                  </label>
                  <input
                    id="career-location"
                    type="text"
                    value={appDraft.location}
                    onChange={(e) => setAppDraft({ ...appDraft, location: e.target.value })}
                    className="mt-1.5 min-h-[44px] w-full border border-[var(--hairline)] bg-ink px-3 text-sm text-text"
                  />
                </div>
                <div>
                  <label htmlFor="career-comp" className="block text-xs text-muted">
                    Comp range
                  </label>
                  <input
                    id="career-comp"
                    type="text"
                    value={appDraft.compensationRange}
                    onChange={(e) => setAppDraft({ ...appDraft, compensationRange: e.target.value })}
                    className="mt-1.5 min-h-[44px] w-full border border-[var(--hairline)] bg-ink px-3 font-num text-sm text-text"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="career-applied" className="block text-xs text-muted">
                    Applied date
                  </label>
                  <input
                    id="career-applied"
                    type="date"
                    value={appDraft.appliedDateKey ?? ''}
                    onChange={(e) => setAppDraft({ ...appDraft, appliedDateKey: e.target.value || null })}
                    className="mt-1.5 min-h-[44px] w-full border border-[var(--hairline)] bg-ink px-3 font-num text-sm text-text"
                  />
                </div>
                <div>
                  <label htmlFor="career-followup" className="block text-xs text-muted">
                    Next follow-up date
                  </label>
                  <input
                    id="career-followup"
                    type="date"
                    value={appDraft.nextFollowUpDateKey ?? ''}
                    onChange={(e) =>
                      setAppDraft({ ...appDraft, nextFollowUpDateKey: e.target.value || null })
                    }
                    className="mt-1.5 min-h-[44px] w-full border border-[var(--hairline)] bg-ink px-3 font-num text-sm text-text"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="career-url" className="block text-xs text-muted">
                  Job posting / company URL
                </label>
                <input
                  id="career-url"
                  type="url"
                  value={appDraft.url}
                  onChange={(e) => setAppDraft({ ...appDraft, url: e.target.value })}
                  placeholder="https://..."
                  className="mt-1.5 min-h-[44px] w-full border border-[var(--hairline)] bg-ink px-3 text-sm text-text"
                />
              </div>

              <div>
                <label htmlFor="career-interview-notes" className="block text-xs text-muted">
                  Interview notes & prep
                </label>
                <textarea
                  id="career-interview-notes"
                  rows={4}
                  value={appDraft.interviewNotes}
                  onChange={(e) => setAppDraft({ ...appDraft, interviewNotes: e.target.value })}
                  placeholder="System design topics, hiring manager questions, feedback..."
                  className="mt-1.5 w-full border border-[var(--hairline)] bg-ink p-3 text-sm text-text placeholder:text-muted/50"
                />
              </div>

              {/* Contacts & follow-up reminders */}
              <div className="pt-4 hairline-t">
                <h3 className="text-sm font-medium text-text">Contacts & follow-ups</h3>
                {appDraft.contacts.length > 0 && (
                  <ul className="mt-3 divide-y divide-[var(--hairline)]">
                    {appDraft.contacts.map((c) => (
                      <li key={c.id} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                        <div>
                          <p className="text-sm text-text">
                            {c.name} {c.role && <span className="text-muted">· {c.role}</span>}
                          </p>
                          <p className="mt-0.5 font-num text-muted">
                            Last contact: {c.lastContactDateKey ?? '—'}
                            {c.followUpDateKey ? ` · Follow up: ${c.followUpDateKey}` : ''}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setAppDraft((prev) => ({
                              ...prev,
                              contacts: prev.contacts.filter((x) => x.id !== c.id),
                            }))
                          }
                          aria-label={`Remove contact ${c.name}`}
                          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-muted hover:text-ember"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}

                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input
                    type="text"
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    placeholder="Contact name"
                    className="min-h-[44px] border border-[var(--hairline)] bg-ink px-3 text-xs text-text placeholder:text-muted/50"
                  />
                  <input
                    type="text"
                    value={contactRole}
                    onChange={(e) => setContactRole(e.target.value)}
                    placeholder="Role (e.g. Staff ML Eng)"
                    className="min-h-[44px] border border-[var(--hairline)] bg-ink px-3 text-xs text-text placeholder:text-muted/50"
                  />
                  <div>
                    <label className="block text-[11px] text-muted">Last contacted</label>
                    <input
                      type="date"
                      value={contactLastDate}
                      onChange={(e) => setContactLastDate(e.target.value)}
                      className="mt-1 min-h-[44px] w-full border border-[var(--hairline)] bg-ink px-2 font-num text-xs text-text"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-muted">Follow-up reminder</label>
                    <input
                      type="date"
                      value={contactFollowUp}
                      onChange={(e) => setContactFollowUp(e.target.value)}
                      className="mt-1 min-h-[44px] w-full border border-[var(--hairline)] bg-ink px-2 font-num text-xs text-text"
                    />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleAddContact}
                  className="mt-2 inline-flex min-h-[44px] items-center gap-1.5 border border-[var(--hairline)] bg-raised px-3.5 text-xs text-text hover:border-ember"
                >
                  <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  Add contact
                </button>
              </div>

              <div className="mt-auto flex items-center justify-between gap-3 pt-6 hairline-t">
                {!isNewApp ? (
                  <button
                    type="button"
                    onClick={() => {
                      actions.deleteCareerApplication(appDraft.id);
                      setAppDrawerOpen(false);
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
                    Save role
                  </button>
                </div>
              </div>
            </form>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* Proof Map Dialog */}
      <Dialog.Root open={proofDialogOpen} onOpenChange={setProofDialogOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-black/70" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 bg-raised p-6 border border-[var(--hairline-strong)] focus:outline-none">
            <div className="flex items-center justify-between pb-4 hairline-b">
              <Dialog.Title className="font-title-display text-lg text-text">
                {isNewProof ? 'Add skill to Proof Map' : 'Edit Proof Map entry'}
              </Dialog.Title>
              <Dialog.Close asChild>
                <button
                  type="button"
                  aria-label="Close dialog"
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-muted hover:text-text"
                >
                  <X className="h-5 w-5" />
                </button>
              </Dialog.Close>
            </div>

            <form onSubmit={handleSaveProof} className="mt-5 flex flex-col gap-4">
              {proofError && (
                <p className="border border-ember px-3 py-2 text-sm text-ember" role="alert">
                  {proofError}
                </p>
              )}

              <div>
                <label htmlFor="proof-skill" className="block text-xs text-muted">
                  Skill roles ask for
                </label>
                <input
                  id="proof-skill"
                  type="text"
                  value={proofDraft.skill}
                  onChange={(e) => setProofDraft({ ...proofDraft, skill: e.target.value })}
                  placeholder="Production RAG evaluation & latency optimization"
                  className="mt-1.5 min-h-[44px] w-full border border-[var(--hairline)] bg-ink px-3 text-sm text-text"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="proof-category" className="block text-xs text-muted">
                    Category
                  </label>
                  <input
                    id="proof-category"
                    type="text"
                    value={proofDraft.category}
                    onChange={(e) => setProofDraft({ ...proofDraft, category: e.target.value })}
                    placeholder="AI / ML, Backend, MLOps"
                    className="mt-1.5 min-h-[44px] w-full border border-[var(--hairline)] bg-ink px-3 text-sm text-text"
                  />
                </div>
                <div>
                  <label htmlFor="proof-status" className="block text-xs text-muted">
                    Status
                  </label>
                  <select
                    id="proof-status"
                    value={proofDraft.status}
                    onChange={(e) =>
                      setProofDraft({ ...proofDraft, status: e.target.value as ProofMapItem['status'] })
                    }
                    className="mt-1.5 min-h-[44px] w-full border border-[var(--hairline)] bg-ink px-3 text-sm text-text"
                  >
                    <option value="gap">Gap</option>
                    <option value="in_progress">In progress</option>
                    <option value="proven">Proven</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="proof-type" className="block text-xs text-muted">
                    Evidence type
                  </label>
                  <select
                    id="proof-type"
                    value={proofDraft.evidenceType}
                    onChange={(e) =>
                      setProofDraft({
                        ...proofDraft,
                        evidenceType: e.target.value as ProofMapItem['evidenceType'],
                      })
                    }
                    className="mt-1.5 min-h-[44px] w-full border border-[var(--hairline)] bg-ink px-3 text-sm text-text"
                  >
                    {EVIDENCE_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="proof-evidence" className="block text-xs text-muted">
                    Evidence title
                  </label>
                  <input
                    id="proof-evidence"
                    type="text"
                    value={proofDraft.evidenceTitle}
                    onChange={(e) => setProofDraft({ ...proofDraft, evidenceTitle: e.target.value })}
                    placeholder="UCC MSc thesis repo / blog post"
                    className="mt-1.5 min-h-[44px] w-full border border-[var(--hairline)] bg-ink px-3 text-sm text-text"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="proof-url" className="block text-xs text-muted">
                  Evidence URL (GitHub, post, certificate)
                </label>
                <input
                  id="proof-url"
                  type="url"
                  value={proofDraft.evidenceUrl}
                  onChange={(e) => setProofDraft({ ...proofDraft, evidenceUrl: e.target.value })}
                  placeholder="https://github.com/..."
                  className="mt-1.5 min-h-[44px] w-full border border-[var(--hairline)] bg-ink px-3 text-sm text-text"
                />
              </div>

              <div>
                <label htmlFor="proof-notes" className="block text-xs text-muted">
                  Notes
                </label>
                <textarea
                  id="proof-notes"
                  rows={2}
                  value={proofDraft.notes}
                  onChange={(e) => setProofDraft({ ...proofDraft, notes: e.target.value })}
                  className="mt-1.5 w-full border border-[var(--hairline)] bg-ink p-3 text-sm text-text"
                />
              </div>

              <div className="mt-2 flex items-center justify-between pt-4 hairline-t">
                {!isNewProof ? (
                  <button
                    type="button"
                    onClick={() => {
                      actions.deleteProofMapItem(proofDraft.id);
                      setProofDialogOpen(false);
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
                    Save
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
