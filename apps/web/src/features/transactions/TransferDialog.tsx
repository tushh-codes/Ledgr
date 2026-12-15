import { CreateTransferSchema } from '@ledgr/shared';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { AmountInput } from '@/components/shared/AmountInput';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useAccountBalances } from '@/features/accounts/api';
import { usePermissions } from '@/features/workspace/usePermissions';
import { useWorkspace } from '@/features/workspace/workspace-context';
import { getTodayKolkata } from '@/lib/date';
import { useCreateTransfer } from './api';
import { getStaffMinDate } from './filters';

export interface TransferDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function TransferDialog({ open, onOpenChange }: TransferDialogProps) {
  const { t } = useTranslation();
  const { activeWorkspace, workspaceDetails } = useWorkspace();
  const { role } = usePermissions();
  const workspaceId = activeWorkspace?.workspaceId;

  const accountsQuery = useAccountBalances(workspaceId);
  const transferMutation = useCreateTransfer(workspaceId);
  const activeAccounts = (accountsQuery.data ?? []).filter((acc) => acc.isActive);

  const today = getTodayKolkata();
  const isStaff = role === 'staff';
  const staffMinDate = getStaffMinDate(workspaceDetails?.staff_backdate_days ?? 0);

  const [resetSeq, setResetSeq] = useState(0);
  const [fromAccountId, setFromAccountId] = useState('');
  const [toAccountId, setToAccountId] = useState('');
  const [amountPaise, setAmountPaise] = useState<number | null>(null);
  const [txnDate, setTxnDate] = useState(today);
  const [note, setNote] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const effectiveFromId = activeAccounts.some((a) => a.accountId === fromAccountId)
    ? fromAccountId
    : (activeAccounts[0]?.accountId ?? '');
  const effectiveToId = activeAccounts.some((a) => a.accountId === toAccountId)
    ? toAccountId
    : (activeAccounts[1]?.accountId ?? activeAccounts[0]?.accountId ?? '');

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);

    if (amountPaise === null || amountPaise <= 0) {
      setFormError(t('transactions.validation.amountRequired'));
      return;
    }

    const parsed = CreateTransferSchema.safeParse({
      fromAccountId: effectiveFromId,
      toAccountId: effectiveToId,
      amountPaise,
      txnDate,
      note,
    });

    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message ?? t('transactions.saveError');
      setFormError(msg.startsWith('transactions.') ? t(msg) : msg);
      return;
    }

    try {
      await transferMutation.mutateAsync(parsed.data);
      toast.success(t('transactions.transferSuccessToast'));
      setAmountPaise(null);
      setNote('');
      setTxnDate(today);
      setResetSeq((s) => s + 1);
      onOpenChange(false);
    } catch {
      setFormError(t('transactions.saveError'));
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('transactions.transferTitle')}
      description={t('transactions.transferSubtitle')}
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

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="transfer-from" className="block text-sm font-medium">
              {t('transactions.fromAccountLabel')}
            </label>
            <select
              id="transfer-from"
              value={effectiveFromId}
              onChange={(e) => setFromAccountId(e.target.value)}
              className="h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--text)]"
            >
              {activeAccounts.map((acc) => (
                <option key={acc.accountId} value={acc.accountId}>
                  {acc.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="transfer-to" className="block text-sm font-medium">
              {t('transactions.toAccountLabel')}
            </label>
            <select
              id="transfer-to"
              value={effectiveToId}
              onChange={(e) => setToAccountId(e.target.value)}
              className="h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--text)]"
            >
              {activeAccounts.map((acc) => (
                <option key={acc.accountId} value={acc.accountId}>
                  {acc.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <AmountInput
          key={resetSeq}
          label={t('transactions.amountLabel')}
          valuePaise={amountPaise}
          onPaiseChange={setAmountPaise}
          autoFocus
        />

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="transfer-note" className="block text-sm font-medium">
              {t('transactions.noteLabel')}
            </label>
            <Input
              id="transfer-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t('transactions.notePlaceholder')}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="transfer-date" className="block text-sm font-medium">
              {t('transactions.dateLabel')}
            </label>
            <Input
              id="transfer-date"
              type="date"
              value={txnDate}
              min={isStaff ? staffMinDate : undefined}
              max={isStaff ? today : undefined}
              onChange={(e) => setTxnDate(e.target.value)}
            />
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" disabled={transferMutation.isPending}>
            {transferMutation.isPending ? t('common.saving') : t('transactions.transferButton')}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
