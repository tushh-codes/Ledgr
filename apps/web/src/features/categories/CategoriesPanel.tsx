import {
  CATEGORY_KINDS,
  CreateCategorySchema,
  UpdateCategorySchema,
  type CategoryKind,
} from '@ledgr/shared';
import { Archive, ArchiveRestore, Pencil, Plus, Tags } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { EmptyState } from '@/components/shared/EmptyState';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { UI_LIMITS } from '@/config/constants';
import { useAuth } from '@/features/auth/auth-context';
import { usePermissions } from '@/features/workspace/usePermissions';
import { useWorkspace } from '@/features/workspace/workspace-context';
import { cn } from '@/lib/utils';
import {
  filterCategoriesByKind,
  useCategories,
  useCreateCategory,
  useToggleCategoryArchive,
  useUpdateCategory,
  type CategoryItem,
} from './api';

export function CategoriesPanel() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { activeWorkspace } = useWorkspace();
  const { canManageCategories } = usePermissions();
  const workspaceId = activeWorkspace?.workspaceId;

  const [kindTab, setKindTab] = useState<CategoryKind>('expense');
  const [showArchived, setShowArchived] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<CategoryItem | null>(null);
  const [nameInput, setNameInput] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const categoriesQuery = useCategories(workspaceId);
  const createMutation = useCreateCategory(workspaceId, user?.id);
  const updateMutation = useUpdateCategory(workspaceId);
  const archiveMutation = useToggleCategoryArchive(workspaceId);

  const visibleCategories = filterCategoriesByKind(
    categoriesQuery.data ?? [],
    kindTab,
    showArchived,
  );

  function openCreateDialog() {
    setEditing(null);
    setNameInput('');
    setFormError(null);
    setDialogOpen(true);
  }

  function openEditDialog(category: CategoryItem) {
    setEditing(category);
    setNameInput(category.name);
    setFormError(null);
    setDialogOpen(true);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);

    if (editing) {
      const parsed = UpdateCategorySchema.safeParse({ name: nameInput });
      if (!parsed.success) {
        setFormError(parsed.error.issues[0]?.message ?? t('categories.saveError'));
        return;
      }
      try {
        await updateMutation.mutateAsync({ categoryId: editing.id, name: parsed.data.name });
        toast.success(t('categories.updatedToast'));
        setDialogOpen(false);
      } catch {
        setFormError(t('categories.saveError'));
      }
      return;
    }

    const parsed = CreateCategorySchema.safeParse({ name: nameInput, kind: kindTab });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? t('categories.saveError'));
      return;
    }

    try {
      await createMutation.mutateAsync({
        name: parsed.data.name,
        kind: parsed.data.kind,
        sortOrder: (categoriesQuery.data?.length ?? 0) + 1,
      });
      toast.success(t('categories.createdToast'));
      setDialogOpen(false);
    } catch {
      setFormError(t('categories.saveError'));
    }
  }

  async function handleToggleArchive(category: CategoryItem) {
    try {
      await archiveMutation.mutateAsync({
        categoryId: category.id,
        isActive: !category.is_active,
      });
      toast.success(
        category.is_active ? t('categories.archivedToast') : t('categories.restoredToast'),
      );
    } catch {
      toast.error(t('categories.saveError'));
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1">
          {CATEGORY_KINDS.map((kind) => (
            <button
              key={kind}
              type="button"
              onClick={() => setKindTab(kind)}
              className={cn(
                'rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors',
                kindTab === kind
                  ? 'bg-[var(--accent)] text-[var(--accent-foreground)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text)]',
              )}
            >
              {kind === 'income' ? t('categories.incomeTab') : t('categories.expenseTab')}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3">
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[var(--text-muted)]">
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(e) => setShowArchived(e.target.checked)}
              className="h-4 w-4 rounded border-[var(--border)]"
            />
            <span>{t('categories.showArchived')}</span>
          </label>

          {canManageCategories ? (
            <Button size="sm" onClick={openCreateDialog}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>{t('categories.addCategory')}</span>
            </Button>
          ) : null}
        </div>
      </div>

      {categoriesQuery.isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: UI_LIMITS.SKELETON_ROWS_DEFAULT }).map((_, idx) => (
            <Skeleton key={idx} className="h-14 w-full rounded-xl" />
          ))}
        </div>
      ) : categoriesQuery.isError ? (
        <EmptyState
          icon={Tags}
          title={t('categories.loadError')}
          description={t('categories.emptyDescription')}
          action={
            <Button variant="outline" onClick={() => void categoriesQuery.refetch()}>
              {t('common.retry')}
            </Button>
          }
        />
      ) : visibleCategories.length === 0 ? (
        <EmptyState
          icon={Tags}
          title={t('categories.emptyTitle')}
          description={t('categories.emptyDescription')}
          action={
            canManageCategories ? (
              <Button onClick={openCreateDialog}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>{t('categories.addCategory')}</span>
              </Button>
            ) : undefined
          }
        />
      ) : (
        <Card>
          <CardContent className="divide-y divide-[var(--border)] p-0">
            {visibleCategories.map((cat) => (
              <div key={cat.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <div className="flex items-center gap-2.5">
                  <span
                    className={cn(
                      'text-sm font-medium',
                      !cat.is_active && 'text-[var(--text-muted)] line-through',
                    )}
                  >
                    {cat.name}
                  </span>
                  {!cat.is_active ? (
                    <Badge variant="neutral">{t('categories.archivedBadge')}</Badge>
                  ) : null}
                </div>

                {canManageCategories ? (
                  <div className="flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => openEditDialog(cat)}
                      aria-label={`${t('common.edit')} ${cat.name}`}
                    >
                      <Pencil className="h-4 w-4" aria-hidden="true" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => void handleToggleArchive(cat)}
                      aria-label={
                        cat.is_active
                          ? `${t('common.archive')} ${cat.name}`
                          : `${t('common.restore')} ${cat.name}`
                      }
                    >
                      {cat.is_active ? (
                        <Archive className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <ArchiveRestore className="h-4 w-4" aria-hidden="true" />
                      )}
                    </Button>
                  </div>
                ) : null}
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Dialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        title={editing ? t('categories.editCategory') : t('categories.addCategory')}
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
            <label htmlFor="category-name" className="block text-sm font-medium">
              {t('categories.nameLabel')}
            </label>
            <Input
              id="category-name"
              autoFocus
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder={t('categories.namePlaceholder')}
            />
          </div>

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
