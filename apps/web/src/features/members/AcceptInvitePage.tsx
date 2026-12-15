import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { WEB_ROUTES } from '@/config/constants';
import { AuthShell } from '@/features/auth/AuthShell';
import { useAuth } from '@/features/auth/auth-context';
import { writeStoredWorkspaceId } from '@/features/workspace/workspace-context';
import { useAcceptInvite } from './api';

export function AcceptInvitePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, isLoading } = useAuth();
  const acceptMutation = useAcceptInvite();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const token = searchParams.get('token') ?? '';

  async function handleAccept() {
    setErrorMsg(null);
    try {
      const workspaceId = await acceptMutation.mutateAsync(token);
      writeStoredWorkspaceId(workspaceId);
      toast.success(t('members.acceptedToast'));
      navigate(WEB_ROUTES.APP, { replace: true });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t('members.missingToken'));
    }
  }

  return (
    <AuthShell title={t('members.acceptTitle')} subtitle={t('members.acceptSubtitle')}>
      {!token ? (
        <p className="text-sm text-[var(--out)]">{t('members.missingToken')}</p>
      ) : isLoading ? (
        <p className="text-sm text-[var(--text-muted)]">{t('common.loading')}</p>
      ) : !user ? (
        <div className="space-y-4">
          <p className="text-sm text-[var(--text-muted)]">{t('members.signInToAccept')}</p>
          <div className="flex gap-2">
            <Link
              to={WEB_ROUTES.LOGIN}
              state={{ from: `${WEB_ROUTES.ACCEPT_INVITE}?token=${token}` }}
              className="flex-1"
            >
              <Button className="w-full">{t('auth.signInButton')}</Button>
            </Link>
            <Link to={WEB_ROUTES.SIGNUP} className="flex-1">
              <Button variant="outline" className="w-full">
                {t('auth.signUpButton')}
              </Button>
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {errorMsg ? (
            <div
              role="alert"
              className="rounded-xl border border-[var(--out)]/30 bg-[var(--out-bg)] px-3 py-2 text-sm text-[var(--out)]"
            >
              {errorMsg}
            </div>
          ) : null}
          <Button
            className="w-full"
            disabled={acceptMutation.isPending}
            onClick={() => void handleAccept()}
          >
            {acceptMutation.isPending ? t('members.accepting') : t('members.acceptButton')}
          </Button>
        </div>
      )}
    </AuthShell>
  );
}
