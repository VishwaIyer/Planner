'use client';

import React, { useMemo, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Upload, X } from 'lucide-react';
import type { BudgetCategory, BudgetEntry } from '@/lib/schemas';
import {
  BANK_PRESETS,
  type BankPresetId,
  type CsvColumnMapping,
  convertToEurMinor,
  detectMappingForPreset,
  formatMinorCurrency,
  guessCategoryFromHistory,
  makeBudgetDedupeHash,
  normalizeCsvDateToKey,
  parseCsvRows,
  parseMajorToMinor,
} from './budgetUtils';

interface CsvImportModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  existingEntries: BudgetEntry[];
  categories: BudgetCategory[];
  defaultEurInrRate: number;
  todayDateKey: string;
  hideAmounts: boolean;
  onImport: (entries: Array<Omit<BudgetEntry, 'id' | 'createdAt'>>) => { added: number; skipped: number };
}

export function CsvImportModal({
  open,
  onOpenChange,
  existingEntries,
  categories,
  defaultEurInrRate,
  todayDateKey,
  hideAmounts,
  onImport,
}: CsvImportModalProps) {
  const [rawCsv, setRawCsv] = useState('');
  const [preset, setPreset] = useState<BankPresetId>('revolut');
  const [mapping, setMapping] = useState<CsvColumnMapping>({
    dateCol: 0,
    descCol: 1,
    amountCol: 2,
    currencyCol: -1,
    defaultCurrency: 'EUR',
  });
  const [resultMsg, setResultMsg] = useState<string | null>(null);

  const rows = useMemo(() => parseCsvRows(rawCsv), [rawCsv]);
  const headers = useMemo(() => rows[0] ?? [], [rows]);
  const dataRows = useMemo(() => rows.slice(1), [rows]);

  const existingHashes = useMemo(
    () => new Set(existingEntries.map((e) => e.dedupeHash).filter((h): h is string => Boolean(h))),
    [existingEntries]
  );

  function applyCsvAndPreset(nextCsv: string, nextPreset: BankPresetId) {
    setRawCsv(nextCsv);
    setPreset(nextPreset);
    setResultMsg(null);
    const parsed = parseCsvRows(nextCsv);
    if (parsed[0] && parsed[0].length > 0) {
      setMapping(detectMappingForPreset(parsed[0], nextPreset));
    }
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      applyCsvAndPreset(text, preset);
    };
    reader.readAsText(file);
  }

  const previewRows = useMemo(() => {
    const seenInBatch = new Set<string>();
    return dataRows.map((row, idx) => {
      const dateRaw = row[mapping.dateCol] ?? '';
      const descRaw = row[mapping.descCol] ?? '';
      const amountRaw = row[mapping.amountCol] ?? '';
      const curRaw = mapping.currencyCol >= 0 ? (row[mapping.currencyCol] ?? '').toUpperCase() : '';

      const signedMinor = parseMajorToMinor(amountRaw);
      const currency: 'EUR' | 'INR' =
        curRaw === 'INR' ? 'INR' : curRaw === 'EUR' ? 'EUR' : mapping.defaultCurrency;
      const absMinor = Math.abs(signedMinor);
      const kind: 'income' | 'expense' =
        preset === 'revolut' ? (signedMinor >= 0 ? 'income' : 'expense') : signedMinor < 0 ? 'expense' : 'expense';
      const dateKey = normalizeCsvDateToKey(dateRaw, todayDateKey);
      const monthKey = dateKey.slice(0, 7);
      const description = descRaw || 'Bank transaction';
      const category = guessCategoryFromHistory(description, existingEntries, categories);
      const fxRateToEur = currency === 'EUR' ? 1 : defaultEurInrRate;
      const amountMinorEur = convertToEurMinor(absMinor, currency, fxRateToEur);
      const dedupeHash = makeBudgetDedupeHash(dateKey, description, absMinor, currency);

      const isDuplicate =
        absMinor === 0 || existingHashes.has(dedupeHash) || seenInBatch.has(dedupeHash);
      if (absMinor > 0) seenInBatch.add(dedupeHash);

      return {
        idx,
        isDuplicate,
        valid: absMinor > 0,
        entry: {
          monthKey,
          dateKey,
          kind,
          category,
          description,
          amountMinorEur,
          originalAmountMinor: absMinor,
          originalCurrency: currency,
          fxRateToEur,
          dedupeHash,
          sourceClientInvoiceId: null,
        } satisfies Omit<BudgetEntry, 'id' | 'createdAt'>,
      };
    });
  }, [dataRows, mapping, preset, todayDateKey, existingEntries, categories, defaultEurInrRate, existingHashes]);

  const toImport = useMemo(
    () => previewRows.filter((r) => r.valid && !r.isDuplicate).map((r) => r.entry),
    [previewRows]
  );
  const duplicateCount = useMemo(
    () => previewRows.filter((r) => r.valid && r.isDuplicate).length,
    [previewRows]
  );

  function handleConfirmImport() {
    if (toImport.length === 0) return;
    const res = onImport(toImport);
    setResultMsg(`Imported ${res.added} entries (${res.skipped} duplicates skipped).`);
    if (res.added > 0) {
      setRawCsv('');
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/70" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 flex max-h-[90vh] w-[calc(100%-2rem)] max-w-3xl -translate-x-1/2 -translate-y-1/2 flex-col border border-[var(--hairline-strong)] bg-surface focus:outline-none">
          <div className="flex items-center justify-between px-6 py-4 hairline-b">
            <div>
              <Dialog.Title className="font-title-display text-lg text-text">
                Import bank statement CSV
              </Dialog.Title>
              <p className="mt-0.5 text-xs text-muted">
                Processed locally in your browser. No bank login, no account or card numbers stored.
              </p>
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="Close CSV import"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-muted hover:text-text"
              >
                <X className="h-5 w-5" />
              </button>
            </Dialog.Close>
          </div>

          <div className="flex flex-1 flex-col gap-5 overflow-y-auto px-6 py-5">
            {resultMsg && (
              <p className="border border-ember-dim bg-ink px-3 py-2 text-sm text-text">{resultMsg}</p>
            )}

            {/* Preset + File upload */}
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <span className="block text-xs text-muted">Bank preset</span>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {BANK_PRESETS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => applyCsvAndPreset(rawCsv, p.id)}
                      className={`min-h-[44px] border px-3 text-xs transition-colors ${
                        preset === p.id
                          ? 'border-ember bg-raised text-ember'
                          : 'border-[var(--hairline)] bg-ink text-muted hover:text-text'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 border border-[var(--hairline)] bg-raised px-4 text-xs text-text hover:border-ember">
                <Upload className="h-4 w-4" aria-hidden="true" />
                Upload .csv
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleFileChange}
                  className="sr-only"
                />
              </label>
            </div>

            {/* Paste area */}
            <div>
              <label htmlFor="csv-paste" className="block text-xs text-muted">
                Or paste CSV rows (with header line)
              </label>
              <textarea
                id="csv-paste"
                rows={4}
                value={rawCsv}
                onChange={(e) => applyCsvAndPreset(e.target.value, preset)}
                placeholder={'Date,Description,Amount,Currency\n2027-01-12,Tesco Cork,-24.50,EUR'}
                className="mt-1.5 w-full border border-[var(--hairline)] bg-ink p-3 font-mono text-xs text-text placeholder:text-muted/90"
              />
            </div>

            {/* Column mapper */}
            {headers.length > 0 && (
              <div className="grid grid-cols-2 gap-3 pt-2 sm:grid-cols-5">
                <div>
                  <label htmlFor="map-date" className="block text-xs text-muted">
                    Date column
                  </label>
                  <select
                    id="map-date"
                    value={mapping.dateCol}
                    onChange={(e) => setMapping({ ...mapping, dateCol: Number(e.target.value) })}
                    className="mt-1 min-h-[44px] w-full border border-[var(--hairline)] bg-ink px-2 text-xs text-text"
                  >
                    {headers.map((h, i) => (
                      <option key={i} value={i}>
                        {h || `Col ${i + 1}`}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="map-desc" className="block text-xs text-muted">
                    Description
                  </label>
                  <select
                    id="map-desc"
                    value={mapping.descCol}
                    onChange={(e) => setMapping({ ...mapping, descCol: Number(e.target.value) })}
                    className="mt-1 min-h-[44px] w-full border border-[var(--hairline)] bg-ink px-2 text-xs text-text"
                  >
                    {headers.map((h, i) => (
                      <option key={i} value={i}>
                        {h || `Col ${i + 1}`}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="map-amount" className="block text-xs text-muted">
                    Amount
                  </label>
                  <select
                    id="map-amount"
                    value={mapping.amountCol}
                    onChange={(e) => setMapping({ ...mapping, amountCol: Number(e.target.value) })}
                    className="mt-1 min-h-[44px] w-full border border-[var(--hairline)] bg-ink px-2 text-xs text-text"
                  >
                    {headers.map((h, i) => (
                      <option key={i} value={i}>
                        {h || `Col ${i + 1}`}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="map-currency" className="block text-xs text-muted">
                    Currency col
                  </label>
                  <select
                    id="map-currency"
                    value={mapping.currencyCol}
                    onChange={(e) => setMapping({ ...mapping, currencyCol: Number(e.target.value) })}
                    className="mt-1 min-h-[44px] w-full border border-[var(--hairline)] bg-ink px-2 text-xs text-text"
                  >
                    <option value={-1}>Use default</option>
                    {headers.map((h, i) => (
                      <option key={i} value={i}>
                        {h || `Col ${i + 1}`}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="map-default-cur" className="block text-xs text-muted">
                    Default ccy
                  </label>
                  <select
                    id="map-default-cur"
                    value={mapping.defaultCurrency}
                    onChange={(e) =>
                      setMapping({ ...mapping, defaultCurrency: e.target.value as 'EUR' | 'INR' })
                    }
                    className="mt-1 min-h-[44px] w-full border border-[var(--hairline)] bg-ink px-2 text-xs text-text"
                  >
                    <option value="EUR">EUR</option>
                    <option value="INR">INR</option>
                  </select>
                </div>
              </div>
            )}

            {/* Preview table */}
            {previewRows.length > 0 && (
              <div className="pt-2">
                <div className="flex items-center justify-between pb-2 text-xs text-muted">
                  <span>
                    Ready to import: <strong className="font-num text-text">{toImport.length}</strong>
                  </span>
                  <span>
                    Duplicates skipped: <strong className="font-num text-text">{duplicateCount}</strong>
                  </span>
                </div>
                <div className="max-h-56 overflow-y-auto border border-[var(--hairline)] bg-ink">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-surface text-muted hairline-b">
                      <tr>
                        <th className="px-3 py-2 font-normal">Date</th>
                        <th className="px-3 py-2 font-normal">Description</th>
                        <th className="px-3 py-2 font-normal">Category</th>
                        <th className="px-3 py-2 text-right font-normal">Amount</th>
                        <th className="px-3 py-2 text-right font-normal">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--hairline)]">
                      {previewRows.slice(0, 50).map((r) => (
                        <tr key={r.idx} className={r.isDuplicate ? 'opacity-45' : ''}>
                          <td className="px-3 py-2 font-num text-muted">{r.entry.dateKey}</td>
                          <td className="px-3 py-2 text-text">{r.entry.description}</td>
                          <td className="px-3 py-2 text-muted">{r.entry.category}</td>
                          <td className="px-3 py-2 text-right font-num text-text">
                            {formatMinorCurrency(
                              r.entry.originalAmountMinor,
                              r.entry.originalCurrency,
                              hideAmounts
                            )}
                          </td>
                          <td className="px-3 py-2 text-right">
                            {!r.valid ? (
                              <span className="text-muted">Ignored</span>
                            ) : r.isDuplicate ? (
                              <span className="text-muted">Duplicate</span>
                            ) : (
                              <span className="text-ember">New</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 px-6 py-4 hairline-t">
            <Dialog.Close asChild>
              <button
                type="button"
                className="min-h-[44px] border border-[var(--hairline)] px-4 text-sm text-muted hover:text-text"
              >
                Close
              </button>
            </Dialog.Close>
            <button
              type="button"
              disabled={toImport.length === 0}
              onClick={handleConfirmImport}
              className="min-h-[44px] bg-ember px-5 text-sm font-medium text-ink disabled:opacity-35 hover:opacity-90"
            >
              Import {toImport.length > 0 ? `${toImport.length} entries` : ''}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
