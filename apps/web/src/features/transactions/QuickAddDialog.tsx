import {
  CreateTransactionSchema,
  type CreateTransactionInput,
  type TxnDirection,
} from '@ledgr/shared';
import { ArrowDownLeft, ArrowUpRight } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { AmountInput } from '@/components/shared/AmountInput';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { UI_LIMITS, UNDO_VOID_REASON } from '@/config/constants';
import { useAccountBalances } from '@/features/accounts/api';
import { useAuth } from '@/features/auth/auth-context';
import { filterCategoriesByKind, useCategories } from '@/features/categories/api';
import { useClosedDayReopenPrompt } from '@/features/day-close/useClosedDayReopenPrompt';
import { usePartyBalances } from '@/features/parties/api';
import { usePermissions } from '@/features/workspace/usePermissions';
import { useWorkspace } from '@/features/workspace/workspace-context';
import { getTodayKolkata, shiftIsoDate } from '@/lib/date';
import { createQueuedOfflineTransaction, enqueueOfflineTransaction } from '@/lib/offline-queue';
import { cn } from '@/lib/utils';
import { readLastAccountId, useCreateTransaction, useVoidTransaction } from './api';
import { getStaffMinDate } from './filters';

export interface QuickAddDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function QuickAddDialog({ open, onOpenChange }: QuickAddDialogProps) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { activeWorkspace, workspaceDetails } = useWorkspace();
  const { role, canVoidTransaction } = usePermissions();
  const workspaceId = activeWorkspace?.workspaceId;

  const accountsQuery = useAccountBalances(workspaceId);
  const categoriesQuery = useCategories(workspaceId);
  const partiesQuery = usePartyBalances(workspaceId);
  const createMutation = useCreateTransaction(workspaceId, user?.id);
  const voidMutation = useVoidTransaction(workspaceId);

  const activeAccounts = (accountsQuery.data ?? []).filter((acc) => acc.isActive);
  const activeParties = (partiesQuery.data ?? []).filter((p) => p.isActive);
  const today = getTodayKolkata();
  const yesterday = shiftIsoDate(today, -1);
  const isStaff = role === 'staff';
  const staffMinDate = getStaffMinDate(workspaceDetails?.staff_backdate_days ?? 0);
  const canPickYesterday = !isStaff || yesterday >= staffMinDate;

  const [resetSeq, setResetSeq] = useState(0);
  const [amountPaise, setAmountPaise] = useState<number | null>(null);
  const [direction, setDirection] = useState<TxnDirection>('in');
  const [accountId, setAccountId] = useState<string>(() => readLastAccountId() ?? '');
  const [categoryId, setCategoryId] = useState<string>('');
  const [partyId, setPartyId] = useState<string>('');
  const [note, setNote] = useState<string>('');
  const [txnDate, setTxnDate] = useState<string>(today);
  const [keepOpen, setKeepOpen] = useState<boolean>(false);
  const [formError, setFormError] = useState<string | null>(null);

  const { isConfirmOpen, handleMutationError, reopenPromptDialog } = useClosedDayReopenPrompt({
    workspaceId,
    onError: setFormError,
  });

  const effectiveAccountId = activeAccounts.some((a) => a.accountId === accountId)
    ? accountId
    : (activeAccounts.find((a) => a.accountId === readLastAccountId())?.accountId ??
      activeAccounts[0]?.accountId ??
      '');

  const availableCategories = filterCategoriesByKind(
    categoriesQuery.data ?? [],
    direction === 'in' ? 'income' : 'expense',
    false,
  );

  const effectiveCategoryId = availableCategories.some((c) => c.id === categoryId)
    ? categoryId
    : '';

  async function submitEntry(payload: CreateTransactionInput) {
    try {
      const created = await createMutation.mutateAsync(payload);

      toast.success(t('transactions.savedToast'), {
        duration: UI_LIMITS.UNDO_TOAST_DURATION_MS,
        action: canVoidTransaction
          ? {
              label: t('transactions.undo'),
              onClick: () => {
                void voidMutation
                  .mutateAsync({ transactionId: created.id, reason: UNDO_VOID_REASON })
                  .then(() => toast.success(t('transactions.undoneToast')))
                  .catch(() => toast.error(t('transactions.saveError')));
              },
            }
          : undefined,
      });

      setAmountPaise(null);
      setNote('');
      setPartyId('');
      setResetSeq((s) => s + 1);
      if (!keepOpen) {
        setTxnDate(today);
        onOpenChange(false);
      }
    } catch (error) {
      const selectedAccountName = activeAccounts.find(
        (acc) => acc.accountId === payload.accountId,
      )?.name;
      await handleMutationError(
        error,
        [
          {
            accountId: payload.accountId,
            accountName: selectedAccountName,
            closingDate: payload.txnDate,
          },
        ],
        () => submitEntry(payload),
      );
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);

    if (amountPaise === null || amountPaise <= 0) {
      setFormError(t('transactions.validation.amountRequired'));
      return;
    }

    const parsed = CreateTransactionSchema.safeParse({
      accountId: effectiveAccountId,
      direction,
      amountPaise,
      categoryId: effectiveCategoryId || null,
      partyId: partyId || null,
      txnDate,
      note,
    });

    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message ?? t('transactions.saveError');
      setFormError(msg.startsWith('transactions.') ? t(msg) : msg);
      return;
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine && workspaceId && user?.id) {
      const count = enqueueOfflineTransaction(
        createQueuedOfflineTransaction(workspaceId, user.id, parsed.data),
      );
      toast.info(t('offline.queuedToast', { count }));
      setAmountPaise(null);
      setNote('');
      setPartyId('');
      setResetSeq((s) => s + 1);
      if (!keepOpen) {
        setTxnDate(today);
        onOpenChange(false);
      }
      return;
    }

    await submitEntry(parsed.data);
  }

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(nextOpen) => {
          if (!isConfirmOpen) {
            onOpenChange(nextOpen);
          }
        }}
        title={t('transactions.quickAddTitle')}
        description={t('transactions.quickAddSubtitle')}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError ? (
            <div
              role="alert"
              className="rounded-xl border border-[var(--out)]/30 bg-[var(--out-bg)] px-3 py-2 text-sm text-[var(--out)]"
            >
              {formError}
            </div>
          ) : null}

          <AmountInput
            key={resetSeq}
            label={t('transactions.amountLabel')}
            placeholder={t('transactions.amountPlaceholder')}
            hint={t('transactions.calculatorHint')}
            valuePaise={amountPaise}
            onPaiseChange={setAmountPaise}
            autoFocus
          />

          <div
            className="grid grid-cols-2 gap-2"
            role="group"
            aria-label={t('transactions.amountLabel')}
          >
            <button
              type="button"
              onClick={() => {
                setDirection('in');
                setCategoryId('');
              }}
              className={cn(
                'flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-sm font-semibold transition-colors',
                direction === 'in'
                  ? 'border-[var(--in)] bg-[var(--in-bg)] text-[var(--in)]'
                  : 'border-[var(--border)] text-[var(--text-muted)]',
              )}
            >
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              <span>{t('transactions.moneyIn')}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setDirection('out');
                setCategoryId('');
              }}
              className={cn(
                'flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-sm font-semibold transition-colors',
                direction === 'out'
                  ? 'border-[var(--out)] bg-[var(--out-bg)] text-[var(--out)]'
                  : 'border-[var(--border)] text-[var(--text-muted)]',
              )}
            >
              <ArrowDownLeft className="h-4 w-4" aria-hidden="true" />
              <span>{t('transactions.moneyOut')}</span>
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="quick-account" className="block text-sm font-medium">
                {t('transactions.accountLabel')}
              </label>
              <Select
                id="quick-account"
                value={effectiveAccountId}
                onChange={(e) => setAccountId(e.target.value)}
              >
                {activeAccounts.map((acc) => (
                  <option key={acc.accountId} value={acc.accountId}>
                    {acc.name}
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="quick-category" className="block text-sm font-medium">
                {t('transactions.categoryLabel')}
              </label>
              <Select
                id="quick-category"
                value={effectiveCategoryId}
                onChange={(e) => setCategoryId(e.target.value)}
              >
                <option value="">{t('transactions.uncategorized')}</option>
                {availableCategories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="quick-party" className="block text-sm font-medium">
                {t('parties.partyLabel')}
              </label>
              <Select id="quick-party" value={partyId} onChange={(e) => setPartyId(e.target.value)}>
                <option value="">{t('parties.noParty')}</option>
                {activeParties.map((party) => (
                  <option key={party.partyId} value={party.partyId}>
                    {party.name}
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="quick-date" className="block text-sm font-medium">
                  {t('transactions.dateLabel')}
                </label>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setTxnDate(today)}
                    className={cn(
                      'rounded-md px-1.5 py-0.5 text-[11px] font-medium transition-colors',
                      txnDate === today
                        ? 'bg-[var(--accent)]/15 text-[var(--accent)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text)]',
                    )}
                  >
                    {t('transactions.dateToday')}
                  </button>
                  {canPickYesterday ? (
                    <button
                      type="button"
                      onClick={() => setTxnDate(yesterday)}
                      className={cn(
                        'rounded-md px-1.5 py-0.5 text-[11px] font-medium transition-colors',
                        txnDate === yesterday
                          ? 'bg-[var(--accent)]/15 text-[var(--accent)]'
                          : 'text-[var(--text-muted)] hover:text-[var(--text)]',
                      )}
                    >
                      {t('transactions.dateYesterday')}
                    </button>
                  ) : null}
                </div>
              </div>
              <Input
                id="quick-date"
                type="date"
                value={txnDate}
                min={isStaff ? staffMinDate : undefined}
                max={isStaff ? today : undefined}
                onChange={(e) => setTxnDate(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="quick-note" className="block text-sm font-medium">
              {t('transactions.noteLabel')}
            </label>
            <Input
              id="quick-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t('transactions.notePlaceholder')}
            />
          </div>

          {isStaff ? (
            <p className="text-xs text-[var(--text-muted)]">
              {t('transactions.staffBackdateHint', { minDate: staffMinDate, today })}
            </p>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-3">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[var(--text-muted)]">
              <input
                type="checkbox"
                checked={keepOpen}
                onChange={(e) => setKeepOpen(e.target.checked)}
                className="h-4 w-4 rounded border-[var(--border)]"
              />
              <span>{t('transactions.saveAndAddAnother')}</span>
            </label>

            <div className="flex items-center gap-2">
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                {t('common.cancel')}
              </Button>
              <Button
                type="submit"
                disabled={createMutation.isPending}
                className={cn(
                  direction === 'in'
                    ? 'bg-[var(--in)] text-white hover:opacity-90'
                    : 'bg-[var(--out)] text-white hover:opacity-90',
                )}
              >
                {createMutation.isPending
                  ? t('common.saving')
                  : direction === 'in'
                    ? t('transactions.saveMoneyIn')
                    : t('transactions.saveMoneyOut')}
              </Button>
            </div>
          </div>
        </form>
      </Dialog>
      {reopenPromptDialog}
    </>
  );
}
