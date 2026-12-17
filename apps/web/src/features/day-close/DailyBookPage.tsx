import { useSearchParams } from 'react-router-dom';
import { CloseDaySchema, ReopenDaySchema, type ExportFormat } from '@ledgr/shared';
import {
  AlertTriangle,
  BookOpenCheck,
  Calculator,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Download,
  Lock,
  Plus,
  Unlock,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { AmountInput } from '@/components/shared/AmountInput';
import { EmptyState } from '@/components/shared/EmptyState';
import { MoneyText } from '@/components/shared/MoneyText';
import { PageHeader } from '@/components/shared/PageHeader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  API_ROUTES,
  CURRENCY_SYMBOL,
  INR_DENOMINATIONS,
  PAISE_PER_RUPEE,
  UI_LIMITS,
} from '@/config/constants';
import { useAccountBalances } from '@/features/accounts/api';
import { useQuickAdd } from '@/features/transactions/quick-add-context';
import { usePermissions } from '@/features/workspace/usePermissions';
import { useWorkspace } from '@/features/workspace/workspace-context';
import { formatDisplayDate, getTodayKolkata, shiftIsoDate } from '@/lib/date';
import { downloadApiFile } from '@/lib/downloads';
import { formatPaise } from '@/lib/money';
import { cn } from '@/lib/utils';
import {
  computeCountedDifference,
  extractDayCloseErrorMessage,
  getDefaultCountedPaise,
  useCloseDay,
  useDailyBook,
  useDaysNeedingAttention,
  useReopenDay,
  type DailyBookAccountSummary,
} from './api';

export function DailyBookPage() {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const { activeWorkspace } = useWorkspace();
  const { role, canAddTransaction, canCloseDay, canReopenDay, canExportReports } = usePermissions();
  const { openQuickAdd } = useQuickAdd();
  const workspaceId = activeWorkspace?.workspaceId;

  const today = getTodayKolkata();
  const paramDate = searchParams.get('date');
  const selectedDate = paramDate && /^\d{4}-\d{2}-\d{2}$/.test(paramDate) ? paramDate : today;

  function setSelectedDate(next: string | ((prev: string) => string)) {
    const resolvedDate = typeof next === 'function' ? next(selectedDate) : next;
    const nextParams = new URLSearchParams(searchParams);
    if (resolvedDate === today) {
      nextParams.delete('date');
    } else {
      nextParams.set('date', resolvedDate);
    }
    setSearchParams(nextParams, { replace: true });
  }

  const [expandedLockFor, setExpandedLockFor] = useState<string | null>(null);
  const [countedDrafts, setCountedDrafts] = useState<Record<string, number | null>>({});
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [denomOpenFor, setDenomOpenFor] = useState<string | null>(null);
  const [denomCounts, setDenomCounts] = useState<Record<string, Record<number, number>>>({});
  const [calcApplySeq, setCalcApplySeq] = useState(0);
  const [reopeningRow, setReopeningRow] = useState<DailyBookAccountSummary | null>(null);
  const [reopenReason, setReopenReason] = useState('');
  const [reopenError, setReopenError] = useState<string | null>(null);
  const [exportingFormat, setExportingFormat] = useState<ExportFormat | null>(null);

  const accountsQuery = useAccountBalances(workspaceId);
  const accounts = accountsQuery.data ?? [];
  const dailyQuery = useDailyBook(workspaceId, selectedDate, accounts);
  const attentionQuery = useDaysNeedingAttention(workspaceId);
  const closeMutation = useCloseDay(workspaceId);
  const reopenMutation = useReopenDay(workspaceId);

  const accountRows = dailyQuery.data?.accountRows ?? [];
  const entries = dailyQuery.data?.entries ?? [];
  const closedAccounts = accountRows.filter((row) => row.closing?.is_closed);
  const totals = accountRows.reduce(
    (acc, row) => ({
      openingPaise: acc.openingPaise + row.openingPaise,
      inPaise: acc.inPaise + row.inPaise,
      outPaise: acc.outPaise + row.outPaise,
      expectedPaise: acc.expectedPaise + row.expectedClosingPaise,
    }),
    { openingPaise: 0, inPaise: 0, outPaise: 0, expectedPaise: 0 },
  );

  async function handleCloseDay(row: DailyBookAccountSummary) {
    const key = `${row.accountId}:${selectedDate}`;
    const draftCounted = countedDrafts[key];
    const countedPaise =
      draftCounted === undefined ? getDefaultCountedPaise(row.expectedClosingPaise) : draftCounted;
    if (countedPaise === null) {
      toast.error(t('dailyBook.validation.countedRequired'));
      return;
    }

    const note = noteDrafts[key] ?? '';

    const parsed = CloseDaySchema.safeParse({
      accountId: row.accountId,
      closingDate: selectedDate,
      countedPaise,
      note,
    });

    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message;
      toast.error(msg ? (msg.startsWith('dailyBook.') ? t(msg) : msg) : t('dailyBook.saveError'));
      return;
    }

    try {
      await closeMutation.mutateAsync(parsed.data);
      toast.success(t('dailyBook.closedToast'));
    } catch (error) {
      toast.error(extractDayCloseErrorMessage(error, t('dailyBook.saveError')));
    }
  }

  async function handleReopenSubmit(event: FormEvent) {
    event.preventDefault();
    if (!reopeningRow?.closing) {
      return;
    }
    setReopenError(null);

    const parsed = ReopenDaySchema.safeParse({ reason: reopenReason });
    if (!parsed.success) {
      setReopenError(t('dailyBook.validation.reopenReasonRequired'));
      return;
    }

    try {
      await reopenMutation.mutateAsync({
        closingId: reopeningRow.closing.id,
        reason: parsed.data.reason,
      });
      toast.success(t('dailyBook.reopenToast'));
      setReopenReason('');
      setReopeningRow(null);
    } catch (error) {
      setReopenError(extractDayCloseErrorMessage(error, t('dailyBook.saveError')));
    }
  }

  async function handleExportDayBook(format: ExportFormat) {
    if (!workspaceId) {
      return;
    }
    setExportingFormat(format);
    try {
      const qs = new URLSearchParams({ format, date: selectedDate });
      await downloadApiFile(
        `${API_ROUTES.REPORTS_DAY_BOOK(workspaceId)}?${qs.toString()}`,
        `ledgr-day-book-${selectedDate}.${format}`,
      );
      toast.success(t('exports.successToast'));
    } catch {
      toast.error(t('exports.errorToast'));
    } finally {
      setExportingFormat(null);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('pages.dailyBook.title')}
        subtitle={t('pages.dailyBook.subtitle')}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setSelectedDate((d) => shiftIsoDate(d, -1))}
                aria-label={t('dailyBook.prevDay')}
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </Button>
              <Input
                type="date"
                containerClassName="w-40"
                value={selectedDate}
                onChange={(e) => {
                  if (e.target.value) setSelectedDate(e.target.value);
                }}
                aria-label={t('common.date')}
                className="h-8 border-0 bg-transparent px-2 text-sm font-medium"
              />
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setSelectedDate((d) => shiftIsoDate(d, 1))}
                aria-label={t('dailyBook.nextDay')}
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </Button>
              {selectedDate !== today ? (
                <Button variant="ghost" size="sm" onClick={() => setSelectedDate(today)}>
                  {t('datePresets.today')}
                </Button>
              ) : null}
            </div>

            {canExportReports ? (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={exportingFormat !== null}
                  onClick={() => void handleExportDayBook('xlsx')}
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>{t('exports.dayBookXlsx')}</span>
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={exportingFormat !== null}
                  onClick={() => void handleExportDayBook('pdf')}
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>{t('exports.dayBookPdf')}</span>
                </Button>
              </>
            ) : null}
          </div>
        }
      />

      {role === 'staff' && closedAccounts.length > 0 ? (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-2xl border border-[var(--warning)]/30 bg-[var(--warning-bg)] px-4 py-3 text-sm"
        >
          <Lock className="h-4 w-4 shrink-0 text-[var(--warning)]" aria-hidden="true" />
          <span>
            {t('dailyBook.staffLockedBanner', {
              account: closedAccounts.map((a) => a.accountName).join(', '),
            })}
          </span>
        </div>
      ) : null}

      {accountRows.length > 0 ? (
        <Card className="border-[var(--accent)]/30 bg-gradient-to-br from-[var(--surface)] to-[var(--surface-muted)]/60">
          <CardContent className="space-y-5 p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1">
                <p className="text-xs font-semibold tracking-wide text-[var(--accent)] uppercase">
                  {t('dailyBook.heroMoneyWithYou')}
                </p>
                <MoneyText
                  paise={totals.expectedPaise}
                  className="text-3xl font-bold tracking-tight sm:text-4xl"
                />
                <p className="text-xs text-[var(--text-muted)]">
                  {t('dailyBook.heroSubtitle', { date: formatDisplayDate(selectedDate) })}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {canAddTransaction ? (
                  <Button size="sm" onClick={openQuickAdd}>
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>{t('dailyBook.addEntryForDay')}</span>
                  </Button>
                ) : null}
                <Badge variant={closedAccounts.length === accountRows.length ? 'in' : 'neutral'}>
                  {t('dailyBook.accountsClosedCount', {
                    closed: closedAccounts.length,
                    total: accountRows.length,
                  })}
                </Badge>
              </div>
            </div>

            <div className="grid gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:grid-cols-4">
              <div>
                <p className="text-xs text-[var(--text-muted)]">{t('dailyBook.startedWith')}</p>
                <MoneyText paise={totals.openingPaise} className="mt-1 text-base font-bold" />
              </div>
              <div>
                <p className="text-xs text-[var(--text-muted)]">{t('dailyBook.cameIn')}</p>
                <MoneyText
                  paise={totals.inPaise}
                  direction="in"
                  className="mt-1 text-base font-bold"
                />
              </div>
              <div>
                <p className="text-xs text-[var(--text-muted)]">{t('dailyBook.wentOut')}</p>
                <MoneyText
                  paise={totals.outPaise}
                  direction="out"
                  className="mt-1 text-base font-bold"
                />
              </div>
              <div className="border-t border-[var(--border)] pt-2 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-4">
                <p className="text-xs font-medium text-[var(--text-muted)]">
                  {t('dailyBook.closingAtDayEnd')}
                </p>
                <MoneyText
                  paise={totals.expectedPaise}
                  className="mt-1 text-base font-bold text-[var(--accent)]"
                />
              </div>
            </div>
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Per-Account Reconciliation Cards */}
        <div className="space-y-4 lg:col-span-2">
          {accountsQuery.isLoading || dailyQuery.isLoading ? (
            <div className="space-y-3">
              {Array.from({ length: UI_LIMITS.SKELETON_ROWS_DEFAULT - 2 }).map((_, idx) => (
                <Skeleton key={idx} className="h-48 w-full rounded-2xl" />
              ))}
            </div>
          ) : dailyQuery.isError ? (
            <EmptyState
              icon={BookOpenCheck}
              title={t('dailyBook.loadError')}
              description={t('dailyBook.emptyDayDescription')}
              action={
                <Button variant="outline" onClick={() => void dailyQuery.refetch()}>
                  {t('common.retry')}
                </Button>
              }
            />
          ) : (
            accountRows.map((row) => {
              const isClosed = Boolean(row.closing?.is_closed);
              const isExpanded = expandedLockFor === row.accountId;
              const draftKey = `${row.accountId}:${selectedDate}`;
              const draftCounted = countedDrafts[draftKey];
              const countedValue = isClosed
                ? (row.closing?.counted_paise ?? 0)
                : draftCounted === undefined
                  ? getDefaultCountedPaise(row.expectedClosingPaise)
                  : draftCounted;
              const difference = isClosed
                ? (row.closing?.difference_paise ?? 0)
                : computeCountedDifference(countedValue, row.expectedClosingPaise);
              const isBalanced = difference === 0;

              return (
                <Card key={row.accountId}>
                  <CardHeader className="flex flex-row items-center justify-between gap-3 pb-2">
                    <div className="flex items-center gap-2">
                      <CardTitle>{row.accountName}</CardTitle>
                      <Badge variant="neutral">{t(`accounts.kinds.${row.accountKind}`)}</Badge>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <MoneyText
                        paise={row.expectedClosingPaise}
                        className="text-base font-bold text-[var(--text)] sm:text-lg"
                      />
                      <Badge variant={isClosed ? 'accent' : 'neutral'}>
                        {isClosed ? (
                          <Lock className="h-3 w-3" aria-hidden="true" />
                        ) : (
                          <Unlock className="h-3 w-3" aria-hidden="true" />
                        )}
                        <span>
                          {isClosed ? t('dailyBook.closedBadge') : t('dailyBook.openBadge')}
                        </span>
                      </Badge>
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-3">
                    <div className="grid grid-cols-3 gap-3 rounded-xl bg-[var(--surface-muted)]/60 p-3">
                      <div>
                        <p className="text-[11px] text-[var(--text-muted)]">
                          {t('dailyBook.startedWith')}
                        </p>
                        <MoneyText paise={row.openingPaise} className="text-sm" />
                      </div>
                      <div>
                        <p className="text-[11px] text-[var(--text-muted)]">
                          {t('dailyBook.cameIn')}
                        </p>
                        <MoneyText paise={row.inPaise} direction="in" className="text-sm" />
                      </div>
                      <div>
                        <p className="text-[11px] text-[var(--text-muted)]">
                          {t('dailyBook.wentOut')}
                        </p>
                        <MoneyText paise={row.outPaise} direction="out" className="text-sm" />
                      </div>
                    </div>

                    {isClosed && row.closing ? (
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] p-3.5">
                        <div className="space-y-1">
                          <p className="text-xs text-[var(--text-muted)]">
                            {t('dailyBook.countedLabel')}:{' '}
                            <span className="font-semibold text-[var(--text)] tabular-nums">
                              {formatPaise(row.closing.counted_paise)}
                            </span>
                          </p>
                          <div className="flex items-center gap-1.5 text-xs font-semibold">
                            {isBalanced ? (
                              <span className="inline-flex items-center gap-1 text-[var(--in)]">
                                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                                {t('dailyBook.balanced')}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[var(--warning)]">
                                <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                                {difference < 0
                                  ? t('dailyBook.shortage', {
                                      amount: formatPaise(Math.abs(difference)),
                                    })
                                  : t('dailyBook.excess', { amount: formatPaise(difference) })}
                              </span>
                            )}
                          </div>
                          {row.closing.note ? (
                            <p className="text-xs text-[var(--text-muted)]">{row.closing.note}</p>
                          ) : null}
                        </div>

                        {canReopenDay ? (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setReopeningRow(row);
                              setReopenReason('');
                              setReopenError(null);
                            }}
                          >
                            <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{t('dailyBook.reopenButton')}</span>
                          </Button>
                        ) : null}
                      </div>
                    ) : canCloseDay ? (
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs text-[var(--text-muted)]">
                            {t('dailyBook.closingAtDayEnd')}:{' '}
                            <strong className="text-[var(--text)] tabular-nums">
                              {formatPaise(row.expectedClosingPaise)}
                            </strong>
                          </span>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              setExpandedLockFor((prev) =>
                                prev === row.accountId ? null : row.accountId,
                              )
                            }
                          >
                            {isExpanded ? (
                              <>
                                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>{t('dailyBook.hideCheckPanel')}</span>
                              </>
                            ) : (
                              <>
                                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>{t('dailyBook.verifyAndLockButton')}</span>
                              </>
                            )}
                          </Button>
                        </div>

                        {isExpanded ? (
                          <div className="space-y-3 rounded-xl border border-[var(--border)] p-3.5">
                            {row.expectedClosingPaise < 0 ? (
                              <div className="flex items-start gap-2 rounded-xl border border-[var(--warning)]/30 bg-[var(--warning-bg)] px-3 py-2 text-xs text-[var(--warning)]">
                                <AlertTriangle
                                  className="mt-0.5 h-3.5 w-3.5 shrink-0"
                                  aria-hidden="true"
                                />
                                <span>
                                  {t('dailyBook.negativeExpectedNotice', {
                                    expected: formatPaise(row.expectedClosingPaise),
                                  })}
                                </span>
                              </div>
                            ) : null}

                            <div className="grid gap-3 sm:grid-cols-2">
                              <div className="space-y-1.5">
                                <AmountInput
                                  key={`${row.accountId}-${selectedDate}-${calcApplySeq}`}
                                  label={
                                    row.accountKind === 'cash'
                                      ? t('dailyBook.countedCashLabel')
                                      : t('dailyBook.countedDigitalLabel')
                                  }
                                  valuePaise={countedValue}
                                  onPaiseChange={(paise) =>
                                    setCountedDrafts((prev) => ({
                                      ...prev,
                                      [draftKey]: paise,
                                    }))
                                  }
                                />
                                {row.accountKind !== 'cash' ? (
                                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
                                    <span>{t('dailyBook.digitalBalanceHint')}</span>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setCountedDrafts((prev) => ({
                                          ...prev,
                                          [draftKey]: getDefaultCountedPaise(
                                            row.expectedClosingPaise,
                                          ),
                                        }));
                                        setCalcApplySeq((s) => s + 1);
                                      }}
                                      className="font-medium text-[var(--accent)] hover:underline"
                                    >
                                      {t('dailyBook.useExpectedButton')}
                                    </button>
                                  </div>
                                ) : null}
                              </div>

                              <div className="space-y-1.5">
                                <label
                                  htmlFor={`close-note-${row.accountId}`}
                                  className="block text-sm font-medium"
                                >
                                  {t('transactions.noteLabel')}
                                </label>
                                <Input
                                  id={`close-note-${row.accountId}`}
                                  value={noteDrafts[draftKey] ?? ''}
                                  onChange={(e) =>
                                    setNoteDrafts((prev) => ({
                                      ...prev,
                                      [draftKey]: e.target.value,
                                    }))
                                  }
                                  placeholder={t('transactions.notePlaceholder')}
                                />
                              </div>
                            </div>

                            {row.accountKind === 'cash' ? (
                              <div className="space-y-2">
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() =>
                                    setDenomOpenFor((prev) =>
                                      prev === row.accountId ? null : row.accountId,
                                    )
                                  }
                                >
                                  <Calculator className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>{t('dailyBook.countNotesButton')}</span>
                                </Button>

                                {denomOpenFor === row.accountId
                                  ? (() => {
                                      const counts = denomCounts[row.accountId] ?? {};
                                      const calcPaise = INR_DENOMINATIONS.reduce(
                                        (sum, noteVal) =>
                                          sum + (counts[noteVal] ?? 0) * noteVal * PAISE_PER_RUPEE,
                                        0,
                                      );
                                      return (
                                        <div className="space-y-3 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/50 p-3">
                                          <p className="text-xs font-semibold text-[var(--text)]">
                                            {t('dailyBook.cashCalculatorTitle')}
                                          </p>
                                          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                                            {INR_DENOMINATIONS.map((denom) => (
                                              <label
                                                key={denom}
                                                className="flex items-center justify-between gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-xs"
                                              >
                                                <span className="font-semibold tabular-nums">
                                                  {`${CURRENCY_SYMBOL}${denom}`}
                                                </span>
                                                <input
                                                  type="number"
                                                  min={0}
                                                  inputMode="numeric"
                                                  value={counts[denom] ?? ''}
                                                  onChange={(e) => {
                                                    const qty = Math.max(
                                                      0,
                                                      Math.floor(Number(e.target.value) || 0),
                                                    );
                                                    setDenomCounts((prev) => ({
                                                      ...prev,
                                                      [row.accountId]: {
                                                        ...(prev[row.accountId] ?? {}),
                                                        [denom]: qty,
                                                      },
                                                    }));
                                                  }}
                                                  className="w-12 bg-transparent text-right tabular-nums focus:outline-none"
                                                  aria-label={`${CURRENCY_SYMBOL}${denom} notes`}
                                                />
                                              </label>
                                            ))}
                                          </div>
                                          <div className="flex items-center justify-end gap-2">
                                            <Button
                                              size="sm"
                                              variant="secondary"
                                              onClick={() => {
                                                setCountedDrafts((prev) => ({
                                                  ...prev,
                                                  [draftKey]: calcPaise,
                                                }));
                                                setCalcApplySeq((s) => s + 1);
                                                setDenomOpenFor(null);
                                              }}
                                            >
                                              {t('dailyBook.applyCount', {
                                                amount: formatPaise(calcPaise),
                                              })}
                                            </Button>
                                          </div>
                                        </div>
                                      );
                                    })()
                                  : null}
                              </div>
                            ) : null}

                            <div className="flex flex-wrap items-center justify-between gap-3">
                              <div className="inline-flex items-center gap-1.5 text-sm font-semibold">
                                {isBalanced ? (
                                  <span className="inline-flex items-center gap-1 text-[var(--in)]">
                                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                                    {t('dailyBook.balanced')}
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 text-[var(--warning)]">
                                    <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                                    {difference < 0
                                      ? t('dailyBook.shortage', {
                                          amount: formatPaise(Math.abs(difference)),
                                        })
                                      : t('dailyBook.excess', { amount: formatPaise(difference) })}
                                  </span>
                                )}
                              </div>

                              <Button
                                size="sm"
                                disabled={closeMutation.isPending}
                                onClick={() => void handleCloseDay(row)}
                              >
                                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>
                                  {closeMutation.isPending
                                    ? t('dailyBook.closingDay')
                                    : t('dailyBook.closeDayButton')}
                                </span>
                              </Button>
                            </div>
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                  </CardContent>
                </Card>
              );
            })
          )}

          {/* Day's Entries */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-3">
              <CardTitle>
                {t('dailyBook.entriesForDay', { date: formatDisplayDate(selectedDate) })}
              </CardTitle>
              <Badge variant="neutral">
                {t('dailyBook.dayTotalEntries', { count: entries.length })}
              </Badge>
            </CardHeader>
            <CardContent className="p-0">
              {entries.length === 0 ? (
                <div className="px-5 pb-6 text-sm text-[var(--text-muted)]">
                  {t('dailyBook.emptyDayTitle')} — {t('dailyBook.emptyDayDescription')}
                </div>
              ) : (
                <div className="divide-y divide-[var(--border)]">
                  {entries.map((entry) => (
                    <div
                      key={entry.id}
                      className={cn(
                        'flex items-center justify-between gap-3 px-5 py-3',
                        entry.status === 'void' && 'opacity-55',
                      )}
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span
                            className={cn(
                              'text-sm font-medium',
                              entry.status === 'void' && 'line-through',
                            )}
                          >
                            {entry.transferGroupId
                              ? `${entry.accountName} (${t('transactions.transferBadge')})`
                              : (entry.categoryName ?? t('transactions.uncategorized'))}
                          </span>
                          <Badge variant="neutral">{entry.accountName}</Badge>
                          {entry.status === 'void' ? (
                            <Badge variant="warning">{t('transactions.voidBadge')}</Badge>
                          ) : null}
                        </div>
                        {entry.note ? (
                          <p className="truncate text-xs text-[var(--text-muted)]">{entry.note}</p>
                        ) : null}
                      </div>
                      <MoneyText
                        paise={entry.amountPaise}
                        direction={entry.direction}
                        className={cn('text-sm', entry.status === 'void' && 'line-through')}
                      />
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Days Needing Attention */}
        <div>
          <Card>
            <CardHeader>
              <CardTitle>{t('dailyBook.attentionTitle')}</CardTitle>
              <p className="text-xs text-[var(--text-muted)]">{t('dailyBook.attentionSubtitle')}</p>
            </CardHeader>
            <CardContent className="space-y-2">
              {attentionQuery.isLoading ? (
                <Skeleton className="h-24 w-full rounded-xl" />
              ) : (attentionQuery.data ?? []).length === 0 ? (
                <p className="text-sm text-[var(--text-muted)]">{t('dailyBook.attentionEmpty')}</p>
              ) : (
                (attentionQuery.data ?? []).map((item) => (
                  <button
                    key={`${item.summaryDate}-${item.accountId}`}
                    type="button"
                    onClick={() => setSelectedDate(item.summaryDate)}
                    className="flex w-full items-center justify-between gap-2 rounded-xl border border-[var(--border)] px-3 py-2.5 text-left transition-colors hover:bg-[var(--surface-muted)]"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium">
                        {formatDisplayDate(item.summaryDate)} · {item.accountName}
                      </p>
                      <p className="text-xs text-[var(--warning)]">
                        {item.issueType === 'variance'
                          ? t('dailyBook.attentionVariance', {
                              amount: formatPaise(item.differencePaise ?? 0, { showSign: true }),
                            })
                          : t('dailyBook.attentionUnclosed')}
                      </p>
                    </div>
                    <ChevronRight
                      className="h-4 w-4 shrink-0 text-[var(--text-muted)]"
                      aria-hidden="true"
                    />
                  </button>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <Dialog
        open={Boolean(reopeningRow)}
        onOpenChange={(open) => {
          if (!open) setReopeningRow(null);
        }}
        title={t('dailyBook.reopenTitle')}
        description={t('dailyBook.reopenDescription')}
      >
        <form onSubmit={handleReopenSubmit} className="space-y-4">
          {reopenError ? (
            <div
              role="alert"
              className="rounded-xl border border-[var(--out)]/30 bg-[var(--out-bg)] px-3 py-2 text-sm text-[var(--out)]"
            >
              {reopenError}
            </div>
          ) : null}

          <div className="space-y-1.5">
            <label htmlFor="reopen-reason" className="block text-sm font-medium">
              {t('dailyBook.reopenReasonLabel')}
            </label>
            <Input
              id="reopen-reason"
              autoFocus
              value={reopenReason}
              onChange={(e) => setReopenReason(e.target.value)}
              placeholder={t('dailyBook.reopenReasonPlaceholder')}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setReopeningRow(null)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={reopenMutation.isPending}>
              {reopenMutation.isPending ? t('common.saving') : t('dailyBook.reopenButton')}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
