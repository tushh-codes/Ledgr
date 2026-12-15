import type { Tables } from '@ledgr/shared';
import { useInfiniteQuery, type InfiniteData } from '@tanstack/react-query';
import { ChevronDown, ChevronRight, History } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '@/components/shared/EmptyState';
import { PageHeader } from '@/components/shared/PageHeader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { AUDIT_PAGE_SIZE, QUERY_KEYS, UI_LIMITS } from '@/config/constants';
import { useWorkspace } from '@/features/workspace/workspace-context';
import { getSupabaseClient } from '@/lib/supabase';

type AuditRow = Tables<'audit_log'>;

interface AuditCursor {
  createdAt: string;
  id: string;
}

interface AuditPageResult {
  items: AuditRow[];
  nextCursor: AuditCursor | null;
}

export function AuditLogPage() {
  const { t } = useTranslation();
  const { activeWorkspace } = useWorkspace();
  const workspaceId = activeWorkspace?.workspaceId;

  const [entityFilter, setEntityFilter] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const filterKey = `${entityFilter}|${actionFilter}`;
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

  const allLogs = auditQuery.data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <div className="space-y-5">
      <PageHeader title={t('pages.audit.title')} subtitle={t('pages.audit.subtitle')} />

      <div className="flex flex-wrap gap-3">
        <select
          aria-label={t('audit.entityFilter')}
          value={entityFilter}
          onChange={(e) => setEntityFilter(e.target.value)}
          className="h-10 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-sm"
        >
          <option value="">{`${t('audit.entityFilter')}: ${t('common.all')}`}</option>
          <option value="transactions">transactions</option>
          <option value="daily_closings">daily_closings</option>
          <option value="accounts">accounts</option>
          <option value="categories">categories</option>
          <option value="parties">parties</option>
          <option value="party_entries">party_entries</option>
          <option value="workspace_members">workspace_members</option>
          <option value="workspace_invites">workspace_invites</option>
        </select>

        <select
          aria-label={t('audit.actionFilter')}
          value={actionFilter}
          onChange={(e) => setActionFilter(e.target.value)}
          className="h-10 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-sm"
        >
          <option value="">{`${t('audit.actionFilter')}: ${t('common.all')}`}</option>
          <option value="insert">insert</option>
          <option value="update">update</option>
          <option value="void">void</option>
          <option value="close">close</option>
          <option value="reopen">reopen</option>
          <option value="delete">delete</option>
        </select>
      </div>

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
        />
      ) : allLogs.length === 0 ? (
        <EmptyState
          icon={History}
          title={t('audit.emptyTitle')}
          description={t('audit.emptyDescription')}
        />
      ) : (
        <div className="space-y-3">
          <Card>
            <CardContent className="divide-y divide-[var(--border)] p-0">
              {allLogs.map((log) => {
                const isExpanded = expandedId === log.id;
                return (
                  <div key={log.id} className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : log.id)}
                      className="flex w-full items-center justify-between gap-3 text-left"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        {isExpanded ? (
                          <ChevronDown className="h-4 w-4 text-[var(--text-muted)]" />
                        ) : (
                          <ChevronRight className="h-4 w-4 text-[var(--text-muted)]" />
                        )}
                        <Badge variant="accent">{log.action}</Badge>
                        <span className="text-sm font-medium">{log.entity_type}</span>
                        <span className="text-xs text-[var(--text-muted)]">
                          {new Date(log.created_at).toLocaleString()}
                        </span>
                      </div>
                      <span className="text-xs font-medium text-[var(--accent)]">
                        {isExpanded ? t('audit.hideDiff') : t('audit.viewDiff')}
                      </span>
                    </button>

                    {isExpanded ? (
                      <div className="mt-3 grid gap-3 rounded-xl bg-[var(--surface-muted)] p-3 text-xs sm:grid-cols-2">
                        <div>
                          <p className="mb-1 font-semibold text-[var(--text-muted)]">
                            {t('audit.beforeLabel')}
                          </p>
                          <pre className="max-h-48 overflow-auto rounded-lg bg-[var(--surface)] p-2">
                            {JSON.stringify(log.before, null, 2)}
                          </pre>
                        </div>
                        <div>
                          <p className="mb-1 font-semibold text-[var(--text-muted)]">
                            {t('audit.afterLabel')}
                          </p>
                          <pre className="max-h-48 overflow-auto rounded-lg bg-[var(--surface)] p-2">
                            {JSON.stringify(log.after, null, 2)}
                          </pre>
                        </div>
                      </div>
                    ) : null}
                  </div>
                );
              })}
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
    </div>
  );
}
