import { API_ERROR_CODES, HTTP_STATUS } from '@ledgr/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiClientError, apiFetch } from './api';
import { downloadApiFile } from './downloads';
import {
  isUnauthorizedError,
  registerUnauthorizedHandler,
  resetUnauthorizedLogoutState,
  triggerUnauthorizedLogout,
} from './auth-session';

const mockGetSession = vi.fn();
const mockRefreshSession = vi.fn();
const mockSignOut = vi.fn();

vi.mock('./supabase', () => ({
  getSupabaseClient: () => ({
    auth: {
      getSession: mockGetSession,
      refreshSession: mockRefreshSession,
      signOut: mockSignOut,
    },
  }),
}));

vi.mock('./env', () => ({
  hasConfiguredSupabaseEnv: () => true,
  getWebEnv: () => ({
    VITE_SUPABASE_URL: 'https://example.supabase.co',
    VITE_SUPABASE_ANON_KEY: 'test-anon-key',
    VITE_API_URL: 'http://localhost:4000',
  }),
}));

describe('isUnauthorizedError', () => {
  it('detects API 401 errors and Supabase JWT/session expiry codes', () => {
    expect(
      isUnauthorizedError(
        new ApiClientError(HTTP_STATUS.UNAUTHORIZED, API_ERROR_CODES.UNAUTHORIZED, 'Expired'),
      ),
    ).toBe(true);
    expect(isUnauthorizedError({ status: 401 })).toBe(true);
    expect(isUnauthorizedError({ statusCode: 401 })).toBe(true);
    expect(isUnauthorizedError({ code: 'PGRST301', message: 'JWT expired' })).toBe(true);
    expect(isUnauthorizedError({ code: 'PGRST302' })).toBe(true);
    expect(isUnauthorizedError({ code: 'session_not_found' })).toBe(true);
    expect(isUnauthorizedError(new Error('JWT expired'))).toBe(true);
  });

  it('does not misclassify RBAC 403 forbidden or network errors as unauthorized', () => {
    expect(
      isUnauthorizedError(
        new ApiClientError(HTTP_STATUS.FORBIDDEN, API_ERROR_CODES.FORBIDDEN, 'Forbidden'),
      ),
    ).toBe(false);
    expect(
      isUnauthorizedError({
        status: 403,
        code: '42501',
        message: 'new row violates row-level security policy',
      }),
    ).toBe(false);
    expect(isUnauthorizedError(new Error('Network request failed'))).toBe(false);
    expect(isUnauthorizedError(null)).toBe(false);
  });
});

describe('triggerUnauthorizedLogout', () => {
  afterEach(() => {
    resetUnauthorizedLogoutState();
  });

  it('deduplicates concurrent unauthorized logout calls into a single invocation', async () => {
    let resolveHandler!: () => void;
    const handler = vi
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise<void>((resolve) => {
            resolveHandler = resolve;
          }),
      )
      .mockResolvedValueOnce(undefined);

    const unregister = registerUnauthorizedHandler(handler);

    const p1 = triggerUnauthorizedLogout();
    const p2 = triggerUnauthorizedLogout();
    const p3 = triggerUnauthorizedLogout();

    expect(handler).toHaveBeenCalledTimes(1);
    resolveHandler();
    await Promise.all([p1, p2, p3]);

    // Subsequent call inside cooldown window should also be skipped.
    await triggerUnauthorizedLogout();
    expect(handler).toHaveBeenCalledTimes(1);

    // After sign-in resets the cooldown, a new expiration triggers normally again.
    resetUnauthorizedLogoutState();
    await triggerUnauthorizedLogout();
    expect(handler).toHaveBeenCalledTimes(2);

    unregister();
  });
});

describe('apiFetch 401 refresh and auto-logout', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    resetUnauthorizedLogoutState();
    vi.clearAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    resetUnauthorizedLogoutState();
  });

  it('refreshes token once on 401 and retries successfully without logging out', async () => {
    mockGetSession.mockResolvedValue({
      data: { session: { access_token: 'expired-token' } },
    });
    mockRefreshSession.mockResolvedValue({
      data: { session: { access_token: 'fresh-token' } },
      error: null,
    });

    const unauthorizedHandler = vi.fn();
    const unregister = registerUnauthorizedHandler(unauthorizedHandler);

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: { code: API_ERROR_CODES.UNAUTHORIZED, message: 'Expired' },
          }),
          { status: HTTP_STATUS.UNAUTHORIZED },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true }), { status: HTTP_STATUS.OK }),
      );
    globalThis.fetch = fetchMock as typeof fetch;

    const result = await apiFetch<{ ok: boolean }>('/api/me');
    expect(result).toEqual({ ok: true });
    expect(mockRefreshSession).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(unauthorizedHandler).not.toHaveBeenCalled();

    unregister();
  });

  it('triggers automatic logout when refresh fails after 401', async () => {
    mockGetSession.mockResolvedValue({
      data: { session: { access_token: 'dead-token' } },
    });
    mockRefreshSession.mockResolvedValue({
      data: { session: null },
      error: { message: 'Invalid Refresh Token' },
    });

    const unauthorizedHandler = vi.fn();
    const unregister = registerUnauthorizedHandler(unauthorizedHandler);

    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          error: { code: API_ERROR_CODES.UNAUTHORIZED, message: 'Invalid token' },
        }),
        { status: HTTP_STATUS.UNAUTHORIZED },
      ),
    ) as typeof fetch;

    await expect(apiFetch('/api/me')).rejects.toMatchObject({
      status: HTTP_STATUS.UNAUTHORIZED,
      code: API_ERROR_CODES.UNAUTHORIZED,
    });

    expect(mockRefreshSession).toHaveBeenCalledTimes(1);
    expect(unauthorizedHandler).toHaveBeenCalledTimes(1);

    unregister();
  });

  it('does not refresh or trigger logout on non-401 server errors', async () => {
    mockGetSession.mockResolvedValue({
      data: { session: { access_token: 'valid-token' } },
    });

    const unauthorizedHandler = vi.fn();
    const unregister = registerUnauthorizedHandler(unauthorizedHandler);

    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          error: { code: API_ERROR_CODES.INTERNAL_ERROR, message: 'Server error' },
        }),
        { status: HTTP_STATUS.INTERNAL_SERVER_ERROR },
      ),
    ) as typeof fetch;

    await expect(apiFetch('/api/me')).rejects.toMatchObject({
      status: HTTP_STATUS.INTERNAL_SERVER_ERROR,
    });

    expect(mockRefreshSession).not.toHaveBeenCalled();
    expect(unauthorizedHandler).not.toHaveBeenCalled();

    unregister();
  });

  it('triggers automatic logout when downloadApiFile encounters persistent 401', async () => {
    mockGetSession.mockResolvedValue({
      data: { session: { access_token: 'dead-token' } },
    });
    mockRefreshSession.mockResolvedValue({
      data: { session: null },
      error: { message: 'Session expired' },
    });

    const unauthorizedHandler = vi.fn();
    const unregister = registerUnauthorizedHandler(unauthorizedHandler);

    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          error: { code: API_ERROR_CODES.UNAUTHORIZED, message: 'Unauthorized export' },
        }),
        { status: HTTP_STATUS.UNAUTHORIZED },
      ),
    ) as typeof fetch;

    await expect(downloadApiFile('/api/workspaces/w1/exports', 'report.pdf')).rejects.toMatchObject(
      {
        status: HTTP_STATUS.UNAUTHORIZED,
        code: API_ERROR_CODES.UNAUTHORIZED,
      },
    );

    expect(mockRefreshSession).toHaveBeenCalledTimes(1);
    expect(unauthorizedHandler).toHaveBeenCalledTimes(1);

    unregister();
  });
});
