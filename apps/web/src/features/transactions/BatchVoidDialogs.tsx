import { BulkVoidTransactionsSchema, VoidTransactionsByDateSchema } from '@ledgr/shared';
import { AlertTriangle } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import type { AccountBalanceItem } from '@/features/accounts/api';
import type { ClosedDayTarget } from '@/features/day-close/closed-day';
import { useClosedDayReopenPrompt } from '@/features/day-close/useClosedDayReopenPrompt';
import { useWorkspace } from '@/features/workspace/workspace-context';
import { formatDisplayDate, getTodayKolkata } from '@/lib/date';
import { useBulkVoidTransactions, useVoidTransactionsByDate } from './api';
import type { TransactionRecord } from './filters';

function buildDateScopeTargets(
  txnDate: string,
  accounts: readonly AccountBalanceItem[],
): ClosedDayTarget[] {
  return accounts.map((acc) => ({
    accountId: acc.accountId,
    accountName: acc.name,
    closingDate: txnDate,
  }));
}

function buildBulkTargets(
  selectedTransactions: readonly TransactionRecord[],
  accounts: readonly AccountBalanceItem[],
): ClosedDayTarget[] {
  const uniqueDatesWithTransfers = new Set(
    selectedTransactions.filter((t) => t.transferGroupId).map((t) => t.txnDate),
  );
  const targets: ClosedDayTarget[] = selectedTransactions.map((t) => ({
    accountId: t.accountId,
    accountName: t.accountName,
    closingDate: t.txnDate,
  }));

  for (const date of uniqueDatesWithTransfers) {
    for (const acc of accounts) {
      targets.push({ accountId: acc.accountId, accountName: acc.name, closingDate: date });
    }
  }
  return targets;
}

export interface BulkVoidDialogProps {
  open: boolean;
  selectedTransactions: TransactionRecord[];
  accounts: readonly AccountBalanceItem[];
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
}

function BulkVoidForm({
  selectedTransactions,
  accounts,
  onClose,
  onSuccess,
}: {
  selectedTransactions: TransactionRecord[];
  accounts: readonly AccountBalanceItem[];
  onClose: () => void;
  onSuccess: () => void;
}) {
  const { t } = useTranslation();
  const { activeWorkspace } = useWorkspace();
  const workspaceId = activeWorkspace?.workspaceId;
  const bulkVoidMutation = useBulkVoidTransactions(workspaceId);

  const [reason, setReason] = useState(() => t('transactions.deleteReasonDefault'));
  const [formError, setFormError] = useState<string | null>(null);

  const { isConfirmOpen, handleMutationError, reopenPromptDialog } = useClosedDayReopenPrompt({
    workspaceId,
    onError: setFormError,
  });

  const hasTransfers = selectedTransactions.some((txn) => txn.transferGroupId !== null);

  async function submitBulk(transactionIds: string[], voidReason: string) {
    try {
      const count = await bulkVoidMutation.mutateAsync({
        transactionIds,
        reason: voidReason,
      });
      toast.success(t('transactions.bulkDeletedToast', { count }));
      onSuccess();
      onClose();
    } catch (error) {
      await handleMutationError(error, buildBulkTargets(selectedTransactions, accounts), () =>
        submitBulk(transactionIds, voidReason),
      );
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);

    const parsed = BulkVoidTransactionsSchema.safeParse({
      transactionIds: selectedTransactions.map((txn) => txn.id),
      reason,
    });
    if (!parsed.success) {
      setFormError(t('transactions.validation.voidReasonRequired'));
      return;
    }

    await submitBulk(parsed.data.transactionIds, parsed.data.reason);
  }

  return (
    <>
      <Dialog
        open
        onOpenChange={(nextOpen) => {
          if (!nextOpen && !isConfirmOpen) {
            onClose();
          }
        }}
        title={t('transactions.bulkDeleteTitle', { count: selectedTransactions.length })}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex items-start gap-2.5 rounded-xl border border-[var(--out)]/30 bg-[var(--out-bg)] px-3.5 py-3 text-xs text-[var(--text)]">
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0 text-[var(--out)]"
              aria-hidden="true"
            />
            <div className="space-y-1">
              <p>{t('transactions.bulkDeleteWarning')}</p>
              {hasTransfers ? (
                <p className="font-medium text-[var(--warning)]">
                  {t('transactions.transferVoidNotice')}
                </p>
              ) : null}
            </div>
          </div>

          {formError ? (
            <div
              role="alert"
              className="rounded-xl border border-[var(--out)]/30 bg-[var(--out-bg)] px-3 py-2 text-sm text-[var(--out)]"
            >
              {formError}
            </div>
          ) : null}

          <div className="space-y-1.5">
            <label htmlFor="bulk-void-reason" className="block text-sm font-medium">
              {t('transactions.deleteReasonLabel')}
            </label>
            <Input
              id="bulk-void-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={t('transactions.voidReasonPlaceholder')}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" variant="danger" disabled={bulkVoidMutation.isPending}>
              {bulkVoidMutation.isPending
                ? t('transactions.deleting')
                : t('transactions.deleteConfirmButton')}
            </Button>
          </div>
        </form>
      </Dialog>
      {reopenPromptDialog}
    </>
  );
}

export function BulkVoidDialog({
  open,
  selectedTransactions,
  accounts,
  onOpenChange,
  onSuccess,
}: BulkVoidDialogProps) {
  if (!open || selectedTransactions.length === 0) {
    return null;
  }

  return (
    <BulkVoidForm
      key={selectedTransactions.map((t) => t.id).join(',')}
      selectedTransactions={selectedTransactions}
      accounts={accounts}
      onClose={() => onOpenChange(false)}
      onSuccess={onSuccess}
    />
  );
}

export interface DeleteByDateDialogProps {
  open: boolean;
  initialDate: string;
  initialAccountId?: string;
  accounts: readonly AccountBalanceItem[];
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
}

function DeleteByDateForm({
  initialDate,
  initialAccountId = '',
  accounts,
  onClose,
  onSuccess,
}: {
  initialDate: string;
  initialAccountId?: string;
  accounts: readonly AccountBalanceItem[];
  onClose: () => void;
  onSuccess: () => void;
}) {
  const { t } = useTranslation();
  const { activeWorkspace } = useWorkspace();
  const workspaceId = activeWorkspace?.workspaceId;
  const voidByDateMutation = useVoidTransactionsByDate(workspaceId);

  const [txnDate, setTxnDate] = useState(initialDate || getTodayKolkata());
  const [accountId, setAccountId] = useState(initialAccountId);
  const [reason, setReason] = useState(() => t('transactions.deleteReasonDefault'));
  const [formError, setFormError] = useState<string | null>(null);

  const { isConfirmOpen, handleMutationError, reopenPromptDialog } = useClosedDayReopenPrompt({
    workspaceId,
    onError: setFormError,
  });

  const selectedAccountLabel =
    accounts.find((a) => a.accountId === accountId)?.name ?? t('transactions.allAccountsScope');

  async function submitDeleteByDate(payload: {
    txnDate: string;
    accountId: string | null;
    reason: string;
  }) {
    try {
      const count = await voidByDateMutation.mutateAsync(payload);
      if (count === 0) {
        toast.info(t('transactions.noneFoundForDateToast'));
      } else {
        toast.success(t('transactions.bulkDeletedToast', { count }));
      }
      onSuccess();
      onClose();
    } catch (error) {
      await handleMutationError(error, buildDateScopeTargets(payload.txnDate, accounts), () =>
        submitDeleteByDate(payload),
      );
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);

    const parsed = VoidTransactionsByDateSchema.safeParse({
      txnDate,
      accountId: accountId || null,
      reason,
    });

    if (!parsed.success) {
      setFormError(t('transactions.validation.voidReasonRequired'));
      return;
    }

    await submitDeleteByDate({
      txnDate: parsed.data.txnDate,
      accountId: parsed.data.accountId ?? null,
      reason: parsed.data.reason,
    });
  }

  return (
    <>
      <Dialog
        open
        onOpenChange={(nextOpen) => {
          if (!nextOpen && !isConfirmOpen) {
            onClose();
          }
        }}
        title={t('transactions.deleteByDateTitle')}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex items-start gap-2.5 rounded-xl border border-[var(--out)]/30 bg-[var(--out-bg)] px-3.5 py-3 text-xs text-[var(--text)]">
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0 text-[var(--out)]"
              aria-hidden="true"
            />
            <p>
              {t('transactions.deleteByDateWarning', {
                date: formatDisplayDate(txnDate),
                account: selectedAccountLabel,
              })}
            </p>
          </div>

          {formError ? (
            <div
              role="alert"
              className="rounded-xl border border-[var(--out)]/30 bg-[var(--out-bg)] px-3 py-2 text-sm text-[var(--out)]"
            >
              {formError}
            </div>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="delete-by-date-input" className="block text-sm font-medium">
                {t('transactions.deleteDateLabel')}
              </label>
              <Input
                id="delete-by-date-input"
                type="date"
                value={txnDate}
                onChange={(e) => {
                  if (e.target.value) setTxnDate(e.target.value);
                }}
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="delete-by-date-account" className="block text-sm font-medium">
                {t('transactions.deleteAccountScopeLabel')}
              </label>
              <Select
                id="delete-by-date-account"
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
              >
                <option value="">{t('transactions.allAccountsScope')}</option>
                {accounts.map((acc) => (
                  <option key={acc.accountId} value={acc.accountId}>
                    {acc.name}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="delete-by-date-reason" className="block text-sm font-medium">
              {t('transactions.deleteReasonLabel')}
            </label>
            <Input
              id="delete-by-date-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={t('transactions.voidReasonPlaceholder')}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" variant="danger" disabled={voidByDateMutation.isPending}>
              {voidByDateMutation.isPending
                ? t('transactions.deleting')
                : t('transactions.deleteConfirmButton')}
            </Button>
          </div>
        </form>
      </Dialog>
      {reopenPromptDialog}
    </>
  );
}

export function DeleteByDateDialog({
  open,
  initialDate,
  initialAccountId,
  accounts,
  onOpenChange,
  onSuccess,
}: DeleteByDateDialogProps) {
  if (!open) {
    return null;
  }

  return (
    <DeleteByDateForm
      key={`${initialDate}:${initialAccountId ?? ''}`}
      initialDate={initialDate}
      initialAccountId={initialAccountId}
      accounts={accounts}
      onClose={() => onOpenChange(false)}
      onSuccess={onSuccess}
    />
  );
}
