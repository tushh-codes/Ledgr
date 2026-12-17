import { TXN_DIRECTIONS, type ExportFormat, type TxnDirection } from '@ledgr/shared';
import {
  ArrowLeftRight,
  Ban,
  CalendarX2,
  Download,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { DateRangeFilter } from '@/components/shared/DateRangeFilter';
import { EmptyState } from '@/components/shared/EmptyState';
import { MoneyText } from '@/components/shared/MoneyText';
import { MultiSelectFilter, type MultiSelectOption } from '@/components/shared/MultiSelectFilter';
import { PageHeader } from '@/components/shared/PageHeader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { API_ROUTES, UI_LIMITS } from '@/config/constants';
import { useAccountBalances } from '@/features/accounts/api';
import { useCategories } from '@/features/categories/api';
import { usePartyBalances } from '@/features/parties/api';
import { usePermissions } from '@/features/workspace/usePermissions';
import { useWorkspace } from '@/features/workspace/workspace-context';
import { formatDisplayDate, getTodayKolkata, resolveDateRangePreset } from '@/lib/date';
import { downloadApiFile } from '@/lib/downloads';
import { formatPaise } from '@/lib/money';
import { cn } from '@/lib/utils';
import { BulkVoidDialog, DeleteByDateDialog } from './BatchVoidDialogs';
import { EditTransactionDialog } from './EditTransactionDialog';
import { TransferDialog } from './TransferDialog';
import { VoidTransactionDialog } from './VoidTransactionDialog';
import { useTransactionsInfinite } from './api';
import {
  buildTransactionSearchParams,
  computeFilteredTotals,
  getDefaultTransactionFilters,
  groupTransactionsByDate,
  parseTransactionFilters,
  type TransactionFilterState,
  type TransactionRecord,
} from './filters';
import { useQuickAdd } from './quick-add-context';

export function TransactionsPage() {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const { activeWorkspace, workspaceDetails } = useWorkspace();
  const { canAddTransaction, canEditTransaction, canVoidTransaction, canExportReports } =
    usePermissions();
  const { openQuickAdd } = useQuickAdd();

  const workspaceId = activeWorkspace?.workspaceId;
  const fyStartMonth = workspaceDetails?.fy_start_month ?? 4;

  const filters = useMemo(
    () => parseTransactionFilters(searchParams, fyStartMonth),
    [searchParams, fyStartMonth],
  );

  const [searchDraft, setSearchDraft] = useState(filters.search);
  const [transferOpen, setTransferOpen] = useState(false);
  const [editingTxn, setEditingTxn] = useState<TransactionRecord | null>(null);
  const [voidingTxn, setVoidingTxn] = useState<TransactionRecord | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [bulkVoidOpen, setBulkVoidOpen] = useState(false);
  const [deleteDateTarget, setDeleteDateTarget] = useState<string | null>(null);
  const [exportingFormat, setExportingFormat] = useState<ExportFormat | null>(null);

  const accountsQuery = useAccountBalances(workspaceId);
  const categoriesQuery = useCategories(workspaceId);
  const partiesQuery = usePartyBalances(workspaceId);
  const txnsQuery = useTransactionsInfinite(workspaceId, filters);

  function updateFilters(patch: Partial<TransactionFilterState>) {
    const next: TransactionFilterState = { ...filters, ...patch };
    if (patch.preset && patch.preset !== 'custom') {
      const resolved = resolveDateRangePreset(patch.preset, fyStartMonth);
      next.from = resolved.from;
      next.to = resolved.to;
    }
    setSearchParams(buildTransactionSearchParams(next), { replace: true });
  }

  // Debounce free-text search into URL query params.
  useEffect(() => {
    const handle = window.setTimeout(() => {
      if (searchDraft !== filters.search) {
        updateFilters({ search: searchDraft });
      }
    }, UI_LIMITS.SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(handle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchDraft]);

  const allItems = useMemo(
    () => txnsQuery.data?.pages.flatMap((page) => page.items) ?? [],
    [txnsQuery.data],
  );
  const activeLoadedItems = useMemo(
    () => allItems.filter((item) => item.status === 'active'),
    [allItems],
  );
  const selectedTransactions = useMemo(
    () => activeLoadedItems.filter((item) => selectedIds.has(item.id)),
    [activeLoadedItems, selectedIds],
  );
  const allLoadedSelected =
    activeLoadedItems.length > 0 && selectedTransactions.length === activeLoadedItems.length;
  const groupedDays = useMemo(() => groupTransactionsByDate(allItems), [allItems]);
  const summary = useMemo(() => computeFilteredTotals(allItems), [allItems]);

  function toggleSelectId(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  function toggleSelectDay(dayItems: readonly TransactionRecord[]) {
    const activeDayIds = dayItems.filter((item) => item.status === 'active').map((item) => item.id);
    if (activeDayIds.length === 0) return;

    const allDaySelected = activeDayIds.every((id) => selectedIds.has(id));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const id of activeDayIds) {
        if (allDaySelected) {
          next.delete(id);
        } else {
          next.add(id);
        }
      }
      return next;
    });
  }

  function toggleSelectAllShown() {
    if (allLoadedSelected) {
      setSelectedIds(new Set());
      return;
    }
    setSelectedIds(new Set(activeLoadedItems.map((item) => item.id)));
  }

  async function handleExport(format: ExportFormat) {
    if (!workspaceId) {
      return;
    }
    setExportingFormat(format);
    try {
      const qs = new URLSearchParams({ format });
      if (filters.from) qs.set('from', filters.from);
      if (filters.to) qs.set('to', filters.to);
      if (filters.accountId) qs.set('accountId', filters.accountId);
      if (filters.categoryIds.length > 0) qs.set('categoryIds', filters.categoryIds.join(','));
      if (filters.direction) qs.set('direction', filters.direction);
      if (filters.includeVoided) qs.set('includeVoided', 'true');

      await downloadApiFile(
        `${API_ROUTES.EXPORTS_TRANSACTIONS(workspaceId)}?${qs.toString()}`,
        `ledgr-transactions-${filters.from}_to_${filters.to}.${format}`,
      );
      toast.success(t('exports.successToast'));
    } catch {
      toast.error(t('exports.errorToast'));
    } finally {
      setExportingFormat(null);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={t('pages.transactions.title')}
        subtitle={t('pages.transactions.subtitle')}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {canExportReports ? (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={exportingFormat !== null}
                  onClick={() => void handleExport('xlsx')}
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {exportingFormat === 'xlsx'
                      ? t('exports.downloading')
                      : t('exports.exportXlsx')}
                  </span>
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={exportingFormat !== null}
                  onClick={() => void handleExport('pdf')}
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {exportingFormat === 'pdf' ? t('exports.downloading') : t('exports.exportPdf')}
                  </span>
                </Button>
              </>
            ) : null}

            {canVoidTransaction ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  setDeleteDateTarget(
                    filters.preset === 'single_day' ? filters.from : getTodayKolkata(),
                  )
                }
              >
                <CalendarX2 className="h-4 w-4 text-[var(--out)]" aria-hidden="true" />
                <span>{t('transactions.deleteByDateButton')}</span>
              </Button>
            ) : null}

            {canAddTransaction ? (
              <>
                <Button variant="secondary" size="sm" onClick={() => setTransferOpen(true)}>
                  <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
                  <span>{t('transactions.transferButton')}</span>
                </Button>
                <Button size="sm" onClick={openQuickAdd}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>{t('common.addEntry')}</span>
                </Button>
              </>
            ) : null}
          </div>
        }
      />

      {/* Filter Bar */}
      <Card>
        <CardContent className="space-y-3 p-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
            <DateRangeFilter
              preset={filters.preset}
              from={filters.from}
              to={filters.to}
              fyStartMonth={fyStartMonth}
              onChange={(next) => updateFilters(next)}
            />

            <div className="flex flex-wrap items-center gap-4 pt-1">
              {canVoidTransaction && activeLoadedItems.length > 0 ? (
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[var(--text-muted)] select-none">
                  <input
                    type="checkbox"
                    checked={allLoadedSelected}
                    onChange={toggleSelectAllShown}
                    className="h-4 w-4 rounded border-[var(--border)] accent-[var(--accent)]"
                  />
                  <span>{t('transactions.selectAllShown')}</span>
                </label>
              ) : null}

              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[var(--text-muted)] select-none">
                <input
                  type="checkbox"
                  checked={filters.includeVoided}
                  onChange={(e) => updateFilters({ includeVoided: e.target.checked })}
                  className="h-4 w-4 rounded border-[var(--border)] accent-[var(--accent)]"
                />
                <span>{t('transactions.showVoided')}</span>
              </label>

              {filters.accountId ||
              filters.categoryIds.length > 0 ||
              filters.partyId ||
              filters.direction ||
              filters.search ||
              filters.includeVoided ||
              filters.preset !== 'this_month' ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearchDraft('');
                    setSelectedIds(new Set());
                    setSearchParams(
                      buildTransactionSearchParams(getDefaultTransactionFilters(fyStartMonth)),
                      { replace: true },
                    );
                  }}
                  className="text-xs font-medium text-[var(--accent)] hover:underline"
                >
                  {t('transactions.clearFilters')}
                </button>
              ) : null}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-12">
            <div className="relative lg:col-span-4">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
                aria-hidden="true"
              />
              <Input
                value={searchDraft}
                onChange={(e) => setSearchDraft(e.target.value)}
                placeholder={t('transactions.searchPlaceholder')}
                aria-label={t('transactions.searchPlaceholder')}
                className="pl-9"
              />
            </div>

            <Select
              containerClassName="lg:col-span-2"
              aria-label={t('transactions.accountLabel')}
              value={filters.accountId}
              onChange={(e) => updateFilters({ accountId: e.target.value })}
            >
              <option value="">{`${t('transactions.accountLabel')}: ${t('common.all')}`}</option>
              {(accountsQuery.data ?? []).map((acc) => (
                <option key={acc.accountId} value={acc.accountId}>
                  {acc.name}
                </option>
              ))}
            </Select>

            <MultiSelectFilter
              containerClassName="lg:col-span-2"
              label={t('transactions.categoryLabel')}
              allLabel={t('common.all')}
              selectedSummaryLabel={t('transactions.categoryMultiSelected', {
                count: filters.categoryIds.length,
              })}
              options={(categoriesQuery.data ?? []).map((cat): MultiSelectOption => ({
                value: cat.id,
                label: cat.name,
                badgeText: t(`categories.${cat.kind}Tab`),
                badgeVariant: cat.kind === 'income' ? 'in' : 'out',
              }))}
              selectedValues={filters.categoryIds}
              onChange={(nextCategoryIds) => updateFilters({ categoryIds: nextCategoryIds })}
              searchPlaceholder={t('transactions.filterCategoriesPlaceholder')}
              selectAllLabel={t('transactions.selectAllCategories')}
              clearLabel={t('transactions.clearCategories')}
              emptyLabel={t('transactions.noMatchingCategories')}
            />

            <Select
              containerClassName="lg:col-span-2"
              aria-label={t('parties.filterLabel')}
              value={filters.partyId}
              onChange={(e) => updateFilters({ partyId: e.target.value })}
            >
              <option value="">{`${t('parties.filterLabel')}: ${t('common.all')}`}</option>
              {(partiesQuery.data ?? []).map((party) => (
                <option key={party.partyId} value={party.partyId}>
                  {party.name}
                </option>
              ))}
            </Select>

            <Select
              containerClassName="lg:col-span-2"
              aria-label={t('transactions.directionLabel')}
              value={filters.direction}
              onChange={(e) => updateFilters({ direction: e.target.value as '' | TxnDirection })}
            >
              <option value="">{`${t('transactions.directionLabel')}: ${t('common.all')}`}</option>
              {TXN_DIRECTIONS.map((dir) => (
                <option key={dir} value={dir}>
                  {dir === 'in' ? t('transactions.moneyIn') : t('transactions.moneyOut')}
                </option>
              ))}
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Summary Bar */}
      <div className="grid gap-3 sm:grid-cols-3">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-[var(--text-muted)]">{t('transactions.summaryIn')}</p>
            <MoneyText paise={summary.totalInPaise} direction="in" className="mt-1 text-lg" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-[var(--text-muted)]">{t('transactions.summaryOut')}</p>
            <MoneyText paise={summary.totalOutPaise} direction="out" className="mt-1 text-lg" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-[var(--text-muted)]">{t('transactions.summaryNet')}</p>
              <span className="text-[11px] text-[var(--text-muted)]">
                {t('transactions.summaryNote')}
              </span>
            </div>
            <MoneyText paise={summary.netPaise} showSign className="mt-1 text-lg" />
          </CardContent>
        </Card>
      </div>

      {/* Bulk Selection Action Bar */}
      {canVoidTransaction && selectedTransactions.length > 0 ? (
        <div
          role="region"
          aria-label="Bulk selection actions"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--accent)]/40 bg-[var(--surface)] px-4 py-3 shadow-sm"
        >
          <div className="flex items-center gap-3">
            <span className="text-sm font-semibold text-[var(--text)]">
              {t('transactions.selectedCount', { count: selectedTransactions.length })}
            </span>
            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              className="text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text)] hover:underline"
            >
              {t('transactions.clearSelection')}
            </button>
          </div>

          <Button variant="danger" size="sm" onClick={() => setBulkVoidOpen(true)}>
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {t('transactions.bulkDeleteButton', { count: selectedTransactions.length })}
            </span>
          </Button>
        </div>
      ) : null}

      {/* Date-grouped Transaction List */}
      {txnsQuery.isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: UI_LIMITS.SKELETON_ROWS_DEFAULT }).map((_, idx) => (
            <Skeleton key={idx} className="h-16 w-full rounded-2xl" />
          ))}
        </div>
      ) : txnsQuery.isError ? (
        <EmptyState
          icon={ArrowLeftRight}
          title={t('transactions.loadError')}
          description={t('transactions.emptyDescription')}
          action={
            <Button variant="outline" onClick={() => void txnsQuery.refetch()}>
              {t('common.retry')}
            </Button>
          }
        />
      ) : groupedDays.length === 0 ? (
        <EmptyState
          icon={ArrowLeftRight}
          title={t('transactions.emptyTitle')}
          description={t('transactions.emptyDescription')}
          action={
            canAddTransaction ? (
              <Button onClick={openQuickAdd}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>{t('common.addEntry')}</span>
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-4">
          {groupedDays.map((group) => {
            const activeDayItems = group.items.filter((item) => item.status === 'active');
            const allDaySelected =
              activeDayItems.length > 0 && activeDayItems.every((item) => selectedIds.has(item.id));
            return (
              <Card key={group.date}>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--surface-muted)]/60 px-4 py-2.5">
                  <div className="flex items-center gap-2.5">
                    {canVoidTransaction && activeDayItems.length > 0 ? (
                      <input
                        type="checkbox"
                        checked={allDaySelected}
                        onChange={() => toggleSelectDay(group.items)}
                        aria-label={t('transactions.selectDay', {
                          date: formatDisplayDate(group.date),
                        })}
                        className="h-4 w-4 rounded border-[var(--border)] accent-[var(--accent)]"
                      />
                    ) : null}
                    <h2 className="text-sm font-semibold text-[var(--text)]">
                      {formatDisplayDate(group.date, 'EEE, dd MMM yyyy')}
                    </h2>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs tabular-nums">
                    <span className="text-[var(--in)]">+{formatPaise(group.inPaise)}</span>
                    <span className="text-[var(--out)]">-{formatPaise(group.outPaise)}</span>
                    <span className="font-semibold text-[var(--text)]">
                      {t('transactions.dailyNet')}:{' '}
                      {formatPaise(group.netPaise, { showSign: true })}
                    </span>
                    {canVoidTransaction && activeDayItems.length > 0 ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setDeleteDateTarget(group.date)}
                        className="h-7 gap-1 px-2 text-xs text-[var(--out)] hover:bg-[var(--out-bg)] hover:text-[var(--out)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{t('transactions.deleteDayShort')}</span>
                      </Button>
                    ) : null}
                  </div>
                </div>

                <div className="divide-y divide-[var(--border)]">
                  {group.items.map((item) => {
                    const isVoid = item.status === 'void';
                    const isTransfer = item.transferGroupId !== null;
                    const isSelected = selectedIds.has(item.id);
                    return (
                      <div
                        key={item.id}
                        className={cn(
                          'flex flex-wrap items-center justify-between gap-3 px-4 py-3 transition-colors',
                          isSelected && 'bg-[var(--accent)]/5',
                          isVoid && 'opacity-55',
                        )}
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-3">
                          {canVoidTransaction ? (
                            <input
                              type="checkbox"
                              disabled={isVoid}
                              checked={isSelected}
                              onChange={() => toggleSelectId(item.id)}
                              aria-label={`${item.categoryName ?? t('transactions.uncategorized')} ${formatPaise(item.amountPaise)}`}
                              className="h-4 w-4 shrink-0 rounded border-[var(--border)] accent-[var(--accent)] disabled:opacity-30"
                            />
                          ) : null}

                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className={cn('text-sm font-medium', isVoid && 'line-through')}>
                                {isTransfer
                                  ? `${item.accountName} (${t('transactions.transferBadge')})`
                                  : (item.categoryName ?? t('transactions.uncategorized'))}
                              </span>
                              <Badge variant="neutral">{item.accountName}</Badge>
                              {item.partyName ? (
                                <Badge variant="neutral">{item.partyName}</Badge>
                              ) : null}
                              {isTransfer ? (
                                <Badge variant="accent">{t('transactions.transferBadge')}</Badge>
                              ) : null}
                              {isVoid ? (
                                <Badge variant="warning" title={item.voidReason ?? undefined}>
                                  {t('transactions.voidBadge')}
                                </Badge>
                              ) : null}
                            </div>

                            {item.note || (isVoid && item.voidReason) ? (
                              <p className="truncate text-xs text-[var(--text-muted)]">
                                {item.note}
                                {isVoid && item.voidReason
                                  ? `${item.note ? ' · ' : ''}${item.voidReason}`
                                  : ''}
                              </p>
                            ) : null}
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          <MoneyText
                            paise={item.amountPaise}
                            direction={item.direction}
                            className={cn('text-sm', isVoid && 'line-through')}
                          />

                          {!isVoid && (canEditTransaction || canVoidTransaction) ? (
                            <div className="flex items-center gap-1">
                              {canEditTransaction && !isTransfer ? (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => setEditingTxn(item)}
                                  aria-label={t('common.edit')}
                                >
                                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                </Button>
                              ) : null}
                              {canVoidTransaction ? (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => setVoidingTxn(item)}
                                  aria-label={t('transactions.voidConfirmButton')}
                                >
                                  <Ban
                                    className="h-3.5 w-3.5 text-[var(--out)]"
                                    aria-hidden="true"
                                  />
                                </Button>
                              ) : null}
                            </div>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </Card>
            );
          })}

          {txnsQuery.hasNextPage ? (
            <div className="flex justify-center pt-2">
              <Button
                variant="outline"
                disabled={txnsQuery.isFetchingNextPage}
                onClick={() => void txnsQuery.fetchNextPage()}
              >
                {txnsQuery.isFetchingNextPage
                  ? t('transactions.loadingMore')
                  : t('transactions.loadMore')}
              </Button>
            </div>
          ) : null}
        </div>
      )}

      <TransferDialog open={transferOpen} onOpenChange={setTransferOpen} />
      <EditTransactionDialog
        transaction={editingTxn}
        onOpenChange={(open) => {
          if (!open) setEditingTxn(null);
        }}
      />
      <VoidTransactionDialog
        transaction={voidingTxn}
        onOpenChange={(open) => {
          if (!open) setVoidingTxn(null);
        }}
      />
      <BulkVoidDialog
        open={bulkVoidOpen}
        selectedTransactions={selectedTransactions}
        accounts={accountsQuery.data ?? []}
        onOpenChange={setBulkVoidOpen}
        onSuccess={() => setSelectedIds(new Set())}
      />
      <DeleteByDateDialog
        open={Boolean(deleteDateTarget)}
        initialDate={deleteDateTarget ?? getTodayKolkata()}
        initialAccountId={filters.accountId}
        accounts={accountsQuery.data ?? []}
        onOpenChange={(open) => {
          if (!open) setDeleteDateTarget(null);
        }}
        onSuccess={() => setSelectedIds(new Set())}
      />
    </div>
  );
}
