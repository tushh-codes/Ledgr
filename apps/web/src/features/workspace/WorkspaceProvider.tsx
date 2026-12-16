import { useQuery } from '@tanstack/react-query';
import { AlertCircle } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '@/components/shared/EmptyState';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { QUERY_KEYS } from '@/config/constants';
import { useAuth } from '@/features/auth/auth-context';
import { fetchMe } from '@/lib/api';
import { isUnauthorizedError, triggerUnauthorizedLogout } from '@/lib/auth-session';
import { getSupabaseClient } from '@/lib/supabase';
import { OnboardingWizard } from './OnboardingWizard';
import {
  readStoredWorkspaceId,
  resolveActiveWorkspace,
  WorkspaceContext,
  writeStoredWorkspaceId,
  type WorkspaceContextValue,
  type WorkspaceRow,
} from './workspace-context';

function WorkspaceLoadingScreen() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-[var(--bg)] p-4" aria-busy="true">
      <div className="w-full max-w-md space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-4 w-64" />
        <Skeleton className="h-12 w-full" />
      </div>
    </div>
  );
}

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const { user, signOut } = useAuth();
  const [selectedId, setSelectedId] = useState<string | null>(readStoredWorkspaceId);

  const meQuery = useQuery({
    queryKey: [QUERY_KEYS.ME, user?.id],
    queryFn: fetchMe,
    enabled: Boolean(user?.id),
  });

  const memberships = useMemo(() => meQuery.data?.memberships ?? [], [meQuery.data]);
  const activeWorkspace = useMemo(
    () => resolveActiveWorkspace(memberships, selectedId),
    [memberships, selectedId],
  );

  const workspaceDetailsQuery = useQuery({
    queryKey: [QUERY_KEYS.WORKSPACE, activeWorkspace?.workspaceId],
    enabled: Boolean(activeWorkspace?.workspaceId),
    queryFn: async (): Promise<WorkspaceRow | null> => {
      if (!activeWorkspace) {
        return null;
      }
      const supabase = getSupabaseClient();
      const { data, error } = await supabase
        .from('workspaces')
        .select('*')
        .eq('id', activeWorkspace.workspaceId)
        .single();

      if (error) {
        throw error;
      }
      return data;
    },
  });

  const setActiveWorkspaceId = useCallback((workspaceId: string) => {
    setSelectedId(workspaceId);
    writeStoredWorkspaceId(workspaceId);
  }, []);

  const refetchAll = useCallback(() => {
    void meQuery.refetch();
    void workspaceDetailsQuery.refetch();
  }, [meQuery, workspaceDetailsQuery]);

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      memberships,
      activeWorkspace,
      workspaceDetails: workspaceDetailsQuery.data ?? null,
      isLoading: meQuery.isLoading || workspaceDetailsQuery.isLoading,
      isError: meQuery.isError || workspaceDetailsQuery.isError,
      refetch: refetchAll,
      setActiveWorkspaceId,
    }),
    [
      memberships,
      activeWorkspace,
      workspaceDetailsQuery.data,
      workspaceDetailsQuery.isLoading,
      workspaceDetailsQuery.isError,
      meQuery.isLoading,
      meQuery.isError,
      refetchAll,
      setActiveWorkspaceId,
    ],
  );

  const hasUnauthorizedError =
    (meQuery.isError && isUnauthorizedError(meQuery.error)) ||
    (workspaceDetailsQuery.isError && isUnauthorizedError(workspaceDetailsQuery.error));

  useEffect(() => {
    if (hasUnauthorizedError) {
      void triggerUnauthorizedLogout();
    }
  }, [hasUnauthorizedError]);

  if (meQuery.isLoading || hasUnauthorizedError) {
    return <WorkspaceLoadingScreen />;
  }

  if (meQuery.isError) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[var(--bg)] p-4">
        <div className="w-full max-w-md">
          <EmptyState
            icon={AlertCircle}
            title={t('workspace.loadErrorTitle')}
            description={t('workspace.loadErrorDescription')}
            action={
              <div className="flex flex-wrap items-center justify-center gap-2">
                <Button onClick={() => void meQuery.refetch()}>{t('common.retry')}</Button>
                <Button variant="outline" onClick={() => void signOut()}>
                  {t('common.signOut')}
                </Button>
              </div>
            }
          />
        </div>
      </div>
    );
  }

  if (memberships.length === 0) {
    return (
      <WorkspaceContext.Provider value={value}>
        <OnboardingWizard />
      </WorkspaceContext.Provider>
    );
  }

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}
