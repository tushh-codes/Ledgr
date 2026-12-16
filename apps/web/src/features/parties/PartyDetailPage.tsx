import {
  RecordCreditGivenSchema,
  RecordPartySettlementSchema,
  type RecordCreditGivenInput,
  type RecordPartySettlementInput,
} from '@ledgr/shared';
import { ArrowLeft, Ban, Copy, Download, MinusCircle, PlusCircle } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { AmountInput } from '@/components/shared/AmountInput';
import { MoneyText } from '@/components/shared/MoneyText';
import { PageHeader } from '@/components/shared/PageHeader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { API_ROUTES, UNDO_VOID_REASON, WEB_ROUTES } from '@/config/constants';
import { useAccountBalances } from '@/features/accounts/api';
import { useClosedDayReopenPrompt } from '@/features/day-close/useClosedDayReopenPrompt';
import { usePermissions } from '@/features/workspace/usePermissions';
import { useWorkspace } from '@/features/workspace/workspace-context';
import { formatDisplayDate, getTodayKolkata } from '@/lib/date';
import { downloadApiFile } from '@/lib/downloads';
import { cn } from '@/lib/utils';
import {
  buildWhatsAppPartySummary,
  usePartyBalances,
  usePartyEntries,
  useRecordCreditGiven,
  useRecordPartySettlement,
  useVoidPartyEntry,
} from './api';

export function PartyDetailPage() {
  const { t } = useTranslation();
  const { partyId } = useParams<{ partyId: string }>();
  const { activeWorkspace, workspaceDetails } = useWorkspace();
  const { canManageParties, canExportReports, canVoidTransaction } = usePermissions();
  const workspaceId = activeWorkspace?.workspaceId;

  const partiesQuery = usePartyBalances(workspaceId);
  const entriesQuery = usePartyEntries(workspaceId, partyId);
  const accountsQuery = useAccountBalances(workspaceId);
  const creditMutation = useRecordCreditGiven(workspaceId);
  const paymentMutation = useRecordPartySettlement(workspaceId);
  const voidMutation = useVoidPartyEntry(workspaceId, partyId);

  const party = (partiesQuery.data ?? []).find((p) => p.partyId === partyId);
  const activeAccounts = (accountsQuery.data ?? []).filter((a) => a.isActive);
  const today = getTodayKolkata();

  const [creditOpen, setCreditOpen] = useState(false);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [amountPaise, setAmountPaise] = useState<number | null>(null);
  const [entryDate, setEntryDate] = useState(today);
  const [note, setNote] = useState('');
  const [alsoDeductCash, setAlsoDeductCash] = useState(false);
  const [selectedAccountId, setSelectedAccountId] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const { isConfirmOpen, handleMutationError, reopenPromptDialog } = useClosedDayReopenPrompt({
    workspaceId,
    onError: setFormError,
  });

  const effectiveAccountId = activeAccounts.some((a) => a.accountId === selectedAccountId)
    ? selectedAccountId
    : (activeAccounts[0]?.accountId ?? '');

  async function submitCredit(payload: RecordCreditGivenInput) {
    try {
      await creditMutation.mutateAsync(payload);
      toast.success(t('parties.creditSavedToast'));
      setAmountPaise(null);
      setNote('');
      setCreditOpen(false);
    } catch (error) {
      const accountName = activeAccounts.find((acc) => acc.accountId === payload.accountId)?.name;
      await handleMutationError(
        error,
        payload.accountId
          ? [
              {
                accountId: payload.accountId,
                accountName,
                closingDate: payload.entryDate,
              },
            ]
          : [],
        () => submitCredit(payload),
      );
    }
  }

  async function handleCreditSubmit(event: FormEvent) {
    event.preventDefault();
    if (!partyId) return;
    setFormError(null);
    if (!amountPaise || amountPaise <= 0) {
      setFormError(t('transactions.validation.amountRequired'));
      return;
    }

    const parsed = RecordCreditGivenSchema.safeParse({
      partyId,
      entryDate,
      amountPaise,
      note,
      accountId: alsoDeductCash ? effectiveAccountId : null,
    });
    if (!parsed.success) {
      setFormError(t('transactions.saveError'));
      return;
    }

    await submitCredit(parsed.data);
  }

  async function submitPayment(payload: RecordPartySettlementInput) {
    try {
      await paymentMutation.mutateAsync(payload);
      toast.success(t('parties.paymentSavedToast'));
      setAmountPaise(null);
      setNote('');
      setPaymentOpen(false);
    } catch (error) {
      const accountName = activeAccounts.find((acc) => acc.accountId === payload.accountId)?.name;
      await handleMutationError(
        error,
        [
          {
            accountId: payload.accountId,
            accountName,
            closingDate: payload.entryDate,
          },
        ],
        () => submitPayment(payload),
      );
    }
  }

  async function handlePaymentSubmit(event: FormEvent) {
    event.preventDefault();
    if (!partyId) return;
    setFormError(null);
    if (!amountPaise || amountPaise <= 0) {
      setFormError(t('transactions.validation.amountRequired'));
      return;
    }

    const parsed = RecordPartySettlementSchema.safeParse({
      partyId,
      accountId: effectiveAccountId,
      entryDate,
      amountPaise,
      note,
    });
    if (!parsed.success) {
      setFormError(t('transactions.saveError'));
      return;
    }

    await submitPayment(parsed.data);
  }

  async function handleCopyWhatsApp() {
    if (!party) return;
    const text = buildWhatsAppPartySummary(
      workspaceDetails?.name ?? t('common.appName'),
      party.name,
      party.creditGivenPaise,
      party.paymentReceivedPaise,
      party.outstandingPaise,
    );
    await navigator.clipboard.writeText(text);
    toast.success(t('parties.whatsappCopied'));
  }

  async function handleDownloadPdf() {
    if (!workspaceId || !partyId) return;
    try {
      await downloadApiFile(
        API_ROUTES.REPORTS_PARTY_STATEMENT(workspaceId, partyId),
        `ledgr-party-statement-${partyId}.pdf`,
      );
      toast.success(t('exports.successToast'));
    } catch {
      toast.error(t('exports.errorToast'));
    }
  }

  if (partiesQuery.isLoading) {
    return <Skeleton className="h-48 w-full rounded-2xl" />;
  }

  if (!party) {
    return (
      <div className="space-y-4">
        <Link
          to={WEB_ROUTES.PARTIES}
          className="inline-flex items-center gap-1.5 text-sm text-[var(--accent)]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{t('parties.backToList')}</span>
        </Link>
        <p className="text-sm text-[var(--text-muted)]">{t('parties.loadError')}</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Link
          to={WEB_ROUTES.PARTIES}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent)] hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>{t('parties.backToList')}</span>
        </Link>

        <PageHeader
          title={party.name}
          subtitle={party.phone || t(`parties.kinds.${party.kind}`)}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => void handleCopyWhatsApp()}>
                <Copy className="h-4 w-4" aria-hidden="true" />
                <span>{t('parties.whatsappShare')}</span>
              </Button>
              {canExportReports ? (
                <Button variant="outline" size="sm" onClick={() => void handleDownloadPdf()}>
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>{t('parties.pdfStatement')}</span>
                </Button>
              ) : null}
              {canManageParties ? (
                <>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setAmountPaise(null);
                      setNote('');
                      setFormError(null);
                      setCreditOpen(true);
                    }}
                  >
                    <MinusCircle className="h-4 w-4" aria-hidden="true" />
                    <span>{t('parties.giveCredit')}</span>
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => {
                      setAmountPaise(null);
                      setNote('');
                      setFormError(null);
                      setPaymentOpen(true);
                    }}
                  >
                    <PlusCircle className="h-4 w-4" aria-hidden="true" />
                    <span>{t('parties.receivePayment')}</span>
                  </Button>
                </>
              ) : null}
            </div>
          }
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-[var(--text-muted)]">{t('parties.creditSummaryLabel')}</p>
            <MoneyText paise={party.creditGivenPaise} direction="out" className="mt-1 text-lg" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-[var(--text-muted)]">{t('parties.paymentSummaryLabel')}</p>
            <MoneyText paise={party.paymentReceivedPaise} direction="in" className="mt-1 text-lg" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-[var(--text-muted)]">
              {party.outstandingPaise > 0
                ? t('parties.youWillGet')
                : party.outstandingPaise < 0
                  ? t('parties.youOwe')
                  : t('parties.outstanding')}
            </p>
            <MoneyText
              paise={Math.abs(party.outstandingPaise)}
              direction={
                party.outstandingPaise > 0 ? 'in' : party.outstandingPaise < 0 ? 'out' : undefined
              }
              className="mt-1 text-lg"
            />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="divide-y divide-[var(--border)] p-0">
          {(entriesQuery.data ?? []).length === 0 ? (
            <div className="px-5 py-8 text-center">
              <p className="text-sm font-medium text-[var(--text)]">
                {t('parties.emptyEntriesTitle')}
              </p>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                {t('parties.emptyEntriesDescription')}
              </p>
            </div>
          ) : null}
          {(entriesQuery.data ?? []).map((entry) => {
            const isVoid = entry.status === 'void';
            const isPayment = entry.kind === 'payment_received';
            return (
              <div
                key={entry.id}
                className={cn(
                  'flex items-center justify-between gap-3 px-5 py-3.5',
                  isVoid && 'opacity-55',
                )}
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2">
                    <Badge variant={isPayment ? 'in' : 'warning'}>
                      {isPayment ? t('parties.paymentEntryBadge') : t('parties.creditEntryBadge')}
                    </Badge>
                    <span className="text-xs text-[var(--text-muted)]">
                      {formatDisplayDate(entry.entry_date)}
                    </span>
                    {isVoid ? <Badge variant="warning">{t('transactions.voidBadge')}</Badge> : null}
                  </div>
                  {entry.note ? (
                    <p className="truncate text-xs text-[var(--text-muted)]">{entry.note}</p>
                  ) : null}
                </div>

                <div className="flex items-center gap-2">
                  <MoneyText
                    paise={entry.amount_paise}
                    direction={isPayment ? 'in' : 'out'}
                    className={cn('text-sm', isVoid && 'line-through')}
                  />
                  {!isVoid && canVoidTransaction ? (
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() =>
                        void voidMutation
                          .mutateAsync({ entryId: entry.id, reason: UNDO_VOID_REASON })
                          .then(() => toast.success(t('transactions.voidSuccessToast')))
                      }
                      aria-label={t('transactions.voidConfirmButton')}
                    >
                      <Ban className="h-3.5 w-3.5 text-[var(--out)]" aria-hidden="true" />
                    </Button>
                  ) : null}
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* Credit Given Dialog */}
      <Dialog
        open={creditOpen}
        onOpenChange={(nextOpen) => {
          if (!isConfirmOpen) {
            setCreditOpen(nextOpen);
          }
        }}
        title={t('parties.recordCreditTitle')}
      >
        <form onSubmit={handleCreditSubmit} className="space-y-4">
          {formError ? (
            <div className="rounded-xl bg-[var(--out-bg)] px-3 py-2 text-sm text-[var(--out)]">
              {formError}
            </div>
          ) : null}
          <AmountInput
            label={t('transactions.amountLabel')}
            valuePaise={amountPaise}
            onPaiseChange={setAmountPaise}
            autoFocus
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              type="date"
              value={entryDate}
              onChange={(e) => setEntryDate(e.target.value)}
              aria-label={t('transactions.dateLabel')}
            />
            <Input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t('transactions.notePlaceholder')}
              aria-label={t('transactions.noteLabel')}
            />
          </div>
          <div className="space-y-1">
            <label className="inline-flex items-center gap-2 text-xs font-medium">
              <input
                type="checkbox"
                checked={alsoDeductCash}
                onChange={(e) => setAlsoDeductCash(e.target.checked)}
                className="h-4 w-4 rounded"
              />
              <span>{t('parties.alsoCashOut')}</span>
            </label>
            <p className="text-xs text-[var(--text-muted)]">{t('parties.alsoCashOutHint')}</p>
          </div>
          {alsoDeductCash ? (
            <Select
              value={effectiveAccountId}
              onChange={(e) => setSelectedAccountId(e.target.value)}
              aria-label={t('parties.accountOptional')}
            >
              {activeAccounts.map((a) => (
                <option key={a.accountId} value={a.accountId}>
                  {a.name}
                </option>
              ))}
            </Select>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setCreditOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={creditMutation.isPending}>
              {t('common.save')}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Settlement Received Dialog */}
      <Dialog
        open={paymentOpen}
        onOpenChange={(nextOpen) => {
          if (!isConfirmOpen) {
            setPaymentOpen(nextOpen);
          }
        }}
        title={t('parties.recordPaymentTitle')}
      >
        <form onSubmit={handlePaymentSubmit} className="space-y-4">
          {formError ? (
            <div className="rounded-xl bg-[var(--out-bg)] px-3 py-2 text-sm text-[var(--out)]">
              {formError}
            </div>
          ) : null}
          <AmountInput
            label={t('transactions.amountLabel')}
            valuePaise={amountPaise}
            onPaiseChange={setAmountPaise}
            autoFocus
          />
          <div className="space-y-1.5">
            <label htmlFor="payment-deposit-account" className="block text-sm font-medium">
              {t('parties.depositAccount')}
            </label>
            <Select
              id="payment-deposit-account"
              value={effectiveAccountId}
              onChange={(e) => setSelectedAccountId(e.target.value)}
              aria-label={t('parties.depositAccount')}
            >
              {activeAccounts.map((a) => (
                <option key={a.accountId} value={a.accountId}>
                  {a.name}
                </option>
              ))}
            </Select>
            <p className="text-xs text-[var(--text-muted)]">{t('parties.depositAccountHint')}</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              type="date"
              value={entryDate}
              onChange={(e) => setEntryDate(e.target.value)}
              aria-label={t('transactions.dateLabel')}
            />
            <Input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t('transactions.notePlaceholder')}
              aria-label={t('transactions.noteLabel')}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setPaymentOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={paymentMutation.isPending}>
              {t('common.save')}
            </Button>
          </div>
        </form>
      </Dialog>
      {reopenPromptDialog}
    </div>
  );
}
