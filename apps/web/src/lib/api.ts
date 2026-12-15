import {
  API_ROUTES,
  ApiErrorResponseSchema,
  MeResponseSchema,
  type MeResponse,
} from '@ledgr/shared';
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

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const { VITE_API_URL } = getWebEnv();
  const supabase = getSupabaseClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();

  const headers = new Headers(init.headers);
  if (session?.access_token) {
    headers.set('Authorization', `Bearer ${session.access_token}`);
  }
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(`${VITE_API_URL}${path}`, {
    ...init,
    headers,
  });

  if (!response.ok) {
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

  return (await response.json()) as T;
}

export async function fetchMe(): Promise<MeResponse> {
  const data = await apiFetch<unknown>(API_ROUTES.ME);
  return MeResponseSchema.parse(data);
}
