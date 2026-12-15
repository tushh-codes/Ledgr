import { QueryClient } from '@tanstack/react-query';
import { QUERY_DEFAULTS } from '@/config/constants';

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: QUERY_DEFAULTS.STALE_TIME_MS,
        gcTime: QUERY_DEFAULTS.GC_TIME_MS,
        retry: QUERY_DEFAULTS.RETRY_COUNT,
        refetchOnWindowFocus: false,
      },
    },
  });
}
