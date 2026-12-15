import { UpdateTransactionSchema, type TxnDirection } from '@ledgr/shared';
import { ArrowDownLeft, ArrowUpRight } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { AmountInput } from '@/components/shared/AmountInput';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useAccountBalances } from '@/features/accounts/api';
import { filterCategoriesByKind, useCategories } from '@/features/categories/api';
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

  const availableCategories = filterCategoriesByKind(
    categoriesQuery.data ?? [],
    direction === 'in' ? 'income' : 'expense',
    false,
  );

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
      setFormError(t('transactions.saveError'));
      return;
    }

    try {
      await updateMutation.mutateAsync({ id: transaction.id, ...parsed.data });
      toast.success(t('transactions.editSuccessToast'));
      onClose();
    } catch {
      setFormError(t('transactions.saveError'));
    }
  }

  return (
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
          <select
            id="edit-account"
            value={accountId}
            onChange={(e) => setAccountId(e.target.value)}
            className="h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-sm"
          >
            {(accountsQuery.data ?? []).map((acc) => (
              <option key={acc.accountId} value={acc.accountId}>
                {acc.name}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="edit-category" className="block text-sm font-medium">
            {t('transactions.categoryLabel')}
          </label>
          <select
            id="edit-category"
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className="h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-sm"
          >
            <option value="">{t('transactions.uncategorized')}</option>
            {availableCategories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="space-y-1.5">
        <label htmlFor="edit-party" className="block text-sm font-medium">
          {t('parties.partyLabel')}
        </label>
        <select
          id="edit-party"
          value={partyId}
          onChange={(e) => setPartyId(e.target.value)}
          className="h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-sm"
        >
          <option value="">{t('parties.noParty')}</option>
          {(partiesQuery.data ?? [])
            .filter((p) => p.isActive || p.partyId === partyId)
            .map((party) => (
              <option key={party.partyId} value={party.partyId}>
                {party.name}
              </option>
            ))}
        </select>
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
  );
}

export function EditTransactionDialog({ transaction, onOpenChange }: EditTransactionDialogProps) {
  const { t } = useTranslation();

  return (
    <Dialog
      open={Boolean(transaction)}
      onOpenChange={onOpenChange}
      title={t('transactions.editTitle')}
    >
      {transaction ? (
        <EditTransactionForm
          key={transaction.id}
          transaction={transaction}
          onClose={() => onOpenChange(false)}
        />
      ) : null}
    </Dialog>
  );
}
