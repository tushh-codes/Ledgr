import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthContext } from '@/features/auth/auth-context';
import { QuickAddContext } from '@/features/transactions/quick-add-context';
import { WorkspaceContext } from '@/features/workspace/workspace-context';
import i18n from '@/lib/i18n';
import { DailyBookPage } from './DailyBookPage';

const mockFrom = vi.fn();
const mockRpc = vi.fn();
const mockToastSuccess = vi.fn();
const mockToastError = vi.fn();

vi.mock('@/lib/supabase', () => ({
  getSupabaseClient: () => ({
    from: mockFrom,
    rpc: mockRpc,
  }),
}));

vi.mock('sonner', () => ({
  toast: {
    success: (msg: string) => mockToastSuccess(msg),
    error: (msg: string) => mockToastError(msg),
  },
}));

const WORKSPACE_ID = '11111111-1111-4111-8111-111111111111';
const USER_ID = '22222222-2222-4222-8222-222222222222';
const UPI_ID = '33333333-3333-4333-8333-333333333333';
const CASH_ID = '44444444-4444-4444-8444-444444444444';

function makeChain(result: { data: unknown; error: unknown }) {
  const chain: Record<string, unknown> = {
    select: vi.fn(() => chain),
    eq: vi.fn(() => chain),
    lte: vi.fn(() => chain),
    order: vi.fn(() => chain),
    then: (
      onFulfilled?: (v: { data: unknown; error: unknown }) => unknown,
      onRejected?: (r: unknown) => unknown,
    ) => Promise.resolve(result).then(onFulfilled, onRejected),
  };
  return chain;
}

function renderDailyBook() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <MemoryRouter>
          <AuthContext.Provider
            value={{
              session: null,
              user: { id: USER_ID, email: 'owner@ledgr.test' } as never,
              isLoading: false,
              isRecovery: false,
              signOut: vi.fn(),
              clearRecovery: vi.fn(),
            }}
          >
            <WorkspaceContext.Provider
              value={{
                memberships: [{ workspaceId: WORKSPACE_ID, role: 'owner', workspaceName: 'Demo' }],
                activeWorkspace: {
                  workspaceId: WORKSPACE_ID,
                  role: 'owner',
                  workspaceName: 'Demo',
                },
                workspaceDetails: {
                  id: WORKSPACE_ID,
                  name: 'Demo',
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
              <QuickAddContext.Provider value={{ openQuickAdd: vi.fn() }}>
                <DailyBookPage />
              </QuickAddContext.Provider>
            </WorkspaceContext.Provider>
          </AuthContext.Provider>
        </MemoryRouter>
      </I18nextProvider>
    </QueryClientProvider>,
  );
}

describe('DailyBookPage UI Integration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('clamps negative expected closing balance to 0, warns user, and closes day with p_counted_paise = 0', async () => {
    mockFrom.mockImplementation((table: string) => {
      if (table === 'account_balances') {
        return makeChain({
          data: [
            {
              account_id: UPI_ID,
              workspace_id: WORKSPACE_ID,
              name: 'UPI',
              kind: 'upi',
              opening_balance_paise: 0,
              is_active: true,
              sort_order: 1,
              total_in_paise: 0,
              total_out_paise: 25_000,
              current_balance_paise: -25_000,
              txn_count: 1,
            },
          ],
          error: null,
        });
      }
      if (table === 'daily_summary') {
        return makeChain({
          data: [
            {
              account_id: UPI_ID,
              summary_date: '2026-12-15',
              opening_paise: 0,
              in_paise: 0,
              out_paise: 25_000,
              expected_closing_paise: -25_000,
            },
          ],
          error: null,
        });
      }
      return makeChain({ data: [], error: null });
    });

    mockRpc.mockImplementation((fnName: string) => {
      if (fnName === 'get_days_needing_attention') {
        return Promise.resolve({ data: [], error: null });
      }
      if (fnName === 'close_day') {
        return Promise.resolve({ data: 'closing-id-1', error: null });
      }
      return Promise.resolve({ data: null, error: null });
    });

    renderDailyBook();

    expect(await screen.findByText(/money with you at day end/i)).toBeInTheDocument();

    fireEvent.click(await screen.findByRole('button', { name: /count & lock day/i }));

    expect(await screen.findByText(/expected closing is negative/i)).toBeInTheDocument();
    expect(screen.getByText(/excess of ₹250\.00/i)).toBeInTheDocument();

    const closeBtn = screen.getByRole('button', { name: /close day/i });
    fireEvent.click(closeBtn);

    await waitFor(() => {
      expect(mockRpc).toHaveBeenCalledWith(
        'close_day',
        expect.objectContaining({
          p_workspace_id: WORKSPACE_ID,
          p_account_id: UPI_ID,
          p_counted_paise: 0,
        }),
      );
    });
    expect(mockToastSuccess).toHaveBeenCalled();
    expect(mockToastError).not.toHaveBeenCalled();
  });

  it('calculates Cash drawer notes via denomination counter and surfaces exact RPC errors on failure', async () => {
    mockFrom.mockImplementation((table: string) => {
      if (table === 'account_balances') {
        return makeChain({
          data: [
            {
              account_id: CASH_ID,
              workspace_id: WORKSPACE_ID,
              name: 'Cash',
              kind: 'cash',
              opening_balance_paise: 100_000,
              is_active: true,
              sort_order: 1,
              total_in_paise: 10_000,
              total_out_paise: 0,
              current_balance_paise: 110_000,
              txn_count: 1,
            },
          ],
          error: null,
        });
      }
      if (table === 'daily_summary') {
        return makeChain({
          data: [
            {
              account_id: CASH_ID,
              summary_date: '2026-12-15',
              opening_paise: 100_000,
              in_paise: 10_000,
              out_paise: 0,
              expected_closing_paise: 110_000,
            },
          ],
          error: null,
        });
      }
      return makeChain({ data: [], error: null });
    });

    mockRpc.mockImplementation((fnName: string) => {
      if (fnName === 'get_days_needing_attention') {
        return Promise.resolve({ data: [], error: null });
      }
      if (fnName === 'close_day') {
        return Promise.resolve({ data: null, error: new Error('This day is already closed.') });
      }
      return Promise.resolve({ data: null, error: null });
    });

    renderDailyBook();

    fireEvent.click(await screen.findByRole('button', { name: /count & lock day/i }));

    const countNotesBtn = await screen.findByRole('button', { name: /count notes/i });
    fireEvent.click(countNotesBtn);

    fireEvent.change(screen.getByLabelText('₹500 notes'), { target: { value: '2' } });
    fireEvent.change(screen.getByLabelText('₹100 notes'), { target: { value: '1' } });
    fireEvent.click(screen.getByRole('button', { name: /apply ₹1,100\.00/i }));

    fireEvent.click(screen.getByRole('button', { name: /close day/i }));

    await waitFor(() => {
      expect(mockRpc).toHaveBeenCalledWith(
        'close_day',
        expect.objectContaining({
          p_account_id: CASH_ID,
          p_counted_paise: 110_000,
        }),
      );
      expect(mockToastError).toHaveBeenCalledWith('This day is already closed.');
    });
  });

  it('validates reopen reason inline and displays exact reopen_day RPC error', async () => {
    mockFrom.mockImplementation((table: string) => {
      if (table === 'account_balances') {
        return makeChain({
          data: [
            {
              account_id: CASH_ID,
              workspace_id: WORKSPACE_ID,
              name: 'Cash',
              kind: 'cash',
              opening_balance_paise: 100_000,
              is_active: true,
              sort_order: 1,
              total_in_paise: 0,
              total_out_paise: 0,
              current_balance_paise: 100_000,
              txn_count: 0,
            },
          ],
          error: null,
        });
      }
      if (table === 'daily_closings') {
        return makeChain({
          data: [
            {
              id: 'closing-99',
              workspace_id: WORKSPACE_ID,
              account_id: CASH_ID,
              closing_date: '2026-12-16',
              expected_paise: 100_000,
              counted_paise: 100_000,
              difference_paise: 0,
              note: '',
              is_closed: true,
              closed_by: USER_ID,
              closed_at: '2026-12-16T10:00:00Z',
              reopened_by: null,
              reopened_at: null,
              reopen_reason: null,
              created_at: '2026-12-16T10:00:00Z',
              updated_at: '2026-12-16T10:00:00Z',
            },
          ],
          error: null,
        });
      }
      return makeChain({ data: [], error: null });
    });

    mockRpc.mockImplementation((fnName: string) => {
      if (fnName === 'get_days_needing_attention') {
        return Promise.resolve({ data: [], error: null });
      }
      if (fnName === 'reopen_day') {
        return Promise.resolve({
          data: null,
          error: new Error('Only workspace owners or admins can reopen a day.'),
        });
      }
      return Promise.resolve({ data: null, error: null });
    });

    renderDailyBook();

    const reopenBtn = await screen.findByRole('button', { name: /reopen day/i });
    fireEvent.click(reopenBtn);

    const dialog = await screen.findByRole('dialog');
    fireEvent.submit(dialog.querySelector('form')!);
    expect(await screen.findByText(/please enter a reason/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/reason for reopening/i), {
      target: { value: 'Late cash bill' },
    });
    fireEvent.submit(dialog.querySelector('form')!);

    expect(
      await screen.findByText('Only workspace owners or admins can reopen a day.'),
    ).toBeInTheDocument();
  });
});
