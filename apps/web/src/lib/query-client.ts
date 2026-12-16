import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { QUERY_DEFAULTS } from '@/config/constants';
import { isUnauthorizedError, triggerUnauthorizedLogout } from './auth-session';

function handleGlobalQueryError(error: unknown): void {
  if (isUnauthorizedError(error)) {
    void triggerUnauthorizedLogout();
  }
}

export function createQueryClient(): QueryClient {
  return new QueryClient({
    queryCache: new QueryCache({
      onError: handleGlobalQueryError,
    }),
    mutationCache: new MutationCache({
      onError: handleGlobalQueryError,
    }),
    defaultOptions: {
      queries: {
        staleTime: QUERY_DEFAULTS.STALE_TIME_MS,
        gcTime: QUERY_DEFAULTS.GC_TIME_MS,
        retry: (failureCount, error) => {
          if (isUnauthorizedError(error)) {
            return false;
          }
          return failureCount < QUERY_DEFAULTS.RETRY_COUNT;
        },
        refetchOnWindowFocus: false,
      },
    },
  });
}
