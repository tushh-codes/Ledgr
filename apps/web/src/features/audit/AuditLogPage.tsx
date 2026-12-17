import { type DateRangePreset } from '@ledgr/shared';
import { useInfiniteQuery, type InfiniteData } from '@tanstack/react-query';
import { Eye, History, RotateCcw, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DateRangeFilter } from '@/components/shared/DateRangeFilter';
import { EmptyState } from '@/components/shared/EmptyState';
import { PageHeader } from '@/components/shared/PageHeader';
import { Badge, type BadgeProps } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import {
  AUDIT_ACTIONS,
  AUDIT_ENTITY_TYPES,
  AUDIT_PAGE_SIZE,
  QUERY_KEYS,
  UI_LIMITS,
} from '@/config/constants';
import { useAccountBalances } from '@/features/accounts/api';
import { useCategories } from '@/features/categories/api';
import { usePartyBalances } from '@/features/parties/api';
import { useWorkspace } from '@/features/workspace/workspace-context';
import { getSupabaseClient } from '@/lib/supabase';
import {
  buildAuditFieldDiffs,
  buildAuditSummary,
  type AuditLookups,
  type AuditRow,
} from './audit-format';

interface AuditCursor {
  createdAt: string;
  id: string;
}

interface AuditPageResult {
  items: AuditRow[];
  nextCursor: AuditCursor | null;
}

function getActionBadgeVariant(action: string): BadgeProps['variant'] {
  switch (action) {
    case 'insert':
      return 'in';
    case 'void':
    case 'delete':
      return 'out';
    case 'close':
      return 'accent';
    case 'reopen':
      return 'warning';
    default:
      return 'neutral';
  }
}

export function AuditLogPage() {
  const { t } = useTranslation();
  const { activeWorkspace, workspaceDetails } = useWorkspace();
  const workspaceId = activeWorkspace?.workspaceId;
  const fyStartMonth = workspaceDetails?.fy_start_month ?? 4;

  const [entityFilter, setEntityFilter] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [datePreset, setDatePreset] = useState<DateRangePreset>('today');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedLog, setSelectedLog] = useState<AuditRow | null>(null);
  const [showRawJson, setShowRawJson] = useState(false);

  const accountsQuery = useAccountBalances(workspaceId);
  const categoriesQuery = useCategories(workspaceId);
  const partiesQuery = usePartyBalances(workspaceId);

  const lookups = useMemo<AuditLookups>(
    () => ({
      accountNames: new Map((accountsQuery.data ?? []).map((a) => [a.accountId, a.name])),
      categoryNames: new Map((categoriesQuery.data ?? []).map((c) => [c.id, c.name])),
      partyNames: new Map((partiesQuery.data ?? []).map((p) => [p.partyId, p.name])),
    }),
    [accountsQuery.data, categoriesQuery.data, partiesQuery.data],
  );

  const filterKey = `${entityFilter}|${actionFilter}|${dateFrom}|${dateTo}`;
  const auditQuery = useInfiniteQuery<
    AuditPageResult,
    Error,
    InfiniteData<AuditPageResult>,
    readonly string[],
    AuditCursor | null
  >({
    queryKey: QUERY_KEYS.AUDIT_LOG(workspaceId ?? '', filterKey),
    enabled: Boolean(workspaceId),
    initialPageParam: null,
    getNextPageParam: (last) => last.nextCursor,
    queryFn: async ({ pageParam }): Promise<AuditPageResult> => {
      if (!workspaceId) return { items: [], nextCursor: null };
      const supabase = getSupabaseClient();
      let query = supabase
        .from('audit_log')
        .select('*')
        .eq('workspace_id', workspaceId)
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .limit(AUDIT_PAGE_SIZE);

      if (entityFilter) query = query.eq('entity_type', entityFilter);
      if (actionFilter) query = query.eq('action', actionFilter);
      if (dateFrom) query = query.gte('created_at', `${dateFrom}T00:00:00+05:30`);
      if (dateTo) query = query.lte('created_at', `${dateTo}T23:59:59.999+05:30`);
      if (pageParam) {
        query = query.or(
          `created_at.lt.${pageParam.createdAt},and(created_at.eq.${pageParam.createdAt},id.lt.${pageParam.id})`,
        );
      }

      const { data, error } = await query;
      if (error) throw error;
      const items = data ?? [];
      const last = items[items.length - 1];
      return {
        items,
        nextCursor:
          items.length === AUDIT_PAGE_SIZE && last
            ? { createdAt: last.created_at, id: last.id }
            : null,
      };
    },
  });

  const allLogs = useMemo(
    () => auditQuery.data?.pages.flatMap((p) => p.items) ?? [],
    [auditQuery.data],
  );

  const formattedRows = useMemo(() => {
    const term = searchQuery.trim().toLowerCase();
    return allLogs
      .map((log) => ({
        log,
        summary: buildAuditSummary(log, lookups),
        sectionLabel: t(`audit.entities.${log.entity_type}`, { defaultValue: log.entity_type }),
        actionLabel: t(`audit.actions.${log.action}`, { defaultValue: log.action }),
      }))
      .filter((row) => {
        if (!term) return true;
        return (
          row.summary.toLowerCase().includes(term) ||
          row.sectionLabel.toLowerCase().includes(term) ||
          row.actionLabel.toLowerCase().includes(term)
        );
      });
  }, [allLogs, lookups, searchQuery, t]);

  const hasActiveFilters = Boolean(
    entityFilter || actionFilter || dateFrom || dateTo || searchQuery.trim(),
  );
  const selectedDiffs = useMemo(
    () => (selectedLog ? buildAuditFieldDiffs(selectedLog, lookups) : []),
    [lookups, selectedLog],
  );

  return (
    <div className="space-y-5">
      <PageHeader title={t('pages.audit.title')} subtitle={t('pages.audit.subtitle')} />

      {/* Filter Toolbar */}
      <Card>
        <CardContent className="space-y-3 p-4">
          <DateRangeFilter
            preset={datePreset}
            from={dateFrom}
            to={dateTo}
            fyStartMonth={fyStartMonth}
            allowClear
            onChange={(next) => {
              setDatePreset(next.preset);
              setDateFrom(next.from);
              setDateTo(next.to);
            }}
            onClear={() => {
              setDateFrom('');
              setDateTo('');
            }}
          />

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
                aria-hidden="true"
              />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t('audit.searchPlaceholder')}
                aria-label={t('audit.searchPlaceholder')}
                className="pl-9"
              />
            </div>

            <div className="grid grid-cols-2 gap-3 sm:flex sm:items-center">
              <Select
                containerClassName="sm:w-44"
                aria-label={t('audit.entityFilter')}
                value={entityFilter}
                onChange={(e) => setEntityFilter(e.target.value)}
              >
                <option value="">{`${t('audit.entityFilter')}: ${t('common.all')}`}</option>
                {AUDIT_ENTITY_TYPES.map((entity) => (
                  <option key={entity} value={entity}>
                    {t(`audit.entities.${entity}`)}
                  </option>
                ))}
              </Select>

              <Select
                containerClassName="sm:w-44"
                aria-label={t('audit.actionFilter')}
                value={actionFilter}
                onChange={(e) => setActionFilter(e.target.value)}
              >
                <option value="">{`${t('audit.actionFilter')}: ${t('common.all')}`}</option>
                {AUDIT_ACTIONS.map((action) => (
                  <option key={action} value={action}>
                    {t(`audit.actions.${action}`)}
                  </option>
                ))}
              </Select>

              {hasActiveFilters ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setEntityFilter('');
                    setActionFilter('');
                    setDateFrom('');
                    setDateTo('');
                    setSearchQuery('');
                  }}
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t('audit.resetFilters')}</span>
                </Button>
              ) : null}
            </div>
          </div>
        </CardContent>
      </Card>

      {auditQuery.isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: UI_LIMITS.SKELETON_ROWS_DEFAULT }).map((_, idx) => (
            <Skeleton key={idx} className="h-14 w-full rounded-xl" />
          ))}
        </div>
      ) : auditQuery.isError ? (
        <EmptyState
          icon={History}
          title={t('audit.loadError')}
          description={t('audit.emptyDescription')}
          action={
            <Button variant="outline" onClick={() => void auditQuery.refetch()}>
              {t('common.retry')}
            </Button>
          }
        />
      ) : formattedRows.length === 0 ? (
        <EmptyState
          icon={History}
          title={t('audit.emptyTitle')}
          description={t('audit.emptyDescription')}
        />
      ) : (
        <div className="space-y-3">
          <Card>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-[var(--border)] bg-[var(--surface-muted)]/60 text-xs font-semibold text-[var(--text-muted)]">
                      <th className="px-4 py-3 whitespace-nowrap">{t('audit.colWhen')}</th>
                      <th className="px-4 py-3 whitespace-nowrap">{t('audit.colAction')}</th>
                      <th className="px-4 py-3 whitespace-nowrap">{t('audit.colSection')}</th>
                      <th className="px-4 py-3">{t('audit.colSummary')}</th>
                      <th className="px-4 py-3 text-right whitespace-nowrap">
                        {t('audit.colDetails')}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {formattedRows.map(({ log, summary, sectionLabel, actionLabel }) => {
                      const timestamp = new Date(log.created_at);
                      const datePart = Number.isNaN(timestamp.getTime())
                        ? log.created_at
                        : timestamp.toLocaleDateString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                          });
                      const timePart = Number.isNaN(timestamp.getTime())
                        ? ''
                        : timestamp.toLocaleTimeString('en-IN', {
                            hour: '2-digit',
                            minute: '2-digit',
                          });

                      return (
                        <tr
                          key={log.id}
                          className="transition-colors hover:bg-[var(--surface-muted)]/40"
                        >
                          <td className="px-4 py-3 whitespace-nowrap">
                            <p className="text-xs font-medium text-[var(--text)]">{datePart}</p>
                            {timePart ? (
                              <p className="text-[11px] text-[var(--text-muted)]">{timePart}</p>
                            ) : null}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <Badge variant={getActionBadgeVariant(log.action)}>{actionLabel}</Badge>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-xs font-medium text-[var(--text-muted)]">
                            {sectionLabel}
                          </td>
                          <td className="max-w-md px-4 py-3">
                            <p className="truncate text-sm text-[var(--text)]" title={summary}>
                              {summary}
                            </p>
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                setSelectedLog(log);
                                setShowRawJson(false);
                              }}
                            >
                              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>{t('audit.viewDetails')}</span>
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          {auditQuery.hasNextPage ? (
            <div className="flex justify-center">
              <Button
                variant="outline"
                onClick={() => void auditQuery.fetchNextPage()}
                disabled={auditQuery.isFetchingNextPage}
              >
                {t('audit.loadMore')}
              </Button>
            </div>
          ) : null}
        </div>
      )}

      <Dialog
        open={Boolean(selectedLog)}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedLog(null);
            setShowRawJson(false);
          }
        }}
        title={t('audit.detailsTitle')}
        description={
          selectedLog
            ? `${t(`audit.actions.${selectedLog.action}`, { defaultValue: selectedLog.action })} · ${t(`audit.entities.${selectedLog.entity_type}`, { defaultValue: selectedLog.entity_type })} · ${new Date(selectedLog.created_at).toLocaleString('en-IN')}`
            : undefined
        }
        className="max-w-2xl"
      >
        {selectedLog ? (
          <div className="space-y-4">
            <div className="rounded-xl bg-[var(--surface-muted)]/60 px-3.5 py-2.5 text-sm font-medium text-[var(--text)]">
              {buildAuditSummary(selectedLog, lookups)}
            </div>

            {selectedDiffs.length === 0 ? (
              <p className="text-sm text-[var(--text-muted)]">{t('audit.noFieldChanges')}</p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-[var(--border)]">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border)] bg-[var(--surface-muted)]/60 text-[var(--text-muted)]">
                      <th className="px-3 py-2 font-semibold">{t('audit.fieldLabel')}</th>
                      <th className="px-3 py-2 font-semibold">{t('audit.beforeLabel')}</th>
                      <th className="px-3 py-2 font-semibold">{t('audit.afterLabel')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {selectedDiffs.map((change) => (
                      <tr key={change.field}>
                        <td className="px-3 py-2 font-medium text-[var(--text)]">{change.label}</td>
                        <td className="px-3 py-2 text-[var(--text-muted)]">{change.before}</td>
                        <td className="px-3 py-2 font-medium text-[var(--text)]">{change.after}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="flex items-center justify-between border-t border-[var(--border)] pt-3">
              <Button variant="ghost" size="sm" onClick={() => setShowRawJson((prev) => !prev)}>
                {showRawJson ? t('audit.hideTechnicalJson') : t('audit.showTechnicalJson')}
              </Button>
              <Button variant="outline" size="sm" onClick={() => setSelectedLog(null)}>
                {t('common.cancel')}
              </Button>
            </div>

            {showRawJson ? (
              <div className="grid gap-3 rounded-xl bg-[var(--surface-muted)] p-3 text-xs sm:grid-cols-2">
                <div>
                  <p className="mb-1 font-semibold text-[var(--text-muted)]">
                    {t('audit.beforeLabel')}
                  </p>
                  <pre className="max-h-40 overflow-auto rounded-lg bg-[var(--surface)] p-2">
                    {JSON.stringify(selectedLog.before, null, 2)}
                  </pre>
                </div>
                <div>
                  <p className="mb-1 font-semibold text-[var(--text-muted)]">
                    {t('audit.afterLabel')}
                  </p>
                  <pre className="max-h-40 overflow-auto rounded-lg bg-[var(--surface)] p-2">
                    {JSON.stringify(selectedLog.after, null, 2)}
                  </pre>
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}
