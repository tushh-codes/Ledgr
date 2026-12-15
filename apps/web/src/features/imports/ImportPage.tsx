import { API_ROUTES, QUERY_KEYS } from '@/config/constants';
import type { ImportCommitRow } from '@ledgr/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  FileSpreadsheet,
  RotateCcw,
  Upload,
} from 'lucide-react';
import { useState, type ChangeEvent, type DragEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { PageHeader } from '@/components/shared/PageHeader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select } from '@/components/ui/select';
import { useAccountBalances } from '@/features/accounts/api';
import { invalidateLedgerQueries } from '@/features/transactions/api';
import { useWorkspace } from '@/features/workspace/workspace-context';
import { apiFetch } from '@/lib/api';
import { getWebEnv } from '@/lib/env';
import { formatPaise, parseRupeesToPaise } from '@/lib/money';
import { getSupabaseClient } from '@/lib/supabase';
import { cn } from '@/lib/utils';

interface PreviewIssue {
  code: string;
  severity: 'warning' | 'error';
  message: string;
  suggestedValue?: string;
}

interface PreviewSheet {
  sheetName: string;
  columns: string[];
  proposedMapping: {
    dateColumn: string | null;
    noteColumn: string | null;
    inColumns: string[];
    outColumns: string[];
  };
  rows: Array<{
    rowNumber: number;
    values: Record<string, string>;
    isoDate: string | null;
    isTotalsRow: boolean;
    issues: PreviewIssue[];
  }>;
}

interface PreviewResponse {
  filename: string;
  sheets: PreviewSheet[];
}

export function ImportPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { activeWorkspace } = useWorkspace();
  const workspaceId = activeWorkspace?.workspaceId;

  const accountsQuery = useAccountBalances(workspaceId);
  const activeAccounts = (accountsQuery.data ?? []).filter((a) => a.isActive);

  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [selectedSheetIndex, setSelectedSheetIndex] = useState(0);
  const [dateCol, setDateCol] = useState('');
  const [noteCol, setNoteCol] = useState('');
  const [inCols, setInCols] = useState<string[]>([]);
  const [outCols, setOutCols] = useState<string[]>([]);
  const [targetAccountId, setTargetAccountId] = useState('');
  const [uploading, setUploading] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [issuesOnly, setIssuesOnly] = useState(false);

  const batchesQuery = useQuery({
    queryKey: QUERY_KEYS.IMPORT_BATCHES(workspaceId ?? ''),
    enabled: Boolean(workspaceId),
    queryFn: async () => {
      if (!workspaceId) return [];
      const supabase = getSupabaseClient();
      const { data, error } = await supabase
        .from('import_batches')
        .select('*')
        .eq('workspace_id', workspaceId)
        .order('created_at', { ascending: false })
        .limit(10);
      if (error) throw error;
      return data ?? [];
    },
  });

  const effectiveAccountId = activeAccounts.some((a) => a.accountId === targetAccountId)
    ? targetAccountId
    : (activeAccounts[0]?.accountId ?? '');

  const currentSheet = preview?.sheets[selectedSheetIndex];

  async function uploadWorkbook(file: File) {
    if (!workspaceId) return;
    setUploading(true);
    try {
      const { VITE_API_URL } = getWebEnv();
      const supabase = getSupabaseClient();
      const {
        data: { session },
      } = await supabase.auth.getSession();

      const form = new FormData();
      form.append('file', file);

      const res = await fetch(`${VITE_API_URL}${API_ROUTES.IMPORTS_PREVIEW(workspaceId)}`, {
        method: 'POST',
        headers: session?.access_token
          ? { Authorization: `Bearer ${session.access_token}` }
          : undefined,
        body: form,
      });

      if (!res.ok) {
        throw new Error('Failed to preview workbook');
      }

      const data = (await res.json()) as PreviewResponse;
      setPreview(data);
      setSelectedSheetIndex(0);
      setIssuesOnly(false);
      const first = data.sheets[0];
      if (first) {
        setDateCol(first.proposedMapping.dateColumn ?? first.columns[0] ?? '');
        setNoteCol(first.proposedMapping.noteColumn ?? '');
        setInCols(first.proposedMapping.inColumns);
        setOutCols(first.proposedMapping.outColumns);
      }
    } catch {
      toast.error(t('exports.errorToast'));
    } finally {
      setUploading(false);
    }
  }

  function handleFileSelect(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (file) {
      void uploadWorkbook(file);
    }
  }

  function handleDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) {
      void uploadWorkbook(file);
    }
  }

  function buildCommitRows(): ImportCommitRow[] {
    if (!currentSheet || !effectiveAccountId || !dateCol) return [];
    const out: ImportCommitRow[] = [];

    for (const row of currentSheet.rows) {
      if (row.isTotalsRow || !row.isoDate) continue;
      const note = noteCol ? (row.values[noteCol] ?? '') : '';

      for (const col of inCols) {
        const paise = parseRupeesToPaise(row.values[col] ?? '');
        if (paise && paise > 0) {
          out.push({
            txnDate: row.isoDate,
            accountId: effectiveAccountId,
            direction: 'in',
            amountPaise: paise,
            note: note ? `${col}: ${note}` : col,
          });
        }
      }

      for (const col of outCols) {
        const paise = parseRupeesToPaise(row.values[col] ?? '');
        if (paise && paise > 0) {
          out.push({
            txnDate: row.isoDate,
            accountId: effectiveAccountId,
            direction: 'out',
            amountPaise: paise,
            note: note ? `${col}: ${note}` : col,
          });
        }
      }
    }

    return out;
  }

  const commitRows = buildCommitRows();
  const flaggedRowsCount = currentSheet
    ? currentSheet.rows.filter((r) => r.issues.length > 0).length
    : 0;
  const visibleRows = currentSheet
    ? issuesOnly
      ? currentSheet.rows.filter((r) => r.issues.length > 0)
      : currentSheet.rows
    : [];

  function summarizeRowPaise(row: PreviewSheet['rows'][number], cols: string[]): number {
    let total = 0;
    for (const col of cols) {
      const parsed = parseRupeesToPaise(row.values[col] ?? '');
      if (parsed && parsed > 0) {
        total += parsed;
      }
    }
    return total;
  }

  async function handleCommit() {
    if (!workspaceId || !preview || commitRows.length === 0) return;
    setCommitting(true);
    try {
      await apiFetch(API_ROUTES.IMPORTS_COMMIT(workspaceId), {
        method: 'POST',
        body: JSON.stringify({
          filename: preview.filename,
          rows: commitRows,
        }),
      });
      toast.success(t('imports.committedToast', { count: commitRows.length }));
      setPreview(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.IMPORT_BATCHES(workspaceId) }),
        invalidateLedgerQueries(queryClient, workspaceId),
      ]);
    } catch {
      toast.error(t('transactions.saveError'));
    } finally {
      setCommitting(false);
    }
  }

  async function handleUndoBatch(batchId: string) {
    if (!workspaceId) return;
    try {
      const supabase = getSupabaseClient();
      const { error } = await supabase.rpc('undo_import_batch', { p_batch_id: batchId });
      if (error) throw error;
      toast.success(t('imports.undoneToast'));
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.IMPORT_BATCHES(workspaceId) }),
        invalidateLedgerQueries(queryClient, workspaceId),
      ]);
    } catch {
      toast.error(t('transactions.saveError'));
    }
  }

  const activeStep = currentSheet ? (commitRows.length > 0 ? 3 : 2) : 1;

  return (
    <div className="space-y-6">
      <PageHeader title={t('pages.import.title')} subtitle={t('pages.import.subtitle')} />

      {/* 3-Step Visual Stepper */}
      <div className="grid grid-cols-3 gap-2">
        {[
          { step: 1, label: t('imports.step1') },
          { step: 2, label: t('imports.step2') },
          { step: 3, label: t('imports.step3') },
        ].map((item) => {
          const isComplete = activeStep > item.step;
          const isCurrent = activeStep === item.step;
          return (
            <div
              key={item.step}
              className={cn(
                'flex items-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors',
                isCurrent
                  ? 'border-[var(--accent)] bg-[var(--accent)]/10 text-[var(--accent)]'
                  : isComplete
                    ? 'border-[var(--in)]/30 bg-[var(--in-bg)] text-[var(--in)]'
                    : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)]',
              )}
            >
              {isComplete ? (
                <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <FileSpreadsheet className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              )}
              <span className="truncate">{item.label}</span>
            </div>
          );
        })}
      </div>

      {/* Step 1: Dropzone */}
      <Card>
        <CardContent className="p-5">
          {preview ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent)]/12 text-[var(--accent)]">
                  <FileSpreadsheet className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-sm font-semibold">{preview.filename}</p>
                  <p className="text-xs text-[var(--text-muted)]">
                    {t('imports.validRowsCount', { count: commitRows.length })}
                  </p>
                </div>
              </div>
              <Button variant="outline" size="sm" onClick={() => setPreview(null)}>
                {t('imports.replaceFile')}
              </Button>
            </div>
          ) : (
            <label
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={cn(
                'flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-6 py-10 text-center transition-colors',
                isDragging
                  ? 'border-[var(--accent)] bg-[var(--accent)]/8'
                  : 'border-[var(--border)] bg-[var(--surface-muted)]/35 hover:border-[var(--accent)]/60 hover:bg-[var(--surface-muted)]/60',
              )}
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent)]/12 text-[var(--accent)]">
                <Upload className="h-6 w-6" aria-hidden="true" />
              </div>
              <p className="text-sm font-semibold text-[var(--text)]">
                {uploading ? t('imports.uploading') : t('imports.uploadLabel')}
              </p>
              <p className="max-w-md text-xs text-[var(--text-muted)]">{t('imports.dropHint')}</p>
              <input
                type="file"
                accept=".xlsx,.xls"
                disabled={uploading}
                onChange={handleFileSelect}
                className="hidden"
              />
            </label>
          )}
        </CardContent>
      </Card>

      {currentSheet && preview ? (
        <Card>
          <CardHeader>
            <CardTitle>{t('imports.step2')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium">{t('imports.sheetLabel')}</label>
                <Select
                  value={selectedSheetIndex}
                  onChange={(e) => {
                    const idx = Number(e.target.value);
                    setSelectedSheetIndex(idx);
                    const s = preview.sheets[idx];
                    if (s) {
                      setDateCol(s.proposedMapping.dateColumn ?? s.columns[0] ?? '');
                      setNoteCol(s.proposedMapping.noteColumn ?? '');
                      setInCols(s.proposedMapping.inColumns);
                      setOutCols(s.proposedMapping.outColumns);
                    }
                  }}
                >
                  {preview.sheets.map((s, idx) => (
                    <option key={s.sheetName} value={idx}>
                      {s.sheetName}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium">
                  {t('imports.targetAccountLabel')}
                </label>
                <Select
                  value={effectiveAccountId}
                  onChange={(e) => setTargetAccountId(e.target.value)}
                >
                  {activeAccounts.map((a) => (
                    <option key={a.accountId} value={a.accountId}>
                      {a.name}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium">{t('imports.dateColLabel')}</label>
                <Select value={dateCol} onChange={(e) => setDateCol(e.target.value)}>
                  {currentSheet.columns.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium">{t('imports.noteColLabel')}</label>
                <Select value={noteCol} onChange={(e) => setNoteCol(e.target.value)}>
                  <option value="">{t('common.none')}</option>
                  {currentSheet.columns.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/30 p-3">
                <p className="text-xs font-semibold text-[var(--in)]">{t('imports.inColsLabel')}</p>
                <div className="flex flex-wrap gap-1.5">
                  {currentSheet.columns.map((col) => {
                    const selected = inCols.includes(col);
                    return (
                      <button
                        key={col}
                        type="button"
                        onClick={() =>
                          setInCols((prev) =>
                            prev.includes(col) ? prev.filter((c) => c !== col) : [...prev, col],
                          )
                        }
                        className={cn(
                          'rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors',
                          selected
                            ? 'border-[var(--in)] bg-[var(--in-bg)] text-[var(--in)]'
                            : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text)]',
                        )}
                      >
                        {col}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/30 p-3">
                <p className="text-xs font-semibold text-[var(--out)]">
                  {t('imports.outColsLabel')}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {currentSheet.columns.map((col) => {
                    const selected = outCols.includes(col);
                    return (
                      <button
                        key={col}
                        type="button"
                        onClick={() =>
                          setOutCols((prev) =>
                            prev.includes(col) ? prev.filter((c) => c !== col) : [...prev, col],
                          )
                        }
                        className={cn(
                          'rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors',
                          selected
                            ? 'border-[var(--out)] bg-[var(--out-bg)] text-[var(--out)]'
                            : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text)]',
                        )}
                      >
                        {col}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="space-y-3 border-t border-[var(--border)] pt-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-semibold">{t('imports.previewTitle')}</p>
                  <Badge variant="in">
                    {t('imports.validRowsCount', { count: commitRows.length })}
                  </Badge>
                  {flaggedRowsCount > 0 ? (
                    <Badge variant="warning">
                      {t('imports.warningsCount', { count: flaggedRowsCount })}
                    </Badge>
                  ) : null}
                </div>

                <div className="flex items-center gap-3">
                  {flaggedRowsCount > 0 ? (
                    <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-[var(--text-muted)]">
                      <input
                        type="checkbox"
                        checked={issuesOnly}
                        onChange={(e) => setIssuesOnly(e.target.checked)}
                        className="h-4 w-4 rounded border-[var(--border)] accent-[var(--accent)]"
                      />
                      <span>{t('imports.issuesOnly')}</span>
                    </label>
                  ) : null}
                  <Button
                    disabled={committing || commitRows.length === 0}
                    onClick={() => void handleCommit()}
                  >
                    {committing
                      ? t('imports.committing')
                      : t('imports.commitButton', { count: commitRows.length })}
                  </Button>
                </div>
              </div>

              <div className="max-h-80 overflow-auto rounded-xl border border-[var(--border)]">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-[var(--surface-muted)]">
                    <tr>
                      <th className="px-3 py-2.5 font-semibold">#</th>
                      <th className="px-3 py-2.5 font-semibold">{t('common.date')}</th>
                      <th className="px-3 py-2.5 text-right font-semibold">
                        {t('imports.colMoneyIn')}
                      </th>
                      <th className="px-3 py-2.5 text-right font-semibold">
                        {t('imports.colMoneyOut')}
                      </th>
                      <th className="px-3 py-2.5 font-semibold">{t('common.note')}</th>
                      <th className="px-3 py-2.5 font-semibold">{t('imports.previewTitle')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {visibleRows.map((row) => {
                      const inTotal = row.isTotalsRow ? 0 : summarizeRowPaise(row, inCols);
                      const outTotal = row.isTotalsRow ? 0 : summarizeRowPaise(row, outCols);
                      const rowNote = noteCol ? (row.values[noteCol] ?? '') : '';
                      return (
                        <tr
                          key={row.rowNumber}
                          className={cn(
                            row.isTotalsRow && 'bg-[var(--surface-muted)]/40 opacity-60',
                          )}
                        >
                          <td className="px-3 py-2 font-mono text-[var(--text-muted)]">
                            {row.rowNumber}
                          </td>
                          <td className="px-3 py-2 tabular-nums">{row.isoDate ?? '-'}</td>
                          <td className="px-3 py-2 text-right font-medium tabular-nums text-[var(--in)]">
                            {inTotal > 0 ? formatPaise(inTotal) : '-'}
                          </td>
                          <td className="px-3 py-2 text-right font-medium tabular-nums text-[var(--out)]">
                            {outTotal > 0 ? formatPaise(outTotal) : '-'}
                          </td>
                          <td className="max-w-44 truncate px-3 py-2 text-[var(--text-muted)]">
                            {rowNote || '-'}
                          </td>
                          <td className="px-3 py-2">
                            {row.issues.length === 0 ? (
                              <span className="inline-flex items-center gap-1 font-medium text-[var(--in)]">
                                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> OK
                              </span>
                            ) : (
                              <div className="space-y-1">
                                {row.issues.map((iss, idx) => (
                                  <p
                                    key={idx}
                                    className="inline-flex items-center gap-1 text-[var(--warning)]"
                                  >
                                    <AlertTriangle
                                      className="h-3.5 w-3.5 shrink-0"
                                      aria-hidden="true"
                                    />
                                    <span>{iss.message}</span>
                                  </p>
                                ))}
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>{t('imports.recentBatches')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {(batchesQuery.data ?? []).length === 0 ? (
            <p className="text-sm text-[var(--text-muted)]">{t('imports.noBatches')}</p>
          ) : (
            (batchesQuery.data ?? []).map((batch) => (
              <div
                key={batch.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] px-3.5 py-2.5 text-sm"
              >
                <div>
                  <span className="font-medium">{batch.filename}</span>{' '}
                  <span className="text-xs text-[var(--text-muted)]">({batch.row_count} rows)</span>
                </div>
                {batch.status === 'void' ? (
                  <Badge variant="warning">{t('imports.voidedBadge')}</Badge>
                ) : (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => void handleUndoBatch(batch.id)}
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t('imports.undoBatch')}</span>
                  </Button>
                )}
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
