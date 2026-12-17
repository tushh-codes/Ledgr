import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '@/app/theme';
import { AuthContext } from '@/features/auth/auth-context';
import { WorkspaceContext } from '@/features/workspace/workspace-context';
import i18n from '@/lib/i18n';
import { SettingsPage } from './SettingsPage';

const WORKSPACE_ID = '11111111-1111-4111-8111-111111111111';
const USER_ID = '22222222-2222-4222-8222-222222222222';

const mockUpdate = vi.fn();
const mockRpc = vi.fn();
const mockToastSuccess = vi.fn();
const mockToastError = vi.fn();

vi.mock('sonner', () => ({
  toast: {
    success: (...args: unknown[]) => mockToastSuccess(...args),
    error: (...args: unknown[]) => mockToastError(...args),
  },
}));

vi.mock('@/lib/supabase', () => ({
  getSupabaseClient: () => ({
    rpc: mockRpc,
    from: (table: string) => {
      if (table === 'account_balances') {
        return {
          select: () => ({
            eq: () => ({
              order: () => ({
                order: async () => ({ data: [], error: null }),
              }),
            }),
          }),
        };
      }
      if (table === 'profiles') {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: { id: USER_ID, full_name: 'Tushar' },
                error: null,
              }),
            }),
          }),
          update: (payload: unknown) => ({
            eq: async () => {
              mockUpdate(table, payload);
              return { error: null };
            },
          }),
        };
      }
      if (table === 'workspaces') {
        return {
          update: (payload: unknown) => ({
            eq: async () => {
              mockUpdate(table, payload);
              return { error: null };
            },
          }),
        };
      }
      return {};
    },
  }),
}));

describe('SettingsPage without staff rules', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('hides staff backdate limits and saves business name and financial year start month', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <I18nextProvider i18n={i18n}>
        <ThemeProvider>
          <QueryClientProvider client={queryClient}>
            <MemoryRouter>
              <AuthContext.Provider
                value={{
                  session: null,
                  user: { id: USER_ID, email: 'owner@ledgr.app' } as never,
                  isLoading: false,
                  isRecovery: false,
                  signOut: vi.fn(),
                  clearRecovery: vi.fn(),
                }}
              >
                <WorkspaceContext.Provider
                  value={{
                    memberships: [
                      { workspaceId: WORKSPACE_ID, role: 'owner', workspaceName: 'Shop' },
                    ],
                    activeWorkspace: {
                      workspaceId: WORKSPACE_ID,
                      role: 'owner',
                      workspaceName: 'Shop',
                    },
                    workspaceDetails: {
                      id: WORKSPACE_ID,
                      name: 'Daily Ledger',
                      currency: 'INR',
                      fy_start_month: 4,
                      staff_backdate_days: 0,
                      created_by: USER_ID,
                      created_at: '2026-12-01T00:00:00Z',
                      updated_at: '2026-12-01T00:00:00Z',
                    },
                    isLoading: false,
                    isError: false,
                    refetch: vi.fn(),
                    setActiveWorkspaceId: vi.fn(),
                  }}
                >
                  <SettingsPage />
                </WorkspaceContext.Provider>
              </AuthContext.Provider>
            </MemoryRouter>
          </QueryClientProvider>
        </ThemeProvider>
      </I18nextProvider>,
    );

    expect(screen.queryByText(/staff backdate limit/i)).not.toBeInTheDocument();
    expect(screen.getByLabelText(/financial year starts in/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/default account for quick-add/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/business name/i), {
      target: { value: 'Ganesh Mart' },
    });
    fireEvent.change(screen.getByLabelText(/financial year starts in/i), {
      target: { value: '1' },
    });
    fireEvent.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(() => {
      expect(mockUpdate).toHaveBeenCalledWith('workspaces', {
        name: 'Ganesh Mart',
        fy_start_month: 1,
      });
      expect(mockToastSuccess).toHaveBeenCalled();
    });
  });

  it('requires exact workspace name confirmation before resetting all data as owner', async () => {
    mockRpc.mockResolvedValueOnce({
      data: { voided_transactions: 14, voided_party_entries: 3, reopened_days: 2 },
      error: null,
    });

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <I18nextProvider i18n={i18n}>
        <ThemeProvider>
          <QueryClientProvider client={queryClient}>
            <MemoryRouter>
              <AuthContext.Provider
                value={{
                  session: null,
                  user: { id: USER_ID, email: 'owner@ledgr.app' } as never,
                  isLoading: false,
                  isRecovery: false,
                  signOut: vi.fn(),
                  clearRecovery: vi.fn(),
                }}
              >
                <WorkspaceContext.Provider
                  value={{
                    memberships: [
                      { workspaceId: WORKSPACE_ID, role: 'owner', workspaceName: 'Daily Ledger' },
                    ],
                    activeWorkspace: {
                      workspaceId: WORKSPACE_ID,
                      role: 'owner',
                      workspaceName: 'Daily Ledger',
                    },
                    workspaceDetails: {
                      id: WORKSPACE_ID,
                      name: 'Daily Ledger',
                      currency: 'INR',
                      fy_start_month: 4,
                      staff_backdate_days: 0,
                      created_by: USER_ID,
                      created_at: '2026-12-01T00:00:00Z',
                      updated_at: '2026-12-01T00:00:00Z',
                    },
                    isLoading: false,
                    isError: false,
                    refetch: vi.fn(),
                    setActiveWorkspaceId: vi.fn(),
                  }}
                >
                  <SettingsPage />
                </WorkspaceContext.Provider>
              </AuthContext.Provider>
            </MemoryRouter>
          </QueryClientProvider>
        </ThemeProvider>
      </I18nextProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: /reset all data/i }));
    const confirmBtn = screen.getByRole('button', { name: /yes, reset all data/i });
    expect(confirmBtn).toBeDisabled();

    fireEvent.change(screen.getByLabelText(/type "daily ledger" to confirm/i), {
      target: { value: 'Wrong Name' },
    });
    expect(confirmBtn).toBeDisabled();

    fireEvent.change(screen.getByLabelText(/type "daily ledger" to confirm/i), {
      target: { value: 'Daily Ledger' },
    });
    expect(confirmBtn).toBeEnabled();

    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(mockRpc).toHaveBeenCalledWith('reset_workspace_data', {
        p_workspace_id: WORKSPACE_ID,
        p_confirmation_name: 'Daily Ledger',
        p_reset_opening_balances: true,
      });
      expect(mockToastSuccess).toHaveBeenCalled();
    });
  });

  it('hides Danger Zone reset option for non-owner roles', () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <I18nextProvider i18n={i18n}>
        <ThemeProvider>
          <QueryClientProvider client={queryClient}>
            <MemoryRouter>
              <AuthContext.Provider
                value={{
                  session: null,
                  user: { id: USER_ID, email: 'admin@ledgr.app' } as never,
                  isLoading: false,
                  isRecovery: false,
                  signOut: vi.fn(),
                  clearRecovery: vi.fn(),
                }}
              >
                <WorkspaceContext.Provider
                  value={{
                    memberships: [
                      { workspaceId: WORKSPACE_ID, role: 'admin', workspaceName: 'Daily Ledger' },
                    ],
                    activeWorkspace: {
                      workspaceId: WORKSPACE_ID,
                      role: 'admin',
                      workspaceName: 'Daily Ledger',
                    },
                    workspaceDetails: {
                      id: WORKSPACE_ID,
                      name: 'Daily Ledger',
                      currency: 'INR',
                      fy_start_month: 4,
                      staff_backdate_days: 0,
                      created_by: USER_ID,
                      created_at: '2026-12-01T00:00:00Z',
                      updated_at: '2026-12-01T00:00:00Z',
                    },
                    isLoading: false,
                    isError: false,
                    refetch: vi.fn(),
                    setActiveWorkspaceId: vi.fn(),
                  }}
                >
                  <SettingsPage />
                </WorkspaceContext.Provider>
              </AuthContext.Provider>
            </MemoryRouter>
          </QueryClientProvider>
        </ThemeProvider>
      </I18nextProvider>,
    );

    expect(screen.queryByRole('button', { name: /reset all data/i })).not.toBeInTheDocument();
  });
});
