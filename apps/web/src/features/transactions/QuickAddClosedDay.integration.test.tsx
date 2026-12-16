import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '@/app/theme';
import { AUTO_REOPEN_DAY_REASON } from '@/config/constants';
import { AuthContext } from '@/features/auth/auth-context';
import { WorkspaceContext } from '@/features/workspace/workspace-context';
import i18n from '@/lib/i18n';
import { QuickAddDialog } from './QuickAddDialog';

const WORKSPACE_ID = '11111111-1111-4111-8111-111111111111';
const USER_ID = '22222222-2222-4222-8222-222222222222';
const ACCOUNT_ID = '33333333-3333-4333-8333-333333333333';
const CLOSING_ID = '99999999-9999-4999-8999-999999999999';

const mockInsert = vi.fn();
const mockRpc = vi.fn();
const mockToastSuccess = vi.fn();

let isDayClosed = true;

vi.mock('sonner', () => ({
  toast: {
    success: (...args: unknown[]) => mockToastSuccess(...args),
    info: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock('@/lib/supabase', () => ({
  getSupabaseClient: () => ({
    from: (table: string) => {
      if (table === 'account_balances') {
        const result = {
          data: [
            {
              account_id: ACCOUNT_ID,
              workspace_id: WORKSPACE_ID,
              name: 'UPI',
              kind: 'upi',
              opening_balance_paise: 0,
              is_active: true,
              sort_order: 1,
              total_in_paise: 0,
              total_out_paise: 0,
              current_balance_paise: 0,
              txn_count: 0,
            },
          ],
          error: null,
        };
        return {
          select: () => ({
            eq: () => ({
              order: () => ({
                order: async () => result,
              }),
            }),
          }),
        };
      }

      if (table === 'categories') {
        return {
          select: () => ({
            eq: () => ({
              order: () => ({
                order: () => ({
                  order: async () => ({ data: [], error: null }),
                }),
              }),
            }),
          }),
        };
      }

      if (table === 'party_balances') {
        return {
          select: () => ({
            eq: () => ({
              order: async () => ({ data: [], error: null }),
            }),
          }),
        };
      }

      if (table === 'daily_closings') {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                eq: () => ({
                  eq: () => ({
                    maybeSingle: async () => ({
                      data: isDayClosed ? { id: CLOSING_ID } : null,
                      error: null,
                    }),
                  }),
                }),
              }),
            }),
          }),
        };
      }

      if (table === 'transactions') {
        return {
          insert: (payload: unknown) => ({
            select: () => ({
              single: async () => {
                mockInsert(payload);
                if (isDayClosed) {
                  return {
                    data: null,
                    error: {
                      code: '23514',
                      message:
                        'This day is closed for the selected account. Reopen the day before modifying entries.',
                    },
                  };
                }
                return { data: { id: 'txn-new-1' }, error: null };
              },
            }),
          }),
        };
      }

      return {};
    },
    rpc: (name: string, params: unknown) => mockRpc(name, params),
  }),
}));

function renderDialog(role: 'owner' | 'staff', onOpenChange = vi.fn()) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return {
    onOpenChange,
    ...render(
      <I18nextProvider i18n={i18n}>
        <ThemeProvider>
          <QueryClientProvider client={queryClient}>
            <AuthContext.Provider
              value={{
                session: null,
                user: { id: USER_ID, email: 'user@ledgr.app' } as never,
                isLoading: false,
                isRecovery: false,
                signOut: vi.fn(),
                clearRecovery: vi.fn(),
              }}
            >
              <WorkspaceContext.Provider
                value={{
                  memberships: [{ workspaceId: WORKSPACE_ID, role, workspaceName: 'Shop' }],
                  activeWorkspace: {
                    workspaceId: WORKSPACE_ID,
                    role,
                    workspaceName: 'Shop',
                  },
                  workspaceDetails: {
                    id: WORKSPACE_ID,
                    name: 'Shop',
                    fy_start_month: 4,
                    staff_backdate_days: 7,
                  } as never,
                  isLoading: false,
                  isError: false,
                  refetch: vi.fn(),
                  setActiveWorkspaceId: vi.fn(),
                }}
              >
                <QuickAddDialog open onOpenChange={onOpenChange} />
              </WorkspaceContext.Provider>
            </AuthContext.Provider>
          </QueryClientProvider>
        </ThemeProvider>
      </I18nextProvider>,
    ),
  };
}

describe('QuickAddDialog closed-day reopen confirmation', () => {
  beforeEach(() => {
    isDayClosed = true;
    vi.clearAllMocks();
    mockRpc.mockImplementation(async (name: string) => {
      if (name === 'reopen_day') {
        isDayClosed = false;
      }
      return { error: null };
    });
  });

  afterEach(() => {
    cleanup();
  });

  it('asks owner for confirmation when saving on a closed day, reopens, and completes the save', async () => {
    const onOpenChange = vi.fn();
    renderDialog('owner', onOpenChange);

    // Wait for UPI account to load
    await screen.findByRole('option', { name: 'UPI' });

    fireEvent.click(screen.getByRole('button', { name: /money out/i }));
    fireEvent.change(screen.getByLabelText(/amount \(inr\)/i, { selector: 'input' }), {
      target: { value: '500' },
    });
    fireEvent.click(screen.getByRole('button', { name: /save money out/i }));

    // Confirmation dialog appears instead of a dead-end error
    expect(await screen.findByText(/reopen closed day\?/i)).toBeInTheDocument();
    expect(screen.getByText(/upi is already closed/i)).toBeInTheDocument();
    expect(mockRpc).not.toHaveBeenCalled();

    // Confirm reopen & save
    fireEvent.click(screen.getByRole('button', { name: /reopen & save/i }));

    await waitFor(() => {
      expect(mockRpc).toHaveBeenCalledWith('reopen_day', {
        p_closing_id: CLOSING_ID,
        p_reason: AUTO_REOPEN_DAY_REASON,
      });
      expect(mockInsert).toHaveBeenCalledTimes(2);
      expect(onOpenChange).toHaveBeenCalledWith(false);
    });
  });

  it('shows a clear owner-required message to staff without offering auto-reopen', async () => {
    renderDialog('staff');

    await screen.findByRole('option', { name: 'UPI' });

    fireEvent.click(screen.getByRole('button', { name: /money out/i }));
    fireEvent.change(screen.getByLabelText(/amount \(inr\)/i, { selector: 'input' }), {
      target: { value: '500' },
    });
    fireEvent.click(screen.getByRole('button', { name: /save money out/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /ask an owner or admin to reopen it before saving/i,
    );
    expect(screen.queryByText(/reopen closed day\?/i)).not.toBeInTheDocument();
    expect(mockRpc).not.toHaveBeenCalled();
  });
});
