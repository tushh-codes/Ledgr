import {
  API_ERROR_CODES,
  AUTH_SESSION_CONSTANTS,
  HTTP_STATUS,
  SUPABASE_UNAUTHORIZED_CODES,
  UNAUTHORIZED_MESSAGE_PATTERNS,
} from '@/config/constants';
import { hasConfiguredSupabaseEnv } from './env';
import { getSupabaseClient } from './supabase';

type UnauthorizedHandler = () => Promise<void> | void;

let registeredHandler: UnauthorizedHandler | null = null;
let unauthorizedInFlight: Promise<void> | null = null;
let lastUnauthorizedAt = 0;

/**
 * Checks whether an unknown API, fetch, or Supabase error represents an
 * unauthenticated / expired / invalid session (401) rather than a role 403.
 */
export function isUnauthorizedError(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }

  const record = error as {
    status?: unknown;
    statusCode?: unknown;
    code?: unknown;
    message?: unknown;
  };

  if (
    record.status === HTTP_STATUS.UNAUTHORIZED ||
    record.statusCode === HTTP_STATUS.UNAUTHORIZED
  ) {
    return true;
  }

  if (typeof record.code === 'string') {
    if (record.code === API_ERROR_CODES.UNAUTHORIZED) {
      return true;
    }
    if ((SUPABASE_UNAUTHORIZED_CODES as readonly string[]).includes(record.code)) {
      return true;
    }
  }

  if (typeof record.message === 'string') {
    const normalized = record.message.toLowerCase();
    return UNAUTHORIZED_MESSAGE_PATTERNS.some((pattern) => normalized.includes(pattern));
  }

  return false;
}

/**
 * Registers the app-level callback (typically mounted in AuthProvider) that
 * clears React Query cache, clears local auth state, and redirects to login.
 */
export function registerUnauthorizedHandler(handler: UnauthorizedHandler): () => void {
  registeredHandler = handler;
  return () => {
    if (registeredHandler === handler) {
      registeredHandler = null;
    }
  };
}

/**
 * Resets the deduplication cooldown after a user signs back in.
 */
export function resetUnauthorizedLogoutState(): void {
  unauthorizedInFlight = null;
  lastUnauthorizedAt = 0;
}

/**
 * Deduplicates concurrent 401/JWT-expired errors so logout, cache clear,
 * toast feedback, and redirect run once cleanly.
 */
export function triggerUnauthorizedLogout(): Promise<void> {
  if (unauthorizedInFlight) {
    return unauthorizedInFlight;
  }

  const now = Date.now();
  if (
    lastUnauthorizedAt > 0 &&
    now - lastUnauthorizedAt < AUTH_SESSION_CONSTANTS.UNAUTHORIZED_DEDUP_WINDOW_MS
  ) {
    return Promise.resolve();
  }

  unauthorizedInFlight = (async () => {
    lastUnauthorizedAt = Date.now();
    try {
      if (registeredHandler) {
        await registeredHandler();
        return;
      }

      if (hasConfiguredSupabaseEnv()) {
        await getSupabaseClient()
          .auth.signOut({ scope: 'local' })
          .catch(() => undefined);
      }
    } finally {
      unauthorizedInFlight = null;
    }
  })();

  return unauthorizedInFlight;
}
