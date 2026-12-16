import {
  UpdateTransactionSchema,
  type TxnDirection,
  type UpdateTransactionInput,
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
import { useAccountBalances } from '@/features/accounts/api';
import { useCategories } from '@/features/categories/api';
import { useClosedDayReopenPrompt } from '@/features/day-close/useClosedDayReopenPrompt';
import { usePartyBalances } from '@/features/parties/api';
import { useWorkspace } from '@/features/workspace/workspace-context';
import { cn } from '@/lib/utils';
import { useUpdateTransaction } from './api';
import type { TransactionRecord } from './filters';

export interface EditTransactionDialogProps {
  transaction: TransactionRecord | null;
  onOpenChange: (open: boolean) => void;
}

function EditTransactionForm({
  transaction,
  onClose,
}: {
  transaction: TransactionRecord;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { activeWorkspace } = useWorkspace();
  const workspaceId = activeWorkspace?.workspaceId;

  const accountsQuery = useAccountBalances(workspaceId);
  const categoriesQuery = useCategories(workspaceId);
  const partiesQuery = usePartyBalances(workspaceId);
  const updateMutation = useUpdateTransaction(workspaceId);

  const [amountPaise, setAmountPaise] = useState<number | null>(transaction.amountPaise);
  const [direction, setDirection] = useState<TxnDirection>(transaction.direction);
  const [accountId, setAccountId] = useState(transaction.accountId);
  const [categoryId, setCategoryId] = useState(transaction.categoryId ?? '');
  const [partyId, setPartyId] = useState(transaction.partyId ?? '');
  const [txnDate, setTxnDate] = useState(transaction.txnDate);
  const [note, setNote] = useState(transaction.note);
  const [formError, setFormError] = useState<string | null>(null);

  const { isConfirmOpen, handleMutationError, reopenPromptDialog } = useClosedDayReopenPrompt({
    workspaceId,
    onError: setFormError,
  });

  const expectedCategoryKind = direction === 'in' ? 'income' : 'expense';
  const availableCategories = (categoriesQuery.data ?? []).filter(
    (c) => c.kind === expectedCategoryKind && (c.is_active || c.id === categoryId),
  );

  async function submitUpdate(payload: UpdateTransactionInput) {
    try {
      await updateMutation.mutateAsync({ id: transaction.id, ...payload });
      toast.success(t('transactions.editSuccessToast'));
      onClose();
    } catch (error) {
      const targetAccountName = (accountsQuery.data ?? []).find(
        (acc) => acc.accountId === payload.accountId,
      )?.name;
      await handleMutationError(
        error,
        [
          {
            accountId: transaction.accountId,
            accountName: transaction.accountName,
            closingDate: transaction.txnDate,
          },
          {
            accountId: payload.accountId,
            accountName: targetAccountName,
            closingDate: payload.txnDate,
          },
        ],
        () => submitUpdate(payload),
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

    const parsed = UpdateTransactionSchema.safeParse({
      accountId,
      direction,
      amountPaise,
      categoryId: categoryId || null,
      partyId: partyId || null,
      txnDate,
      note,
    });

    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message ?? t('transactions.saveError');
      setFormError(msg.startsWith('transactions.') ? t(msg) : msg);
      return;
    }

    await submitUpdate(parsed.data);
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
        title={t('transactions.editTitle')}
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
            label={t('transactions.amountLabel')}
            hint={t('transactions.calculatorHint')}
            valuePaise={amountPaise}
            onPaiseChange={setAmountPaise}
          />

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setDirection('in');
                setCategoryId('');
              }}
              className={cn(
                'flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-sm font-semibold',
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
                'flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-sm font-semibold',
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
              <label htmlFor="edit-account" className="block text-sm font-medium">
                {t('transactions.accountLabel')}
              </label>
              <Select
                id="edit-account"
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
              >
                {(accountsQuery.data ?? []).map((acc) => (
                  <option key={acc.accountId} value={acc.accountId}>
                    {acc.name}
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="edit-category" className="block text-sm font-medium">
                {t('transactions.categoryLabel')}
              </label>
              <Select
                id="edit-category"
                value={categoryId}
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

          <div className="space-y-1.5">
            <label htmlFor="edit-party" className="block text-sm font-medium">
              {t('parties.partyLabel')}
            </label>
            <Select id="edit-party" value={partyId} onChange={(e) => setPartyId(e.target.value)}>
              <option value="">{t('parties.noParty')}</option>
              {(partiesQuery.data ?? [])
                .filter((p) => p.isActive || p.partyId === partyId)
                .map((party) => (
                  <option key={party.partyId} value={party.partyId}>
                    {party.name}
                  </option>
                ))}
            </Select>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="edit-note" className="block text-sm font-medium">
                {t('transactions.noteLabel')}
              </label>
              <Input id="edit-note" value={note} onChange={(e) => setNote(e.target.value)} />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="edit-date" className="block text-sm font-medium">
                {t('transactions.dateLabel')}
              </label>
              <Input
                id="edit-date"
                type="date"
                value={txnDate}
                onChange={(e) => setTxnDate(e.target.value)}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={updateMutation.isPending}>
              {updateMutation.isPending ? t('common.saving') : t('common.save')}
            </Button>
          </div>
        </form>
      </Dialog>
      {reopenPromptDialog}
    </>
  );
}

export function EditTransactionDialog({ transaction, onOpenChange }: EditTransactionDialogProps) {
  if (!transaction) {
    return null;
  }

  return (
    <EditTransactionForm
      key={transaction.id}
      transaction={transaction}
      onClose={() => onOpenChange(false)}
    />
  );
}
