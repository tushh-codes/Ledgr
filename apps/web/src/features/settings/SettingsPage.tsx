import { zodResolver } from '@hookform/resolvers/zod';
import {
  ResetWorkspaceDataSchema,
  UpdateWorkspaceSettingsSchema,
  type UpdateWorkspaceSettingsInput,
} from '@ledgr/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ChevronRight,
  FileSpreadsheet,
  History,
  Lock,
  Moon,
  Sun,
  Trash2,
  Wallet,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { useTheme } from '@/app/theme-context';
import { PageHeader } from '@/components/shared/PageHeader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import {
  DEFAULT_FY_START_MONTH,
  MONTH_OPTIONS,
  QUERY_KEYS,
  STORAGE_KEYS,
  WEB_ROUTES,
} from '@/config/constants';
import { useAccountBalances } from '@/features/accounts/api';
import { TextField } from '@/features/auth/TextField';
import { useAuth } from '@/features/auth/auth-context';
import {
  readLastAccountId,
  useResetWorkspaceData,
  writeLastAccountId,
} from '@/features/transactions/api';
import { usePermissions } from '@/features/workspace/usePermissions';
import { useWorkspace } from '@/features/workspace/workspace-context';
import { getSupabaseClient } from '@/lib/supabase';
import { cn } from '@/lib/utils';

export function SettingsPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { theme, setTheme } = useTheme();
  const { activeWorkspace, workspaceDetails, isLoading } = useWorkspace();
  const { canManageWorkspaceSettings } = usePermissions();
  const workspaceId = activeWorkspace?.workspaceId;

  const accountsQuery = useAccountBalances(workspaceId);
  const activeAccounts = (accountsQuery.data ?? []).filter((acc) => acc.isActive);

  const profileQuery = useQuery({
    queryKey: ['profile', user?.id],
    enabled: Boolean(user?.id),
    queryFn: async () => {
      if (!user?.id) return null;
      const supabase = getSupabaseClient();
      const { data, error } = await supabase
        .from('profiles')
        .select('id, full_name')
        .eq('id', user.id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const [fullNameDraft, setFullNameDraft] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [defaultAccountId, setDefaultAccountId] = useState<string>(() => readLastAccountId() ?? '');
  const [resetDialogOpen, setResetDialogOpen] = useState(false);
  const [resetConfirmText, setResetConfirmText] = useState('');
  const [resetOpeningBalances, setResetOpeningBalances] = useState(true);
  const [resetError, setResetError] = useState<string | null>(null);

  const resetMutation = useResetWorkspaceData(workspaceId);

  const fullName = fullNameDraft ?? profileQuery.data?.full_name ?? '';

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm({
    resolver: zodResolver(UpdateWorkspaceSettingsSchema),
    defaultValues: {
      name: workspaceDetails?.name ?? '',
      fyStartMonth: workspaceDetails?.fy_start_month ?? DEFAULT_FY_START_MONTH,
    },
  });

  useEffect(() => {
    if (workspaceDetails) {
      reset({
        name: workspaceDetails.name,
        fyStartMonth: workspaceDetails.fy_start_month,
      });
    }
  }, [workspaceDetails, reset]);

  async function onSubmitWorkspace(values: UpdateWorkspaceSettingsInput) {
    if (!activeWorkspace || !canManageWorkspaceSettings) {
      return;
    }

    const supabase = getSupabaseClient();
    const { error } = await supabase
      .from('workspaces')
      .update({
        name: values.name,
        fy_start_month: values.fyStartMonth ?? workspaceDetails?.fy_start_month ?? 4,
      })
      .eq('id', activeWorkspace.workspaceId);

    if (error) {
      toast.error(t('workspace.settings.saveError'));
      return;
    }

    toast.success(t('workspace.settings.savedToast'));
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: [QUERY_KEYS.ME, user?.id] }),
      queryClient.invalidateQueries({
        queryKey: [QUERY_KEYS.WORKSPACE, activeWorkspace.workspaceId],
      }),
    ]);
  }

  async function handleSaveProfile(event: FormEvent) {
    event.preventDefault();
    if (!user?.id) return;

    setSavingProfile(true);
    try {
      const supabase = getSupabaseClient();
      const { error } = await supabase
        .from('profiles')
        .update({ full_name: fullName.trim() })
        .eq('id', user.id);

      if (error) {
        toast.error(t('workspace.settings.profileSaveError'));
        return;
      }

      toast.success(t('workspace.settings.profileSavedToast'));
      setFullNameDraft(null);
      await queryClient.invalidateQueries({ queryKey: ['profile', user.id] });
    } finally {
      setSavingProfile(false);
    }
  }

  function handleDefaultAccountChange(accountId: string) {
    setDefaultAccountId(accountId);
    if (!accountId) {
      try {
        window.localStorage.removeItem(STORAGE_KEYS.LAST_ACCOUNT_ID);
      } catch {
        // Ignore storage errors.
      }
      return;
    }
    writeLastAccountId(accountId);
  }

  async function handleConfirmReset(event: FormEvent) {
    event.preventDefault();
    if (!workspaceDetails || !canManageWorkspaceSettings) return;
    setResetError(null);

    const parsed = ResetWorkspaceDataSchema.safeParse({
      confirmationName: resetConfirmText,
      resetOpeningBalances,
    });

    if (
      !parsed.success ||
      parsed.data.confirmationName.trim().toLowerCase() !==
        workspaceDetails.name.trim().toLowerCase()
    ) {
      setResetError(t('workspace.settings.resetConfirmMismatch'));
      return;
    }

    try {
      const result = await resetMutation.mutateAsync(parsed.data);
      toast.success(
        t('workspace.settings.resetSuccessToast', {
          txns: result?.voided_transactions ?? 0,
        }),
      );
      setResetConfirmText('');
      setResetDialogOpen(false);
    } catch {
      setResetError(t('workspace.settings.resetErrorToast'));
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('pages.settings.title')}
        subtitle={t('pages.settings.subtitle')}
        actions={
          activeWorkspace ? (
            <Badge variant="accent">
              {t('workspace.settings.roleLabel')}: {t(`workspace.roles.${activeWorkspace.role}`)}
            </Badge>
          ) : null
        }
      />

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Card 1: Business Ledger Settings */}
        <Card>
          <CardHeader>
            <CardTitle>{t('workspace.settings.profileCardTitle')}</CardTitle>
            <CardDescription>{t('workspace.settings.profileCardDescription')}</CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading || !workspaceDetails ? (
              <div className="space-y-4">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-40" />
              </div>
            ) : (
              <form onSubmit={handleSubmit(onSubmitWorkspace)} className="space-y-4" noValidate>
                {!canManageWorkspaceSettings ? (
                  <div className="flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 py-2.5 text-xs text-[var(--text-muted)]">
                    <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{t('workspace.settings.readOnlyNotice')}</span>
                  </div>
                ) : null}

                <TextField
                  label={t('workspace.settings.businessNameLabel')}
                  disabled={!canManageWorkspaceSettings}
                  error={errors.name?.message ? t(errors.name.message) : undefined}
                  {...register('name')}
                />

                <div className="space-y-1.5">
                  <label htmlFor="fy-start-month" className="block text-sm font-medium">
                    {t('workspace.settings.fyStartMonthLabel')}
                  </label>
                  <Select
                    id="fy-start-month"
                    disabled={!canManageWorkspaceSettings}
                    {...register('fyStartMonth')}
                  >
                    {MONTH_OPTIONS.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </Select>
                  <p className="text-xs text-[var(--text-muted)]">
                    {t('workspace.settings.fyStartMonthHint')}
                  </p>
                </div>

                <div className="flex items-center justify-between border-t border-[var(--border)] pt-4">
                  <span className="text-xs text-[var(--text-muted)]">
                    {t('workspace.settings.currencyLabel')}: {workspaceDetails.currency} (₹)
                  </span>

                  {canManageWorkspaceSettings ? (
                    <Button type="submit" disabled={isSubmitting || !isDirty}>
                      {isSubmitting
                        ? t('workspace.settings.saving')
                        : t('workspace.settings.saveButton')}
                    </Button>
                  ) : null}
                </div>
              </form>
            )}
          </CardContent>
        </Card>

        {/* Card 2: Personal Profile */}
        <Card>
          <CardHeader>
            <CardTitle>{t('workspace.settings.accountProfileTitle')}</CardTitle>
            <CardDescription>{t('workspace.settings.accountProfileDescription')}</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="profile-full-name" className="block text-sm font-medium">
                  {t('workspace.settings.fullNameLabel')}
                </label>
                <Input
                  id="profile-full-name"
                  value={fullName}
                  onChange={(e) => setFullNameDraft(e.target.value)}
                  placeholder={t('auth.fullNamePlaceholder')}
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="profile-email" className="block text-sm font-medium">
                  {t('workspace.settings.emailLabel')}
                </label>
                <Input id="profile-email" value={user?.email ?? ''} disabled readOnly />
              </div>

              <div className="flex justify-end border-t border-[var(--border)] pt-4">
                <Button type="submit" disabled={savingProfile}>
                  {savingProfile
                    ? t('workspace.settings.saving')
                    : t('workspace.settings.saveProfileButton')}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        {/* Card 3: App Preferences */}
        <Card>
          <CardHeader>
            <CardTitle>{t('workspace.settings.preferencesTitle')}</CardTitle>
            <CardDescription>{t('workspace.settings.preferencesDescription')}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="space-y-1.5">
              <span className="block text-sm font-medium">
                {t('workspace.settings.appearanceLabel')}
              </span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setTheme('light')}
                  className={cn(
                    'flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-medium transition-colors',
                    theme === 'light'
                      ? 'border-[var(--accent)] bg-[var(--accent)]/10 text-[var(--accent)]'
                      : 'border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)]',
                  )}
                >
                  <Sun className="h-4 w-4" aria-hidden="true" />
                  <span>{t('common.theme.light')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTheme('dark')}
                  className={cn(
                    'flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-medium transition-colors',
                    theme === 'dark'
                      ? 'border-[var(--accent)] bg-[var(--accent)]/10 text-[var(--accent)]'
                      : 'border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)]',
                  )}
                >
                  <Moon className="h-4 w-4" aria-hidden="true" />
                  <span>{t('common.theme.dark')}</span>
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="default-quick-add-account" className="block text-sm font-medium">
                {t('workspace.settings.defaultAccountLabel')}
              </label>
              <Select
                id="default-quick-add-account"
                value={defaultAccountId}
                onChange={(e) => handleDefaultAccountChange(e.target.value)}
              >
                <option value="">{t('workspace.settings.defaultAccountAuto')}</option>
                {activeAccounts.map((acc) => (
                  <option key={acc.accountId} value={acc.accountId}>
                    {acc.name}
                  </option>
                ))}
              </Select>
              <p className="text-xs text-[var(--text-muted)]">
                {t('workspace.settings.defaultAccountHint')}
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Card 4: Ledger Management Shortcuts */}
        <Card>
          <CardHeader>
            <CardTitle>{t('workspace.settings.shortcutsTitle')}</CardTitle>
            <CardDescription>{t('workspace.settings.shortcutsDescription')}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            <Link
              to={WEB_ROUTES.ACCOUNTS}
              className="flex items-center justify-between rounded-xl border border-[var(--border)] px-3.5 py-3 transition-colors hover:bg-[var(--surface-muted)]/60"
            >
              <div className="flex items-center gap-3">
                <Wallet className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
                <div>
                  <p className="text-sm font-medium">{t('pages.accounts.title')}</p>
                  <p className="text-xs text-[var(--text-muted)]">{t('pages.accounts.subtitle')}</p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
            </Link>

            <Link
              to={WEB_ROUTES.IMPORT}
              className="flex items-center justify-between rounded-xl border border-[var(--border)] px-3.5 py-3 transition-colors hover:bg-[var(--surface-muted)]/60"
            >
              <div className="flex items-center gap-3">
                <FileSpreadsheet className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
                <div>
                  <p className="text-sm font-medium">{t('pages.import.title')}</p>
                  <p className="text-xs text-[var(--text-muted)]">{t('pages.import.subtitle')}</p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
            </Link>

            <Link
              to={WEB_ROUTES.AUDIT}
              className="flex items-center justify-between rounded-xl border border-[var(--border)] px-3.5 py-3 transition-colors hover:bg-[var(--surface-muted)]/60"
            >
              <div className="flex items-center gap-3">
                <History className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
                <div>
                  <p className="text-sm font-medium">{t('pages.audit.title')}</p>
                  <p className="text-xs text-[var(--text-muted)]">{t('pages.audit.subtitle')}</p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
            </Link>
          </CardContent>
        </Card>

        {/* Card 5: Danger Zone — Owner Only */}
        {canManageWorkspaceSettings && workspaceDetails ? (
          <Card className="border-[var(--out)]/30 lg:col-span-2">
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <CardTitle className="flex items-center gap-2 text-[var(--out)]">
                  <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                  <span>{t('workspace.settings.dangerZoneTitle')}</span>
                </CardTitle>
                <CardDescription>{t('workspace.settings.dangerZoneDescription')}</CardDescription>
                <p className="text-xs text-[var(--text-muted)]">
                  {t('workspace.settings.resetKeepsHint')}
                </p>
              </div>
              <Button
                type="button"
                variant="danger"
                onClick={() => {
                  setResetConfirmText('');
                  setResetOpeningBalances(true);
                  setResetError(null);
                  setResetDialogOpen(true);
                }}
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                <span>{t('workspace.settings.resetButton')}</span>
              </Button>
            </CardHeader>
          </Card>
        ) : null}
      </div>

      {workspaceDetails ? (
        <Dialog
          open={resetDialogOpen}
          onOpenChange={(open) => {
            if (!resetMutation.isPending) {
              setResetDialogOpen(open);
            }
          }}
          title={t('workspace.settings.resetDialogTitle')}
        >
          <form onSubmit={handleConfirmReset} className="space-y-4">
            <div className="flex items-start gap-2.5 rounded-xl border border-[var(--out)]/35 bg-[var(--out-bg)] px-3.5 py-3 text-xs leading-relaxed text-[var(--text)]">
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0 text-[var(--out)]"
                aria-hidden="true"
              />
              <div className="space-y-1">
                <p className="font-medium text-[var(--out)]">
                  {t('workspace.settings.resetWarning')}
                </p>
                <p className="text-[var(--text-muted)]">{t('workspace.settings.resetKeepsHint')}</p>
              </div>
            </div>

            {resetError ? (
              <div
                role="alert"
                className="rounded-xl border border-[var(--out)]/30 bg-[var(--out-bg)] px-3 py-2 text-sm text-[var(--out)]"
              >
                {resetError}
              </div>
            ) : null}

            <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/50 px-3 py-2.5 text-xs font-medium text-[var(--text)] select-none">
              <input
                type="checkbox"
                checked={resetOpeningBalances}
                onChange={(e) => setResetOpeningBalances(e.target.checked)}
                className="h-4 w-4 rounded border-[var(--border)] accent-[var(--accent)]"
              />
              <span>{t('workspace.settings.resetOpeningBalancesLabel')}</span>
            </label>

            <div className="space-y-1.5">
              <label htmlFor="reset-confirm-name" className="block text-sm font-medium">
                {t('workspace.settings.resetConfirmInputLabel', { name: workspaceDetails.name })}
              </label>
              <Input
                id="reset-confirm-name"
                autoFocus
                value={resetConfirmText}
                onChange={(e) => setResetConfirmText(e.target.value)}
                placeholder={t('workspace.settings.resetConfirmInputPlaceholder')}
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                disabled={resetMutation.isPending}
                onClick={() => setResetDialogOpen(false)}
              >
                {t('common.cancel')}
              </Button>
              <Button
                type="submit"
                variant="danger"
                disabled={
                  resetMutation.isPending ||
                  resetConfirmText.trim().toLowerCase() !==
                    workspaceDetails.name.trim().toLowerCase()
                }
              >
                {resetMutation.isPending
                  ? t('workspace.settings.resetting')
                  : t('workspace.settings.resetConfirmAction')}
              </Button>
            </div>
          </form>
        </Dialog>
      ) : null}
    </div>
  );
}
