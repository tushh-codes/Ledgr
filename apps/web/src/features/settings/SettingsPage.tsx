import { zodResolver } from '@hookform/resolvers/zod';
import { UpdateWorkspaceSettingsSchema, type UpdateWorkspaceSettingsInput } from '@ledgr/shared';
import { useQueryClient } from '@tanstack/react-query';
import { Lock } from 'lucide-react';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { PageHeader } from '@/components/shared/PageHeader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { MAX_STAFF_BACKDATE_DAYS, QUERY_KEYS } from '@/config/constants';
import { TextField } from '@/features/auth/TextField';
import { useAuth } from '@/features/auth/auth-context';
import { usePermissions } from '@/features/workspace/usePermissions';
import { useWorkspace } from '@/features/workspace/workspace-context';
import { getSupabaseClient } from '@/lib/supabase';

export function SettingsPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { activeWorkspace, workspaceDetails, isLoading } = useWorkspace();
  const { canManageWorkspaceSettings } = usePermissions();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm({
    resolver: zodResolver(UpdateWorkspaceSettingsSchema),
    defaultValues: {
      name: workspaceDetails?.name ?? '',
      staffBackdateDays: workspaceDetails?.staff_backdate_days ?? 0,
    },
  });

  useEffect(() => {
    if (workspaceDetails) {
      reset({
        name: workspaceDetails.name,
        staffBackdateDays: workspaceDetails.staff_backdate_days,
      });
    }
  }, [workspaceDetails, reset]);

  async function onSubmit(values: UpdateWorkspaceSettingsInput) {
    if (!activeWorkspace || !canManageWorkspaceSettings) {
      return;
    }

    const supabase = getSupabaseClient();
    const { error } = await supabase
      .from('workspaces')
      .update({
        name: values.name,
        staff_backdate_days: values.staffBackdateDays,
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

      <Card className="max-w-2xl">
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
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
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
                <TextField
                  label={t('workspace.settings.backdateDaysLabel')}
                  type="number"
                  min={0}
                  max={MAX_STAFF_BACKDATE_DAYS}
                  disabled={!canManageWorkspaceSettings}
                  error={
                    errors.staffBackdateDays?.message
                      ? t(errors.staffBackdateDays.message, { max: MAX_STAFF_BACKDATE_DAYS })
                      : undefined
                  }
                  {...register('staffBackdateDays')}
                />
                <p className="text-xs text-[var(--text-muted)]">
                  {t('workspace.settings.backdateDaysHint')}
                </p>
              </div>

              <div className="flex items-center justify-between border-t border-[var(--border)] pt-4">
                <span className="text-xs text-[var(--text-muted)]">
                  {t('workspace.settings.currencyLabel')}: {workspaceDetails.currency}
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
    </div>
  );
}
