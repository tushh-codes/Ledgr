import type { Session } from '@supabase/supabase-js';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { PUBLIC_AUTH_ROUTES, WEB_ROUTES } from '@/config/constants';
import { registerUnauthorizedHandler, resetUnauthorizedLogoutState } from '@/lib/auth-session';
import { hasConfiguredSupabaseEnv } from '@/lib/env';
import { getSupabaseClient } from '@/lib/supabase';
import { AuthContext, type AuthContextValue } from './auth-context';

export function AuthProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const isConfigured = hasConfiguredSupabaseEnv();
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(isConfigured);
  const [isRecovery, setIsRecovery] = useState<boolean>(false);

  const locationRef = useRef({
    pathname: location.pathname,
    fullPath: `${location.pathname}${location.search}`,
  });

  useEffect(() => {
    locationRef.current = {
      pathname: location.pathname,
      fullPath: `${location.pathname}${location.search}`,
    };
  }, [location.pathname, location.search]);

  useEffect(() => {
    return registerUnauthorizedHandler(async () => {
      if (isConfigured) {
        const supabase = getSupabaseClient();
        await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined);
      }

      queryClient.clear();
      setSession(null);
      setIsRecovery(false);
      setIsLoading(false);

      const { pathname, fullPath } = locationRef.current;
      if (!PUBLIC_AUTH_ROUTES.includes(pathname)) {
        toast.error(t('auth.sessionExpiredToast'));
        navigate(WEB_ROUTES.LOGIN, {
          replace: true,
          state: { from: fullPath },
        });
      }
    });
  }, [isConfigured, navigate, queryClient, t]);

  useEffect(() => {
    if (!isConfigured) {
      return undefined;
    }

    const supabase = getSupabaseClient();
    let active = true;

    void supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (!active) {
          return;
        }
        if (error) {
          setSession(null);
          setIsLoading(false);
          return;
        }
        setSession(data.session);
        setIsLoading(false);
      })
      .catch(() => {
        if (active) {
          setSession(null);
          setIsLoading(false);
        }
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!active) {
        return;
      }
      setSession(nextSession);
      setIsLoading(false);

      if (event === 'SIGNED_IN') {
        resetUnauthorizedLogoutState();
      } else if (event === 'PASSWORD_RECOVERY') {
        setIsRecovery(true);
      } else if (event === 'SIGNED_OUT') {
        setIsRecovery(false);
        queryClient.clear();
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [isConfigured, queryClient]);

  const signOut = useCallback(async () => {
    try {
      if (isConfigured) {
        const supabase = getSupabaseClient();
        await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined);
      }
    } finally {
      queryClient.clear();
      setSession(null);
      setIsRecovery(false);
    }
  }, [isConfigured, queryClient]);

  const clearRecovery = useCallback(() => {
    setIsRecovery(false);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      isLoading,
      isRecovery,
      signOut,
      clearRecovery,
    }),
    [session, isLoading, isRecovery, signOut, clearRecovery],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
