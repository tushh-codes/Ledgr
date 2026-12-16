import {
  API_ROUTES,
  ApiErrorResponseSchema,
  HTTP_STATUS,
  MeResponseSchema,
  type MeResponse,
} from '@ledgr/shared';
import { triggerUnauthorizedLogout } from './auth-session';
import { getWebEnv } from './env';
import { getSupabaseClient } from './supabase';

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
    this.name = 'ApiClientError';
  }
}

let refreshInFlight: Promise<string | null> | null = null;

async function refreshAccessTokenSingleFlight(): Promise<string | null> {
  if (refreshInFlight) {
    return refreshInFlight;
  }

  refreshInFlight = (async () => {
    try {
      const supabase = getSupabaseClient();
      if (typeof supabase.auth.refreshSession !== 'function') {
        return null;
      }
      const { data, error } = await supabase.auth.refreshSession();
      if (error || !data.session?.access_token) {
        return null;
      }
      return data.session.access_token;
    } catch {
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

async function throwApiResponseError(response: Response): Promise<never> {
  const rawBody: unknown = await response.json().catch(() => null);
  const parsedError = ApiErrorResponseSchema.safeParse(rawBody);
  if (parsedError.success) {
    throw new ApiClientError(
      response.status,
      parsedError.data.error.code,
      parsedError.data.error.message,
    );
  }
  throw new ApiClientError(response.status, 'API_ERROR', response.statusText || 'Request failed');
}

function buildAuthHeaders(init: RequestInit, accessToken: string | undefined): Headers {
  const headers = new Headers(init.headers);
  if (accessToken) {
    headers.set('Authorization', `Bearer ${accessToken}`);
  }
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return headers;
}

/**
 * Executes an authenticated request to the Express API. On HTTP 401, attempts
 * one coalesced token refresh and retry; if still unauthorized, triggers
 * automatic logout and throws ApiClientError.
 */
export async function fetchWithAuthRetry(path: string, init: RequestInit = {}): Promise<Response> {
  const { VITE_API_URL } = getWebEnv();
  const supabase = getSupabaseClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();

  const requestUrl = `${VITE_API_URL}${path}`;
  let response = await fetch(requestUrl, {
    ...init,
    headers: buildAuthHeaders(init, session?.access_token),
  });

  if (response.status === HTTP_STATUS.UNAUTHORIZED) {
    const refreshedToken = await refreshAccessTokenSingleFlight();
    if (refreshedToken) {
      response = await fetch(requestUrl, {
        ...init,
        headers: buildAuthHeaders(init, refreshedToken),
      });
    }
  }

  if (!response.ok) {
    if (response.status === HTTP_STATUS.UNAUTHORIZED) {
      void triggerUnauthorizedLogout();
    }
    await throwApiResponseError(response);
  }

  return response;
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetchWithAuthRetry(path, init);
  return (await response.json()) as T;
}

export async function fetchMe(): Promise<MeResponse> {
  const data = await apiFetch<unknown>(API_ROUTES.ME);
  return MeResponseSchema.parse(data);
}
