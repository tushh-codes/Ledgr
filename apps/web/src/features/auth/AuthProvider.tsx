import type { Session } from '@supabase/supabase-js';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { hasConfiguredSupabaseEnv } from '@/lib/env';
import { getSupabaseClient } from '@/lib/supabase';
import { AuthContext, type AuthContextValue } from './auth-context';

export function AuthProvider({ children }: { children: ReactNode }) {
  const isConfigured = hasConfiguredSupabaseEnv();
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(isConfigured);
  const [isRecovery, setIsRecovery] = useState<boolean>(false);

  useEffect(() => {
    if (!isConfigured) {
      return undefined;
    }

    const supabase = getSupabaseClient();
    let active = true;

    void supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active) {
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

      if (event === 'PASSWORD_RECOVERY') {
        setIsRecovery(true);
      } else if (event === 'SIGNED_OUT') {
        setIsRecovery(false);
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [isConfigured]);

  const signOut = useCallback(async () => {
    if (!isConfigured) {
      setSession(null);
      return;
    }
    const supabase = getSupabaseClient();
    await supabase.auth.signOut();
    setSession(null);
    setIsRecovery(false);
  }, [isConfigured]);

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
