import { API_ERROR_CODES, HTTP_STATUS, WEB_ROUTES } from '@ledgr/shared';
import { QueryClientProvider, useQuery } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '@/features/auth/AuthProvider';
import { ProtectedRoute, PublicOnlyRoute } from '@/features/auth/RouteGuards';
import { WorkspaceProvider } from '@/features/workspace/WorkspaceProvider';
import { resetUnauthorizedLogoutState } from '@/lib/auth-session';
import i18n from '@/lib/i18n';
import { createQueryClient } from '@/lib/query-client';

const mockGetSession = vi.fn();
const mockRefreshSession = vi.fn();
const mockSignOut = vi.fn();
const mockOnAuthStateChange = vi.fn();
const mockToastError = vi.fn();

vi.mock('sonner', () => ({
  toast: {
    error: (...args: unknown[]) => mockToastError(...args),
    success: vi.fn(),
  },
}));

vi.mock('@/lib/env', () => ({
  hasConfiguredSupabaseEnv: () => true,
  getWebEnv: () => ({
    VITE_SUPABASE_URL: 'https://example.supabase.co',
    VITE_SUPABASE_ANON_KEY: 'test-anon-key',
    VITE_API_URL: 'http://localhost:4000',
  }),
}));

vi.mock('@/lib/supabase', () => ({
  getSupabaseClient: () => ({
    auth: {
      getSession: mockGetSession,
      refreshSession: mockRefreshSession,
      signOut: mockSignOut,
      onAuthStateChange: mockOnAuthStateChange,
    },
    from: () => ({
      select: () => ({
        eq: () => ({
          single: async () => ({ data: null, error: null }),
        }),
      }),
    }),
  }),
}));

describe('Unauthorized auto-logout integration', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    resetUnauthorizedLogoutState();
    vi.clearAllMocks();
    mockSignOut.mockResolvedValue({ error: null });
    mockOnAuthStateChange.mockReturnValue({
      data: { subscription: { unsubscribe: vi.fn() } },
    });
  });

  afterEach(() => {
    cleanup();
    globalThis.fetch = originalFetch;
    resetUnauthorizedLogoutState();
  });

  function renderProtectedApp(initialPath = '/app/transactions') {
    const queryClient = createQueryClient();
    return render(
      <I18nextProvider i18n={i18n}>
        <QueryClientProvider client={queryClient}>
          <MemoryRouter initialEntries={[initialPath]}>
            <AuthProvider>
              <Routes>
                <Route element={<PublicOnlyRoute />}>
                  <Route path={WEB_ROUTES.LOGIN} element={<div>Login Page Screen</div>} />
                </Route>
                <Route element={<ProtectedRoute />}>
                  <Route
                    path={WEB_ROUTES.APP}
                    element={
                      <WorkspaceProvider>
                        <div>Protected Workspace Content</div>
                      </WorkspaceProvider>
                    }
                  >
                    <Route path="transactions" element={<div>Transactions Route</div>} />
                  </Route>
                </Route>
              </Routes>
            </AuthProvider>
          </MemoryRouter>
        </QueryClientProvider>
      </I18nextProvider>,
    );
  }

  it('logs out automatically and redirects to login when /api/me returns 401 without showing retry screen', async () => {
    mockGetSession.mockResolvedValue({
      data: {
        session: {
          access_token: 'stale-token',
          user: { id: 'user-1', email: 'owner@ledgr.app' },
        },
      },
      error: null,
    });
    mockRefreshSession.mockResolvedValue({
      data: { session: null },
      error: { message: 'Session expired' },
    });

    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          error: {
            code: API_ERROR_CODES.UNAUTHORIZED,
            message: 'Invalid or expired session token',
          },
        }),
        { status: HTTP_STATUS.UNAUTHORIZED },
      ),
    ) as typeof fetch;

    renderProtectedApp('/app/transactions');

    await waitFor(() => {
      expect(screen.getByText('Login Page Screen')).toBeInTheDocument();
    });

    expect(mockSignOut).toHaveBeenCalledWith({ scope: 'local' });
    expect(mockToastError).toHaveBeenCalledWith('Your session expired. Please sign in again.');
    expect(screen.queryByRole('button', { name: /try again/i })).not.toBeInTheDocument();
  });

  it('keeps retry and sign-out controls for non-401 server errors', async () => {
    mockGetSession.mockResolvedValue({
      data: {
        session: {
          access_token: 'valid-token',
          user: { id: 'user-1', email: 'owner@ledgr.app' },
        },
      },
      error: null,
    });

    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          error: { code: API_ERROR_CODES.INTERNAL_ERROR, message: 'Database unavailable' },
        }),
        { status: HTTP_STATUS.INTERNAL_SERVER_ERROR },
      ),
    ) as typeof fetch;

    renderProtectedApp('/app/transactions');

    expect(
      await screen.findByRole('button', { name: /try again/i }, { timeout: 3000 }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /sign out/i })).toBeInTheDocument();
    expect(mockSignOut).not.toHaveBeenCalled();
    expect(screen.queryByText('Login Page Screen')).not.toBeInTheDocument();
  });

  it('auto-logouts without retrying when a Supabase query fails with PGRST301 (JWT expired)', async () => {
    mockGetSession.mockResolvedValue({
      data: {
        session: {
          access_token: 'expired-jwt',
          user: { id: 'user-1', email: 'owner@ledgr.app' },
        },
      },
      error: null,
    });

    const queryFn = vi.fn().mockRejectedValue({
      code: 'PGRST301',
      message: 'JWT expired',
    });

    function ProtectedSupabaseConsumer() {
      const { isError } = useQuery({
        queryKey: ['test-supabase-query'],
        queryFn,
      });
      return <div>{isError ? 'Error State' : 'Active View'}</div>;
    }

    const queryClient = createQueryClient();
    render(
      <I18nextProvider i18n={i18n}>
        <QueryClientProvider client={queryClient}>
          <MemoryRouter initialEntries={['/app']}>
            <AuthProvider>
              <Routes>
                <Route element={<PublicOnlyRoute />}>
                  <Route path={WEB_ROUTES.LOGIN} element={<div>Login Page Screen</div>} />
                </Route>
                <Route element={<ProtectedRoute />}>
                  <Route path={WEB_ROUTES.APP} element={<ProtectedSupabaseConsumer />} />
                </Route>
              </Routes>
            </AuthProvider>
          </MemoryRouter>
        </QueryClientProvider>
      </I18nextProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('Login Page Screen')).toBeInTheDocument();
    });

    expect(queryFn).toHaveBeenCalledTimes(1);
    expect(mockSignOut).toHaveBeenCalledWith({ scope: 'local' });
    expect(mockToastError).toHaveBeenCalledWith('Your session expired. Please sign in again.');
  });
});
