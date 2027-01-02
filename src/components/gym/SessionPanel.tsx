'use client';

import { Check, ChevronDown } from 'lucide-react';
import { useState } from 'react';
import { shortDay } from '@/lib/domain/dayPlan';
import { buildSessionLog, dateOf, getSchedule, getSession, sessionLogKey, type SessionMove } from '@/lib/domain/trainingPlan';
import type { TrainingPlan } from '@/lib/schemas';
import { useSecondBrain } from '@/lib/store/useSecondBrain';

interface Props {
  plan: TrainingPlan;
  calendarWeek: number;
  weekday: number;
  todayKey: string;
  /** Shows how to do each move straight away, instead of after a tap. */
  open?: boolean;
}

/** One day's session: what to do, the weight you used, and Mark done. */
export function SessionPanel({ plan, calendarWeek, weekday, todayKey, open = false }: Props) {
  const { state, actions } = useSecondBrain();
  const { day, note, moves } = getSession(plan.programme, getSchedule(plan)[calendarWeek - 1] ?? 1, weekday);
  const log = state.fitnessLogs.find((l) => l.templateId === sessionLogKey(plan, calendarWeek, weekday));
  const mayFinish = dateOf(plan, calendarWeek, 0) <= todayKey;
  const urgent = plan.programme.guide.flatMap((s) => s.groups).find((g) => g.urgent);

  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h3 className="text-base text-text">{day.name}</h3>
        <p className="text-[13px] text-muted">{[day.place, day.time].filter(Boolean).join(', ')}</p>
      </div>
      {note && <p className="mt-1 text-[13px] leading-relaxed text-muted">{note}</p>}
      <ul className="mt-2 divide-y divide-[rgba(243,236,228,0.08)]">
        {moves.map((m) => (
          <Move key={m.move.key} item={m} plan={plan} locked={log !== undefined} startOpen={open} />
        ))}
      </ul>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        {log ? (
          <>
            <p role="status" className="flex items-center gap-2 text-sm text-text">
              <Check className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              Done {log.dateKey === todayKey ? 'today' : shortDay(log.dateKey)}
            </p>
            <button type="button" onClick={() => actions.deleteFitnessLog(log.id)} className="dash-secondary">
              Undo
            </button>
          </>
        ) : mayFinish ? (
          <button
            type="button"
            onClick={() => actions.addFitnessLog(buildSessionLog(plan, calendarWeek, weekday, todayKey))}
            className="dash-primary"
          >
            Mark done
          </button>
        ) : (
          <p className="text-[13px] text-muted">Planned for {shortDay(dateOf(plan, calendarWeek, weekday))}.</p>
        )}
        {urgent && (
          <a href="/workouts#guide" className="dash-inline-link inline-flex min-h-[44px] items-center text-[13px]">
            When to stop
          </a>
        )}
      </div>
    </div>
  );
}

function Move({ item: { move, sets, cue }, plan, locked, startOpen }: { item: SessionMove; plan: TrainingPlan; locked: boolean; startOpen: boolean }) {
  const { actions } = useSecondBrain();
  const [open, setOpen] = useState(startOpen);
  const [draft, setDraft] = useState<string | null>(null);

  const saveLoad = (raw: string) => {
    setDraft(raw);
    const text = raw.trim().replace(',', '.');
    const kg = Number(text);
    if (text !== '' && (!Number.isFinite(kg) || kg < 0)) return;
    actions.changeTrainingPlan((p) => {
      const loads = { ...p.loads };
      if (text === '') delete loads[move.key];
      else loads[move.key] = kg;
      return { ...p, loads };
    });
  };

  return (
    <li className="py-0.5">
      <div className="flex items-center gap-3">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="flex min-h-[44px] min-w-0 flex-1 items-center gap-2 py-1.5 text-left"
        >
          <ChevronDown
            className={`h-3.5 w-3.5 shrink-0 text-muted transition-transform duration-150 ${open ? '' : '-rotate-90'}`}
            strokeWidth={1.6}
            aria-hidden="true"
          />
          <span className="flex min-w-0 flex-1 flex-col sm:flex-row sm:items-baseline sm:justify-between sm:gap-3">
            <span className="text-sm leading-snug text-text">{move.name}</span>
            <span className="shrink-0 font-num text-sm text-text">{sets}</span>
          </span>
        </button>
        {move.weighed && (
          <label className="flex shrink-0 items-center gap-1.5 text-[13px] text-muted">
            <input
              value={draft ?? plan.loads[move.key] ?? ''}
              onChange={(e) => saveLoad(e.target.value)}
              onBlur={() => setDraft(null)}
              readOnly={locked}
              inputMode="decimal"
              maxLength={6}
              aria-label={`${move.name}, kg`}
              className="dash-input !w-16 text-center font-num read-only:opacity-70"
            />
            kg
          </label>
        )}
      </div>
      {open && (
        <p className="pb-2 pl-[22px] text-[13px] leading-relaxed text-muted">
          {cue}
          {move.swap && (
            <>
              {' '}
              <span className="text-text">Swap:</span> {move.swap}.
            </>
          )}
        </p>
      )}
    </li>
  );
}
