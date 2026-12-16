import { VoidTransactionSchema } from '@ledgr/shared';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useClosedDayReopenPrompt } from '@/features/day-close/useClosedDayReopenPrompt';
import { useWorkspace } from '@/features/workspace/workspace-context';
import { useVoidTransaction } from './api';
import type { TransactionRecord } from './filters';

export interface VoidTransactionDialogProps {
  transaction: TransactionRecord | null;
  onOpenChange: (open: boolean) => void;
}

function VoidTransactionForm({
  transaction,
  onClose,
}: {
  transaction: TransactionRecord;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { activeWorkspace } = useWorkspace();
  const workspaceId = activeWorkspace?.workspaceId;
  const voidMutation = useVoidTransaction(workspaceId);

  const [reason, setReason] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const { isConfirmOpen, handleMutationError, reopenPromptDialog } = useClosedDayReopenPrompt({
    workspaceId,
    onError: setFormError,
  });

  async function submitVoid(voidReason: string) {
    try {
      await voidMutation.mutateAsync({
        transactionId: transaction.id,
        reason: voidReason,
      });
      toast.success(t('transactions.voidSuccessToast'));
      onClose();
    } catch (error) {
      await handleMutationError(
        error,
        [
          {
            accountId: transaction.accountId,
            accountName: transaction.accountName,
            closingDate: transaction.txnDate,
          },
        ],
        () => submitVoid(voidReason),
      );
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);

    const parsed = VoidTransactionSchema.safeParse({ reason });
    if (!parsed.success) {
      setFormError(t('transactions.validation.voidReasonRequired'));
      return;
    }

    await submitVoid(parsed.data.reason);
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
        title={t('transactions.voidTitle')}
        description={t('transactions.voidDescription')}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {transaction.transferGroupId ? (
            <div className="rounded-xl border border-[var(--warning)]/30 bg-[var(--warning-bg)] px-3 py-2 text-xs text-[var(--text)]">
              {t('transactions.transferVoidNotice')}
            </div>
          ) : null}

          {formError ? (
            <div
              role="alert"
              className="rounded-xl border border-[var(--out)]/30 bg-[var(--out-bg)] px-3 py-2 text-sm text-[var(--out)]"
            >
              {formError}
            </div>
          ) : null}

          <div className="space-y-1.5">
            <label htmlFor="void-reason" className="block text-sm font-medium">
              {t('transactions.voidReasonLabel')}
            </label>
            <Input
              id="void-reason"
              autoFocus
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={t('transactions.voidReasonPlaceholder')}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" variant="danger" disabled={voidMutation.isPending}>
              {voidMutation.isPending ? t('common.saving') : t('transactions.voidConfirmButton')}
            </Button>
          </div>
        </form>
      </Dialog>
      {reopenPromptDialog}
    </>
  );
}

export function VoidTransactionDialog({ transaction, onOpenChange }: VoidTransactionDialogProps) {
  if (!transaction) {
    return null;
  }

  return (
    <VoidTransactionForm
      key={transaction.id}
      transaction={transaction}
      onClose={() => onOpenChange(false)}
    />
  );
}
