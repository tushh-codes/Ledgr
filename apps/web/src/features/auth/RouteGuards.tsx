import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { Skeleton } from '@/components/ui/skeleton';
import { WEB_ROUTES } from '@/config/constants';
import { useAuth } from './auth-context';
import { extractAuthCallbackError } from './auth-errors';

function AuthLoadingScreen() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-[var(--bg)] p-4" aria-busy="true">
      <div className="w-full max-w-md space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6">
        <Skeleton className="h-6 w-32" />
        <Skeleton className="h-4 w-56" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
      </div>
    </div>
  );
}

export function ProtectedRoute() {
  const { user, isLoading, isRecovery } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return <AuthLoadingScreen />;
  }

  if (isRecovery) {
    return <Navigate to={WEB_ROUTES.RESET_PASSWORD} replace />;
  }

  if (!user) {
    const callbackError = extractAuthCallbackError(location.search, location.hash);
    if (callbackError) {
      return (
        <Navigate
          to={{
            pathname: WEB_ROUTES.LOGIN,
            search: location.search,
            hash: location.hash,
          }}
          replace
        />
      );
    }

    return (
      <Navigate
        to={WEB_ROUTES.LOGIN}
        replace
        state={{ from: `${location.pathname}${location.search}` }}
      />
    );
  }

  return <Outlet />;
}

export function PublicOnlyRoute() {
  const { user, isLoading, isRecovery } = useAuth();

  if (isLoading) {
    return <AuthLoadingScreen />;
  }

  if (user && !isRecovery) {
    return <Navigate to={WEB_ROUTES.APP} replace />;
  }

  return <Outlet />;
}
