import {
  ACCOUNT_KINDS,
  CreateAccountSchema,
  UpdateAccountSchema,
  type AccountKind,
} from '@ledgr/shared';
import {
  Archive,
  ArchiveRestore,
  ArrowDown,
  ArrowUp,
  Lock,
  Pencil,
  Plus,
  Wallet,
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
import { Card, CardContent } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { UI_LIMITS } from '@/config/constants';
import { useAuth } from '@/features/auth/auth-context';
import { CategoriesPanel } from '@/features/categories/CategoriesPanel';
import { usePermissions } from '@/features/workspace/usePermissions';
import { useWorkspace } from '@/features/workspace/workspace-context';
import { formatPaise } from '@/lib/money';
import { cn } from '@/lib/utils';
import {
  moveAccountOrder,
  sumActiveBalances,
  useAccountBalances,
  useCreateAccount,
  useReorderAccounts,
  useToggleAccountArchive,
  useUpdateAccount,
  type AccountBalanceItem,
} from './api';

type PageTab = 'accounts' | 'categories';

export function AccountsPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { activeWorkspace } = useWorkspace();
  const { canManageAccounts } = usePermissions();
  const workspaceId = activeWorkspace?.workspaceId;

  const [tab, setTab] = useState<PageTab>('accounts');
  const [showArchived, setShowArchived] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<AccountBalanceItem | null>(null);

  const [nameInput, setNameInput] = useState('');
  const [kindInput, setKindInput] = useState<AccountKind>('cash');
  const [openingPaise, setOpeningPaise] = useState<number | null>(0);
  const [formError, setFormError] = useState<string | null>(null);

  const accountsQuery = useAccountBalances(workspaceId);
  const createMutation = useCreateAccount(workspaceId, user?.id);
  const updateMutation = useUpdateAccount(workspaceId);
  const archiveMutation = useToggleAccountArchive(workspaceId);
  const reorderMutation = useReorderAccounts(workspaceId);

  const allAccounts = accountsQuery.data ?? [];
  const visibleAccounts = allAccounts.filter((acc) => showArchived || acc.isActive);
  const activeCount = allAccounts.filter((acc) => acc.isActive).length;
  const totalBalancePaise = sumActiveBalances(allAccounts);

  function openCreateDialog() {
    setEditing(null);
    setNameInput('');
    setKindInput('cash');
    setOpeningPaise(0);
    setFormError(null);
    setDialogOpen(true);
  }

  function openEditDialog(account: AccountBalanceItem) {
    setEditing(account);
    setNameInput(account.name);
    setKindInput(account.kind);
    setOpeningPaise(account.openingBalancePaise);
    setFormError(null);
    setDialogOpen(true);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);

    if (editing) {
      const openingLocked = editing.txnCount > 0;
      const parsed = UpdateAccountSchema.safeParse({
        name: nameInput,
        kind: kindInput,
        ...(openingLocked ? {} : { openingBalancePaise: openingPaise ?? 0 }),
      });

      if (!parsed.success) {
        setFormError(parsed.error.issues[0]?.message ?? t('accounts.saveError'));
        return;
      }

      try {
        await updateMutation.mutateAsync({
          accountId: editing.accountId,
          ...parsed.data,
        });
        toast.success(t('accounts.updatedToast'));
        setDialogOpen(false);
      } catch {
        setFormError(t('accounts.saveError'));
      }
      return;
    }

    const parsed = CreateAccountSchema.safeParse({
      name: nameInput,
      kind: kindInput,
      openingBalancePaise: openingPaise ?? 0,
    });

    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? t('accounts.saveError'));
      return;
    }

    try {
      await createMutation.mutateAsync({
        ...parsed.data,
        sortOrder: allAccounts.length + 1,
      });
      toast.success(t('accounts.createdToast'));
      setDialogOpen(false);
    } catch {
      setFormError(t('accounts.saveError'));
    }
  }

  async function handleReorder(accountId: string, direction: 'up' | 'down') {
    const nextOrder = moveAccountOrder(allAccounts, accountId, direction);
    if (!nextOrder) {
      return;
    }
    try {
      await reorderMutation.mutateAsync(nextOrder);
    } catch {
      toast.error(t('accounts.saveError'));
    }
  }

  async function handleToggleArchive(account: AccountBalanceItem) {
    try {
      await archiveMutation.mutateAsync({
        accountId: account.accountId,
        isActive: !account.isActive,
      });
      toast.success(account.isActive ? t('accounts.archivedToast') : t('accounts.restoredToast'));
    } catch {
      toast.error(t('accounts.saveError'));
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('pages.accounts.title')}
        subtitle={t('pages.accounts.subtitle')}
        actions={
          <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1">
            <button
              type="button"
              onClick={() => setTab('accounts')}
              className={cn(
                'rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors',
                tab === 'accounts'
                  ? 'bg-[var(--accent)] text-[var(--accent-foreground)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text)]',
              )}
            >
              {t('accounts.tabAccounts')}
            </button>
            <button
              type="button"
              onClick={() => setTab('categories')}
              className={cn(
                'rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors',
                tab === 'categories'
                  ? 'bg-[var(--accent)] text-[var(--accent-foreground)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text)]',
              )}
            >
              {t('accounts.tabCategories')}
            </button>
          </div>
        }
      />

      {tab === 'categories' ? (
        <CategoriesPanel />
      ) : (
        <div className="space-y-5">
          {/* Total Balance Banner */}
          <Card>
            <CardContent className="flex flex-wrap items-center justify-between gap-4 p-5">
              <div className="space-y-1">
                <p className="text-xs font-medium tracking-wide text-[var(--text-muted)] uppercase">
                  {t('accounts.totalBalance')}
                </p>
                {accountsQuery.isLoading ? (
                  <Skeleton className="h-8 w-44" />
                ) : (
                  <MoneyText paise={totalBalancePaise} className="text-3xl font-bold" />
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <Badge variant="neutral">{t('accounts.activeCount', { count: activeCount })}</Badge>

                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[var(--text-muted)]">
                  <input
                    type="checkbox"
                    checked={showArchived}
                    onChange={(e) => setShowArchived(e.target.checked)}
                    className="h-4 w-4 rounded border-[var(--border)]"
                  />
                  <span>{t('accounts.showArchived')}</span>
                </label>

                {canManageAccounts ? (
                  <Button size="sm" onClick={openCreateDialog}>
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>{t('accounts.addAccount')}</span>
                  </Button>
                ) : null}
              </div>
            </CardContent>
          </Card>

          {accountsQuery.isLoading ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: UI_LIMITS.SKELETON_ROWS_DEFAULT }).map((_, idx) => (
                <Skeleton key={idx} className="h-36 w-full rounded-2xl" />
              ))}
            </div>
          ) : accountsQuery.isError ? (
            <EmptyState
              icon={Wallet}
              title={t('accounts.loadError')}
              description={t('accounts.emptyDescription')}
              action={
                <Button variant="outline" onClick={() => void accountsQuery.refetch()}>
                  {t('common.retry')}
                </Button>
              }
            />
          ) : visibleAccounts.length === 0 ? (
            <EmptyState
              icon={Wallet}
              title={t('accounts.emptyTitle')}
              description={t('accounts.emptyDescription')}
              action={
                canManageAccounts ? (
                  <Button onClick={openCreateDialog}>
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>{t('accounts.addAccount')}</span>
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {visibleAccounts.map((acc) => {
                const indexInAll = allAccounts.findIndex((a) => a.accountId === acc.accountId);
                return (
                  <Card key={acc.accountId} className={cn(!acc.isActive && 'opacity-65')}>
                    <CardContent className="space-y-4 p-5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2">
                            <h2 className="truncate text-base font-semibold">{acc.name}</h2>
                            <Badge variant="accent">{t(`accounts.kinds.${acc.kind}`)}</Badge>
                            {!acc.isActive ? (
                              <Badge variant="neutral">{t('accounts.archivedBadge')}</Badge>
                            ) : null}
                          </div>
                          <p className="text-xs text-[var(--text-muted)]">
                            {t('accounts.openingBalanceLabel')}:{' '}
                            <span className="tabular-nums font-medium">
                              {formatPaise(acc.openingBalancePaise)}
                            </span>
                            {acc.txnCount > 0 ? (
                              <span
                                title={t('accounts.openingBalanceLocked')}
                                className="ml-1 inline-flex items-center align-middle text-[var(--text-muted)]"
                              >
                                <Lock className="h-3 w-3" aria-hidden="true" />
                              </span>
                            ) : null}
                          </p>
                        </div>

                        {canManageAccounts ? (
                          <div className="flex items-center gap-0.5">
                            <Button
                              variant="ghost"
                              size="icon"
                              disabled={indexInAll <= 0 || reorderMutation.isPending}
                              onClick={() => void handleReorder(acc.accountId, 'up')}
                              aria-label={`${t('accounts.moveUp')} ${acc.name}`}
                            >
                              <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              disabled={
                                indexInAll >= allAccounts.length - 1 || reorderMutation.isPending
                              }
                              onClick={() => void handleReorder(acc.accountId, 'down')}
                              aria-label={`${t('accounts.moveDown')} ${acc.name}`}
                            >
                              <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => openEditDialog(acc)}
                              aria-label={`${t('common.edit')} ${acc.name}`}
                            >
                              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => void handleToggleArchive(acc)}
                              aria-label={
                                acc.isActive
                                  ? `${t('common.archive')} ${acc.name}`
                                  : `${t('common.restore')} ${acc.name}`
                              }
                            >
                              {acc.isActive ? (
                                <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                              ) : (
                                <ArchiveRestore className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                            </Button>
                          </div>
                        ) : null}
                      </div>

                      <div className="space-y-1 border-t border-[var(--border)] pt-3">
                        <MoneyText paise={acc.currentBalancePaise} className="text-2xl font-bold" />
                        <div className="flex items-center justify-between text-xs text-[var(--text-muted)] tabular-nums">
                          <span>
                            {t('accounts.inflowLabel', { amount: formatPaise(acc.totalInPaise) })}
                          </span>
                          <span>
                            {t('accounts.outflowLabel', { amount: formatPaise(acc.totalOutPaise) })}
                          </span>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      <Dialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        title={editing ? t('accounts.editAccount') : t('accounts.addAccount')}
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

          <div className="space-y-1.5">
            <label htmlFor="account-name" className="block text-sm font-medium">
              {t('accounts.nameLabel')}
            </label>
            <Input
              id="account-name"
              autoFocus
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder={t('accounts.namePlaceholder')}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="account-kind" className="block text-sm font-medium">
              {t('accounts.kindLabel')}
            </label>
            <select
              id="account-kind"
              value={kindInput}
              onChange={(e) => setKindInput(e.target.value as AccountKind)}
              className="h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--text)]"
            >
              {ACCOUNT_KINDS.map((kind) => (
                <option key={kind} value={kind}>
                  {t(`accounts.kinds.${kind}`)}
                </option>
              ))}
            </select>
          </div>

          {editing && editing.txnCount > 0 ? (
            <div
              title={t('accounts.openingBalanceLocked')}
              className="flex items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 py-2.5 text-sm"
            >
              <span className="inline-flex items-center gap-2 text-[var(--text-muted)]">
                <Lock className="h-4 w-4" aria-hidden="true" />
                {t('accounts.openingBalanceLabel')}
              </span>
              <span className="font-semibold tabular-nums">
                {formatPaise(editing.openingBalancePaise)}
              </span>
            </div>
          ) : (
            <AmountInput
              label={t('accounts.openingBalanceLabel')}
              valuePaise={openingPaise}
              onPaiseChange={setOpeningPaise}
            />
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={createMutation.isPending || updateMutation.isPending}>
              {createMutation.isPending || updateMutation.isPending
                ? t('common.saving')
                : t('common.save')}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
