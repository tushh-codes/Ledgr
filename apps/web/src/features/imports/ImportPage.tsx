import { API_ROUTES, QUERY_KEYS } from '@/config/constants';
import type { ImportCommitRow } from '@ledgr/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, FileSpreadsheet, RotateCcw, Upload } from 'lucide-react';
import { useState, type ChangeEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { PageHeader } from '@/components/shared/PageHeader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useAccountBalances } from '@/features/accounts/api';
import { invalidateLedgerQueries } from '@/features/transactions/api';
import { useWorkspace } from '@/features/workspace/workspace-context';
import { apiFetch } from '@/lib/api';
import { getWebEnv } from '@/lib/env';
import { parseRupeesToPaise } from '@/lib/money';
import { getSupabaseClient } from '@/lib/supabase';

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

  async function handleFileSelect(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file || !workspaceId) return;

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

  return (
    <div className="space-y-6">
      <PageHeader title={t('pages.import.title')} subtitle={t('pages.import.subtitle')} />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileSpreadsheet className="h-5 w-5 text-[var(--accent)]" aria-hidden="true" />
            <span>{t('imports.step1')}</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface-muted)]/40 px-4 py-3 text-sm font-medium hover:bg-[var(--surface-muted)]">
            <Upload className="h-4 w-4" aria-hidden="true" />
            <span>{uploading ? t('imports.uploading') : t('imports.uploadLabel')}</span>
            <input
              type="file"
              accept=".xlsx,.xls"
              disabled={uploading}
              onChange={(e) => void handleFileSelect(e)}
              className="hidden"
            />
          </label>
        </CardContent>
      </Card>

      {currentSheet && preview ? (
        <Card>
          <CardHeader>
            <CardTitle>{t('imports.step2')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1">
                <label className="text-xs font-medium">{t('imports.sheetLabel')}</label>
                <select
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
                  className="h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-sm"
                >
                  {preview.sheets.map((s, idx) => (
                    <option key={s.sheetName} value={idx}>
                      {s.sheetName}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium">{t('imports.targetAccountLabel')}</label>
                <select
                  value={effectiveAccountId}
                  onChange={(e) => setTargetAccountId(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-sm"
                >
                  {activeAccounts.map((a) => (
                    <option key={a.accountId} value={a.accountId}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium">{t('imports.dateColLabel')}</label>
                <select
                  value={dateCol}
                  onChange={(e) => setDateCol(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-sm"
                >
                  {currentSheet.columns.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium">{t('imports.noteColLabel')}</label>
                <select
                  value={noteCol}
                  onChange={(e) => setNoteCol(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-sm"
                >
                  <option value="">{t('common.none')}</option>
                  {currentSheet.columns.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <p className="text-xs font-medium">{t('imports.inColsLabel')}</p>
                <div className="flex flex-wrap gap-2">
                  {currentSheet.columns.map((col) => (
                    <label key={col} className="inline-flex items-center gap-1.5 text-xs">
                      <input
                        type="checkbox"
                        checked={inCols.includes(col)}
                        onChange={(e) =>
                          setInCols((prev) =>
                            e.target.checked ? [...prev, col] : prev.filter((c) => c !== col),
                          )
                        }
                      />
                      <span>{col}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-medium">{t('imports.outColsLabel')}</p>
                <div className="flex flex-wrap gap-2">
                  {currentSheet.columns.map((col) => (
                    <label key={col} className="inline-flex items-center gap-1.5 text-xs">
                      <input
                        type="checkbox"
                        checked={outCols.includes(col)}
                        onChange={(e) =>
                          setOutCols((prev) =>
                            e.target.checked ? [...prev, col] : prev.filter((c) => c !== col),
                          )
                        }
                      />
                      <span>{col}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-2 border-t border-[var(--border)] pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold">
                  {t('imports.previewTitle')} —{' '}
                  {t('imports.validRowsCount', { count: commitRows.length })}
                </p>
                <Button
                  disabled={committing || commitRows.length === 0}
                  onClick={() => void handleCommit()}
                >
                  {committing
                    ? t('imports.committing')
                    : t('imports.commitButton', { count: commitRows.length })}
                </Button>
              </div>

              <div className="max-h-72 overflow-auto rounded-xl border border-[var(--border)]">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[var(--surface-muted)]">
                    <tr>
                      <th className="px-3 py-2">#</th>
                      <th className="px-3 py-2">{t('common.date')}</th>
                      <th className="px-3 py-2">{t('imports.previewTitle')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {currentSheet.rows.map((row) => (
                      <tr key={row.rowNumber}>
                        <td className="px-3 py-2 font-mono">{row.rowNumber}</td>
                        <td className="px-3 py-2">{row.isoDate ?? '-'}</td>
                        <td className="px-3 py-2">
                          {row.issues.length === 0 ? (
                            <span className="inline-flex items-center gap-1 text-[var(--in)]">
                              <CheckCircle2 className="h-3.5 w-3.5" /> OK
                            </span>
                          ) : (
                            <div className="space-y-1">
                              {row.issues.map((iss, idx) => (
                                <p
                                  key={idx}
                                  className="inline-flex items-center gap-1 text-[var(--warning)]"
                                >
                                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                                  <span>{iss.message}</span>
                                </p>
                              ))}
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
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
          {(batchesQuery.data ?? []).map((batch) => (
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
                <Button variant="outline" size="sm" onClick={() => void handleUndoBatch(batch.id)}>
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t('imports.undoBatch')}</span>
                </Button>
              )}
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
