import { useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, BookOpenCheck, LogOut, Moon, Plus, Sun, WifiOff } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { KEYBOARD_SHORTCUTS, WEB_ROUTES } from '@/config/constants';
import { useAuth } from '@/features/auth/auth-context';
import { QuickAddDialog } from '@/features/transactions/QuickAddDialog';
import { invalidateLedgerQueries } from '@/features/transactions/api';
import { QuickAddContext } from '@/features/transactions/quick-add-context';
import { WorkspaceSwitcher } from '@/features/workspace/WorkspaceSwitcher';
import { usePermissions } from '@/features/workspace/usePermissions';
import { useWorkspace } from '@/features/workspace/workspace-context';
import { hasConfiguredSupabaseEnv } from '@/lib/env';
import { syncOfflineQueue } from '@/lib/offline-queue';
import { getSupabaseClient } from '@/lib/supabase';
import { cn } from '@/lib/utils';
import { PRIMARY_NAV_ITEMS } from './navigation';
import { useTheme } from './theme-context';

export function AppLayout() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, signOut } = useAuth();
  const { activeWorkspace } = useWorkspace();
  const { can, canAddTransaction } = usePermissions();
  const { theme, toggleTheme } = useTheme();
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine,
  );
  const isSupabaseConfigured = hasConfiguredSupabaseEnv();
  const visibleNavItems = useMemo(
    () =>
      PRIMARY_NAV_ITEMS.filter((item) => !item.requiredCapability || can(item.requiredCapability)),
    [can],
  );

  const openQuickAdd = useCallback(() => {
    if (canAddTransaction) {
      setQuickAddOpen(true);
    }
  }, [canAddTransaction]);

  const quickAddValue = useMemo(() => ({ openQuickAdd }), [openQuickAdd]);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await signOut();
      toast.success(t('common.signedOut'));
      navigate(WEB_ROUTES.LOGIN, { replace: true });
    } finally {
      setSigningOut(false);
    }
  }

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      const isTyping =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        target?.isContentEditable;

      if (isTyping || event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }

      if (event.key.toLowerCase() === KEYBOARD_SHORTCUTS.QUICK_ADD && canAddTransaction) {
        event.preventDefault();
        setQuickAddOpen(true);
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [canAddTransaction]);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    const workspaceId = activeWorkspace?.workspaceId;
    const userId = user?.id;
    if (!isOnline || !workspaceId || !userId || !isSupabaseConfigured) {
      return;
    }

    let cancelled = false;
    void (async () => {
      const supabase = getSupabaseClient();
      const result = await syncOfflineQueue({
        workspaceId,
        userId,
        submit: async (payload) => {
          const { error } = await supabase.from('transactions').insert({
            id: payload.id,
            workspace_id: workspaceId,
            account_id: payload.accountId,
            direction: payload.direction,
            amount_paise: payload.amountPaise,
            category_id: payload.categoryId ?? null,
            party_id: payload.partyId ?? null,
            txn_date: payload.txnDate,
            note: payload.note,
            created_by: userId,
          });
          if (error) {
            throw error;
          }
        },
      });
      if (cancelled) return;
      if (result.syncedCount > 0) {
        toast.success(t('offline.syncedToast', { count: result.syncedCount }));
        await invalidateLedgerQueries(queryClient, workspaceId);
      }
      if (result.conflictCount > 0) {
        toast.error(t('transactions.saveError'));
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [activeWorkspace?.workspaceId, isOnline, isSupabaseConfigured, queryClient, t, user?.id]);

  return (
    <QuickAddContext.Provider value={quickAddValue}>
      <div className="min-h-dvh bg-[var(--bg)] text-[var(--text)]">
        {/* Desktop Sidebar */}
        <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-[var(--border)] bg-[var(--surface)] lg:flex">
          <div className="flex h-16 items-center gap-3 border-b border-[var(--border)] px-5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent)] text-[var(--accent-foreground)]">
              <BookOpenCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-base font-bold tracking-tight">{t('common.appName')}</p>
              <p className="text-xs text-[var(--text-muted)]">{t('common.appTagline')}</p>
            </div>
          </div>

          <div className="border-b border-[var(--border)] p-3">
            <WorkspaceSwitcher />
          </div>

          <nav aria-label="Primary navigation" className="flex-1 space-y-1 p-3">
            {visibleNavItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
                      isActive
                        ? 'bg-[var(--accent)]/12 text-[var(--accent)]'
                        : 'text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--text)]',
                    )
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{t(item.labelKey)}</span>
                </NavLink>
              );
            })}
          </nav>

          <div className="space-y-3 border-t border-[var(--border)] p-4">
            {canAddTransaction ? (
              <Button className="w-full justify-between" onClick={openQuickAdd}>
                <span className="inline-flex items-center gap-2">
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  {t('common.addEntry')}
                </span>
                <kbd className="rounded bg-black/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase">
                  {t('common.quickAddShortcut')}
                </kbd>
              </Button>
            ) : null}

            {user?.email ? (
              <p className="truncate px-1 text-xs text-[var(--text-muted)]" title={user.email}>
                {user.email}
              </p>
            ) : null}

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                className="flex-1"
                onClick={toggleTheme}
                aria-label={t('common.theme.label')}
              >
                {theme === 'dark' ? (
                  <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{theme === 'dark' ? t('common.theme.light') : t('common.theme.dark')}</span>
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={handleSignOut}
                disabled={signingOut}
                aria-label={t('common.signOut')}
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{signingOut ? t('common.signingOut') : t('common.signOut')}</span>
              </Button>
            </div>
          </div>
        </aside>

        {/* Main Content Area */}
        <div className="flex min-h-dvh flex-col lg:pl-64">
          {/* Mobile Header */}
          <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-[var(--border)] bg-[var(--surface)]/95 px-4 backdrop-blur lg:hidden">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent)] text-[var(--accent-foreground)]">
                <BookOpenCheck className="h-4 w-4" aria-hidden="true" />
              </div>
              <span className="font-bold tracking-tight">{t('common.appName')}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Button
                variant="ghost"
                size="icon"
                onClick={toggleTheme}
                aria-label={t('common.theme.label')}
              >
                {theme === 'dark' ? (
                  <Sun className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Moon className="h-4 w-4" aria-hidden="true" />
                )}
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={handleSignOut}
                disabled={signingOut}
                aria-label={t('common.signOut')}
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </header>

          <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-6 pb-28 sm:px-6 lg:pb-8">
            {!isOnline ? (
              <div
                role="status"
                className="flex items-center gap-3 rounded-2xl border border-[var(--warning)]/30 bg-[var(--warning-bg)] px-4 py-3 text-sm"
              >
                <WifiOff className="h-4 w-4 shrink-0 text-[var(--warning)]" aria-hidden="true" />
                <p className="text-xs font-medium text-[var(--text)]">{t('offline.banner')}</p>
              </div>
            ) : null}

            {!isSupabaseConfigured ? (
              <div
                role="status"
                className="flex items-start gap-3 rounded-2xl border border-[var(--warning)]/30 bg-[var(--warning-bg)] px-4 py-3 text-sm"
              >
                <AlertTriangle
                  className="mt-0.5 h-4 w-4 shrink-0 text-[var(--warning)]"
                  aria-hidden="true"
                />
                <div>
                  <p className="font-semibold text-[var(--text)]">{t('common.envNotice.title')}</p>
                  <p className="text-xs text-[var(--text-muted)]">
                    {t('common.envNotice.description')}
                  </p>
                </div>
              </div>
            ) : null}

            <Outlet />
          </main>
        </div>

        {/* Mobile Floating Quick-Add Button */}
        {canAddTransaction ? (
          <button
            type="button"
            onClick={openQuickAdd}
            aria-label={t('common.addEntry')}
            className="fixed right-4 bottom-20 z-30 flex h-13 items-center gap-2 rounded-full bg-[var(--accent)] px-5 font-semibold text-[var(--accent-foreground)] shadow-lg transition-transform active:scale-95 lg:hidden"
          >
            <Plus className="h-5 w-5" aria-hidden="true" />
            <span>{t('common.addEntry')}</span>
          </button>
        ) : null}

        {/* Mobile Bottom Navigation */}
        <nav
          aria-label="Mobile navigation"
          className="fixed inset-x-0 bottom-0 z-20 grid h-16 grid-cols-5 border-t border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur lg:hidden"
        >
          {visibleNavItems
            .filter((item) => item.mobilePrimary)
            .map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    cn(
                      'flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors',
                      isActive ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]',
                    )
                  }
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span className="truncate">{t(item.labelKey)}</span>
                </NavLink>
              );
            })}
        </nav>

        <QuickAddDialog open={quickAddOpen} onOpenChange={setQuickAddOpen} />
      </div>
    </QuickAddContext.Provider>
  );
}
