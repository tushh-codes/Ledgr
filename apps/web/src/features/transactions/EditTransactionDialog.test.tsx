import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '@/app/theme';
import { AUTO_REOPEN_DAY_REASON } from '@/config/constants';
import { AuthContext } from '@/features/auth/auth-context';
import { WorkspaceContext } from '@/features/workspace/workspace-context';
import i18n from '@/lib/i18n';
import { EditTransactionDialog } from './EditTransactionDialog';
import type { TransactionRecord } from './filters';

const WORKSPACE_ID = '11111111-1111-4111-8111-111111111111';
const USER_ID = '22222222-2222-4222-8222-222222222222';
const CASH_ID = '33333333-3333-4333-8333-333333333333';
const UPI_ID = '44444444-4444-4444-8444-444444444444';
const ARCHIVED_CAT_ID = '55555555-5555-4555-8555-555555555555';
const ACTIVE_CAT_ID = '66666666-6666-4666-8666-666666666666';
const CLOSED_UPI_CLOSING_ID = '77777777-7777-4777-8777-777777777777';

const mockUpdate = vi.fn();
const mockRpc = vi.fn();

let upiDec16Closed = true;

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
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
              account_id: CASH_ID,
              workspace_id: WORKSPACE_ID,
              name: 'Cash',
              kind: 'cash',
              opening_balance_paise: 0,
              is_active: true,
              sort_order: 1,
              total_in_paise: 0,
              total_out_paise: 0,
              current_balance_paise: 0,
              txn_count: 0,
            },
            {
              account_id: UPI_ID,
              workspace_id: WORKSPACE_ID,
              name: 'UPI',
              kind: 'upi',
              opening_balance_paise: 0,
              is_active: true,
              sort_order: 2,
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
                  order: async () => ({
                    data: [
                      {
                        id: ARCHIVED_CAT_ID,
                        workspace_id: WORKSPACE_ID,
                        name: 'Old Misc Expense',
                        kind: 'expense',
                        is_active: false,
                        sort_order: 1,
                      },
                      {
                        id: ACTIVE_CAT_ID,
                        workspace_id: WORKSPACE_ID,
                        name: 'Food',
                        kind: 'expense',
                        is_active: true,
                        sort_order: 2,
                      },
                    ],
                    error: null,
                  }),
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
        const filters: Record<string, unknown> = {};
        const builder = {
          eq: (col: string, val: unknown) => {
            filters[col] = val;
            return builder;
          },
          maybeSingle: async () => {
            const isClosedTarget =
              upiDec16Closed &&
              filters.account_id === UPI_ID &&
              filters.closing_date === '2026-12-16';
            return {
              data: isClosedTarget ? { id: CLOSED_UPI_CLOSING_ID } : null,
              error: null,
            };
          },
        };
        return { select: () => builder };
      }

      if (table === 'transactions') {
        return {
          update: (payload: Record<string, unknown>) => ({
            eq: () => ({
              eq: async () => {
                mockUpdate(payload);
                if (
                  upiDec16Closed &&
                  payload.account_id === UPI_ID &&
                  payload.txn_date === '2026-12-16'
                ) {
                  return {
                    error: {
                      code: '23514',
                      message:
                        'This day is closed for the selected account. Reopen the day before modifying entries.',
                    },
                  };
                }
                return { error: null };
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

const sampleTransaction: TransactionRecord = {
  id: '88888888-8888-4888-8888-888888888888',
  workspaceId: WORKSPACE_ID,
  accountId: CASH_ID,
  accountName: 'Cash',
  accountKind: 'cash',
  txnDate: '2026-12-15',
  direction: 'out',
  amountPaise: 50_000,
  categoryId: ARCHIVED_CAT_ID,
  categoryName: 'Old Misc Expense',
  partyId: null,
  partyName: null,
  note: 'Lunch',
  transferGroupId: null,
  status: 'active',
  voidReason: null,
  createdAt: '2026-12-15T10:00:00Z',
};

describe('EditTransactionDialog', () => {
  beforeEach(() => {
    upiDec16Closed = true;
    vi.clearAllMocks();
    mockRpc.mockImplementation(async (name: string) => {
      if (name === 'reopen_day') {
        upiDec16Closed = false;
      }
      return { error: null };
    });
  });

  afterEach(() => {
    cleanup();
  });

  it('preserves archived category and prompts only for the actually closed destination account/date', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const onOpenChange = vi.fn();

    render(
      <I18nextProvider i18n={i18n}>
        <ThemeProvider>
          <QueryClientProvider client={queryClient}>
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
                    name: 'Shop',
                    fy_start_month: 4,
                    staff_backdate_days: 0,
                  } as never,
                  isLoading: false,
                  isError: false,
                  refetch: vi.fn(),
                  setActiveWorkspaceId: vi.fn(),
                }}
              >
                <EditTransactionDialog
                  transaction={sampleTransaction}
                  onOpenChange={onOpenChange}
                />
              </WorkspaceContext.Provider>
            </AuthContext.Provider>
          </QueryClientProvider>
        </ThemeProvider>
      </I18nextProvider>,
    );

    // Archived category currently assigned to the entry remains selected in dropdown
    expect(await screen.findByRole('option', { name: 'Old Misc Expense' })).toBeInTheDocument();
    expect(screen.getByLabelText(/category/i)).toHaveValue(ARCHIVED_CAT_ID);

    // Move from open Cash / 15 Dec -> closed UPI / 16 Dec
    await screen.findByRole('option', { name: 'UPI' });
    fireEvent.change(screen.getByLabelText(/account/i), { target: { value: UPI_ID } });
    fireEvent.change(screen.getByLabelText(/entry date/i), { target: { value: '2026-12-16' } });
    fireEvent.click(screen.getByRole('button', { name: /^save$/i }));

    // Prompt accurately names ONLY UPI & 16 Dec 2026 (not open Cash / 15 Dec 2026)
    expect(await screen.findByText(/reopen closed day\?/i)).toBeInTheDocument();
    expect(screen.getByText(/upi is already closed for 16 dec 2026/i)).toBeInTheDocument();
    expect(screen.queryByText(/15 dec 2026/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /reopen & save/i }));

    await waitFor(() => {
      expect(mockRpc).toHaveBeenCalledWith('reopen_day', {
        p_closing_id: CLOSED_UPI_CLOSING_ID,
        p_reason: AUTO_REOPEN_DAY_REASON,
      });
      expect(mockUpdate).toHaveBeenCalledTimes(2);
      expect(onOpenChange).toHaveBeenCalledWith(false);
    });
  });
});
