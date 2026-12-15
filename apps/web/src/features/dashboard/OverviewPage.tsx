import { DATE_RANGE_PRESETS, type DateRangePreset } from '@ledgr/shared';
import { AlertTriangle, ChevronRight, LayoutDashboard, Plus } from 'lucide-react';
import { lazy, Suspense, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { EmptyState } from '@/components/shared/EmptyState';
import { MoneyText } from '@/components/shared/MoneyText';
import { PageHeader } from '@/components/shared/PageHeader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { WEB_ROUTES } from '@/config/constants';
import { useAccountBalances } from '@/features/accounts/api';
import { useDaysNeedingAttention } from '@/features/day-close/api';
import { useQuickAdd } from '@/features/transactions/quick-add-context';
import { usePermissions } from '@/features/workspace/usePermissions';
import { useWorkspace } from '@/features/workspace/workspace-context';
import { formatDisplayDate, resolveDateRangePreset } from '@/lib/date';
import { formatPaise } from '@/lib/money';
import { cn } from '@/lib/utils';
import {
  useDashboardSeries,
  useDashboardSummary,
  useExpenseByCategory,
  useIncomeByAccountKind,
  useRecentTransactions,
} from './api';

const DashboardCharts = lazy(() => import('./DashboardCharts'));

export function OverviewPage() {
  const { t } = useTranslation();
  const { activeWorkspace, workspaceDetails } = useWorkspace();
  const { canAddTransaction } = usePermissions();
  const { openQuickAdd } = useQuickAdd();

  const workspaceId = activeWorkspace?.workspaceId;
  const fyStartMonth = workspaceDetails?.fy_start_month ?? 4;

  const [preset, setPreset] = useState<DateRangePreset>('this_month');
  const [customRange, setCustomRange] = useState(() =>
    resolveDateRangePreset('this_month', fyStartMonth),
  );

  const range = useMemo(
    () => (preset === 'custom' ? customRange : resolveDateRangePreset(preset, fyStartMonth)),
    [preset, customRange, fyStartMonth],
  );

  const accountsQuery = useAccountBalances(workspaceId);
  const summaryQuery = useDashboardSummary(workspaceId, range.from, range.to);
  const seriesQuery = useDashboardSeries(workspaceId, range.from, range.to);
  const expenseQuery = useExpenseByCategory(workspaceId, range.from, range.to);
  const incomeQuery = useIncomeByAccountKind(workspaceId, range.from, range.to);
  const recentQuery = useRecentTransactions(workspaceId);
  const attentionQuery = useDaysNeedingAttention(workspaceId);

  const activeAccounts = (accountsQuery.data ?? []).filter((acc) => acc.isActive);
  const summary = summaryQuery.data;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('pages.overview.title')}
        subtitle={t('pages.overview.subtitle')}
        actions={
          canAddTransaction ? (
            <Button size="sm" onClick={openQuickAdd}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>{t('common.addEntry')}</span>
            </Button>
          ) : null
        }
      />

      {summaryQuery.isError ? (
        <EmptyState
          icon={LayoutDashboard}
          title={t('dashboard.loadError')}
          description={t('pages.overview.subtitle')}
          action={
            <Button variant="outline" onClick={() => void summaryQuery.refetch()}>
              {t('common.retry')}
            </Button>
          }
        />
      ) : (
        <>
          {/* Top KPI Cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardContent className="p-4">
                <p className="text-xs font-medium text-[var(--text-muted)]">
                  {t('dashboard.totalBalance')}
                </p>
                {summaryQuery.isLoading || !summary ? (
                  <Skeleton className="mt-2 h-8 w-32" />
                ) : (
                  <MoneyText
                    paise={summary.totalBalancePaise}
                    className="mt-1 text-2xl font-bold"
                  />
                )}
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4">
                <p className="text-xs font-medium text-[var(--text-muted)]">
                  {t('dashboard.todayIn')}
                </p>
                {summaryQuery.isLoading || !summary ? (
                  <Skeleton className="mt-2 h-8 w-28" />
                ) : (
                  <MoneyText
                    paise={summary.todayInPaise}
                    direction="in"
                    className="mt-1 text-2xl font-bold"
                  />
                )}
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4">
                <p className="text-xs font-medium text-[var(--text-muted)]">
                  {t('dashboard.todayOut')}
                </p>
                {summaryQuery.isLoading || !summary ? (
                  <Skeleton className="mt-2 h-8 w-28" />
                ) : (
                  <MoneyText
                    paise={summary.todayOutPaise}
                    direction="out"
                    className="mt-1 text-2xl font-bold"
                  />
                )}
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4">
                <p className="text-xs font-medium text-[var(--text-muted)]">
                  {t('dashboard.monthNet')}
                </p>
                {summaryQuery.isLoading || !summary ? (
                  <Skeleton className="mt-2 h-8 w-28" />
                ) : (
                  <MoneyText
                    paise={summary.monthNetPaise}
                    showSign
                    className="mt-1 text-2xl font-bold"
                  />
                )}
              </CardContent>
            </Card>
          </div>

          {/* Account Balance Chips */}
          {activeAccounts.length > 0 ? (
            <div className="space-y-2">
              <p className="text-xs font-medium text-[var(--text-muted)]">
                {t('dashboard.accountChipsTitle')}
              </p>
              <div className="flex flex-wrap gap-2">
                {activeAccounts.map((acc) => (
                  <Link
                    key={acc.accountId}
                    to={`${WEB_ROUTES.TRANSACTIONS}?accountId=${acc.accountId}`}
                    className="inline-flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs transition-colors hover:bg-[var(--surface-muted)]"
                  >
                    <span className="font-medium text-[var(--text-muted)]">{acc.name}</span>
                    <MoneyText paise={acc.currentBalancePaise} className="text-xs" />
                  </Link>
                ))}
              </div>
            </div>
          ) : null}

          {/* Date Range Filter for Charts */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {DATE_RANGE_PRESETS.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => {
                    setPreset(item);
                    if (item !== 'custom') {
                      setCustomRange(resolveDateRangePreset(item, fyStartMonth));
                    }
                  }}
                  className={cn(
                    'rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors',
                    preset === item
                      ? 'bg-[var(--accent)] text-[var(--accent-foreground)]'
                      : 'bg-[var(--surface)] border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)]',
                  )}
                >
                  {t(`datePresets.${item}`)}
                </button>
              ))}
            </div>

            {preset === 'custom' ? (
              <div className="flex items-center gap-2">
                <Input
                  type="date"
                  aria-label="From date"
                  containerClassName="w-38"
                  value={customRange.from}
                  onChange={(e) => setCustomRange((r) => ({ ...r, from: e.target.value }))}
                  className="h-8 text-xs"
                />
                <Input
                  type="date"
                  aria-label="To date"
                  containerClassName="w-38"
                  value={customRange.to}
                  onChange={(e) => setCustomRange((r) => ({ ...r, to: e.target.value }))}
                  className="h-8 text-xs"
                />
              </div>
            ) : null}
          </div>

          {/* Lazy-loaded Recharts */}
          <Suspense
            fallback={
              <div className="grid gap-5 lg:grid-cols-2">
                <Skeleton className="h-72 w-full rounded-2xl" />
                <Skeleton className="h-72 w-full rounded-2xl" />
              </div>
            }
          >
            {seriesQuery.isLoading || expenseQuery.isLoading || incomeQuery.isLoading ? (
              <div className="grid gap-5 lg:grid-cols-2">
                <Skeleton className="h-72 w-full rounded-2xl" />
                <Skeleton className="h-72 w-full rounded-2xl" />
              </div>
            ) : (
              <DashboardCharts
                series={seriesQuery.data ?? []}
                expenseByCategory={expenseQuery.data ?? []}
                incomeByKind={incomeQuery.data ?? []}
              />
            )}
          </Suspense>

          {/* Bottom Widgets: Recent Entries + Days Needing Attention */}
          <div className="grid gap-5 lg:grid-cols-2">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>{t('dashboard.recentEntriesTitle')}</CardTitle>
                <Link
                  to={WEB_ROUTES.TRANSACTIONS}
                  className="text-xs font-semibold text-[var(--accent)] hover:underline"
                >
                  {t('dashboard.viewAllEntries')}
                </Link>
              </CardHeader>
              <CardContent className="p-0">
                {recentQuery.isLoading ? (
                  <div className="space-y-2 p-5">
                    <Skeleton className="h-10 w-full" />
                    <Skeleton className="h-10 w-full" />
                  </div>
                ) : (recentQuery.data ?? []).length === 0 ? (
                  <p className="px-5 pb-5 text-sm text-[var(--text-muted)]">
                    {t('transactions.emptyTitle')}
                  </p>
                ) : (
                  <div className="divide-y divide-[var(--border)]">
                    {(recentQuery.data ?? []).map((entry) => (
                      <div
                        key={entry.id}
                        className="flex items-center justify-between gap-3 px-5 py-3"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="truncate text-sm font-medium">
                              {entry.transferGroupId
                                ? `${entry.accountName} (${t('transactions.transferBadge')})`
                                : (entry.categoryName ?? t('transactions.uncategorized'))}
                            </span>
                            <Badge variant="neutral">{entry.accountName}</Badge>
                          </div>
                          <p className="truncate text-xs text-[var(--text-muted)]">
                            {formatDisplayDate(entry.txnDate)}
                            {entry.note ? ` · ${entry.note}` : ''}
                          </p>
                        </div>
                        <MoneyText
                          paise={entry.amountPaise}
                          direction={entry.direction}
                          className="text-sm"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>{t('dailyBook.attentionTitle')}</CardTitle>
                <Link
                  to={WEB_ROUTES.DAILY_BOOK}
                  className="text-xs font-semibold text-[var(--accent)] hover:underline"
                >
                  {t('nav.dailyBook')}
                </Link>
              </CardHeader>
              <CardContent className="space-y-2">
                {attentionQuery.isLoading ? (
                  <Skeleton className="h-24 w-full rounded-xl" />
                ) : (attentionQuery.data ?? []).length === 0 ? (
                  <p className="text-sm text-[var(--text-muted)]">
                    {t('dailyBook.attentionEmpty')}
                  </p>
                ) : (
                  (attentionQuery.data ?? []).map((item) => (
                    <Link
                      key={`${item.summaryDate}-${item.accountId}`}
                      to={WEB_ROUTES.DAILY_BOOK}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] px-3 py-2.5 transition-colors hover:bg-[var(--surface-muted)]"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <AlertTriangle
                          className="h-4 w-4 shrink-0 text-[var(--warning)]"
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">
                            {formatDisplayDate(item.summaryDate)} · {item.accountName}
                          </p>
                          <p className="text-xs text-[var(--warning)]">
                            {item.issueType === 'variance'
                              ? t('dailyBook.attentionVariance', {
                                  amount: formatPaise(item.differencePaise ?? 0, {
                                    showSign: true,
                                  }),
                                })
                              : t('dailyBook.attentionUnclosed')}
                          </p>
                        </div>
                      </div>
                      <ChevronRight
                        className="h-4 w-4 shrink-0 text-[var(--text-muted)]"
                        aria-hidden="true"
                      />
                    </Link>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
