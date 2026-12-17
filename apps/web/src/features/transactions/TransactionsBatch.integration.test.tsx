import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '@/app/theme';
import { AuthContext } from '@/features/auth/auth-context';
import { WorkspaceContext } from '@/features/workspace/workspace-context';
import { formatDisplayDate, getTodayKolkata } from '@/lib/date';
import i18n from '@/lib/i18n';
import { TransactionsPage } from './TransactionsPage';
import { QuickAddContext } from './quick-add-context';

const mockFrom = vi.fn();
const mockRpc = vi.fn();
const mockToastSuccess = vi.fn();
const mockToastInfo = vi.fn();
const mockToastError = vi.fn();

vi.mock('@/lib/supabase', () => ({
  getSupabaseClient: () => ({
    from: mockFrom,
    rpc: mockRpc,
  }),
}));

vi.mock('sonner', () => ({
  toast: {
    success: (...args: unknown[]) => mockToastSuccess(...args),
    info: (...args: unknown[]) => mockToastInfo(...args),
    error: (...args: unknown[]) => mockToastError(...args),
  },
}));

const WORKSPACE_ID = '11111111-1111-4111-8111-111111111111';
const USER_ID = '22222222-2222-4222-8222-222222222222';
const CASH_ID = '33333333-3333-4333-8333-333333333333';
const TXN_1 = '44444444-4444-4444-8444-444444444444';
const TXN_2 = '55555555-5555-4555-8555-555555555555';
const CAT_SALES = '66666666-6666-4666-8666-666666666666';
const CAT_RENT = '77777777-7777-4777-8777-777777777777';
const TODAY = getTodayKolkata();

const mockInCalls: unknown[][] = [];

function makeChain(result: { data: unknown; error: unknown }) {
  const chain: Record<string, unknown> = {
    select: vi.fn(() => chain),
    eq: vi.fn(() => chain),
    in: vi.fn((...args: unknown[]) => {
      mockInCalls.push(args);
      return chain;
    }),
    gte: vi.fn(() => chain),
    lte: vi.fn(() => chain),
    ilike: vi.fn(() => chain),
    or: vi.fn(() => chain),
    order: vi.fn(() => chain),
    limit: vi.fn(() => chain),
    maybeSingle: vi.fn(() => Promise.resolve(result)),
    then: (
      onFulfilled?: (v: { data: unknown; error: unknown }) => unknown,
      onRejected?: (r: unknown) => unknown,
    ) => Promise.resolve(result).then(onFulfilled, onRejected),
  };
  return chain;
}

function setupStandardTables() {
  mockFrom.mockImplementation((table: string) => {
    if (table === 'account_balances') {
      return makeChain({
        data: [
          {
            account_id: CASH_ID,
            workspace_id: WORKSPACE_ID,
            name: 'Cash',
            kind: 'cash',
            opening_balance_paise: 0,
            is_active: true,
            sort_order: 1,
            total_in_paise: 80_000,
            total_out_paise: 0,
            current_balance_paise: 80_000,
            txn_count: 2,
          },
        ],
        error: null,
      });
    }
    if (table === 'transactions') {
      return makeChain({
        data: [
          {
            id: TXN_1,
            workspace_id: WORKSPACE_ID,
            account_id: CASH_ID,
            txn_date: TODAY,
            direction: 'in',
            amount_paise: 50_000,
            category_id: null,
            party_id: null,
            note: 'Morning sale',
            transfer_group_id: null,
            status: 'active',
            void_reason: null,
            created_at: `${TODAY}T10:00:00Z`,
            accounts: { name: 'Cash', kind: 'cash' },
            categories: { name: 'Sales' },
            parties: null,
          },
          {
            id: TXN_2,
            workspace_id: WORKSPACE_ID,
            account_id: CASH_ID,
            txn_date: TODAY,
            direction: 'in',
            amount_paise: 30_000,
            category_id: null,
            party_id: null,
            note: 'Evening sale',
            transfer_group_id: null,
            status: 'active',
            void_reason: null,
            created_at: `${TODAY}T18:00:00Z`,
            accounts: { name: 'Cash', kind: 'cash' },
            categories: { name: 'Sales' },
            parties: null,
          },
        ],
        error: null,
      });
    }
    if (table === 'categories') {
      return makeChain({
        data: [
          {
            id: CAT_SALES,
            workspace_id: WORKSPACE_ID,
            name: 'Sales',
            kind: 'income',
            is_active: true,
            sort_order: 1,
          },
          {
            id: CAT_RENT,
            workspace_id: WORKSPACE_ID,
            name: 'Shop Rent',
            kind: 'expense',
            is_active: true,
            sort_order: 2,
          },
        ],
        error: null,
      });
    }
    if (table === 'daily_closings') {
      return makeChain({ data: { id: 'closing-1' }, error: null });
    }
    return makeChain({ data: [], error: null });
  });
}

function renderTransactionsPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <ThemeProvider>
          <MemoryRouter initialEntries={['/app/transactions']}>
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
                  <TransactionsPage />
                </QuickAddContext.Provider>
              </WorkspaceContext.Provider>
            </AuthContext.Provider>
          </MemoryRouter>
        </ThemeProvider>
      </I18nextProvider>
    </QueryClientProvider>,
  );
}

describe('TransactionsPage batch deletion and date filters', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockInCalls.length = 0;
    setupStandardTables();
  });

  afterEach(() => {
    cleanup();
  });

  it('supports single-date filter preset and bulk selection deletion', async () => {
    mockRpc.mockResolvedValue({ data: 2, error: null });

    renderTransactionsPage();

    expect(await screen.findByText('Morning sale')).toBeInTheDocument();

    // Switch to Pick a date filter mode and confirm single-date input renders cleanly
    fireEvent.click(screen.getByRole('button', { name: /pick a date/i }));
    expect(screen.getByLabelText(/selected date/i)).toBeInTheDocument();

    // Select entire day via day header checkbox after single-day query resolves
    const selectDayLabel = new RegExp(`select all on ${formatDisplayDate(TODAY)}`, 'i');
    fireEvent.click(await screen.findByLabelText(selectDayLabel));
    expect(screen.getByText(/2 selected/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /delete selected \(2\)/i }));
    fireEvent.click(screen.getByRole('button', { name: /confirm delete/i }));

    await waitFor(() => {
      expect(mockRpc).toHaveBeenCalledWith('bulk_void_transactions', {
        p_workspace_id: WORKSPACE_ID,
        p_transaction_ids: [TXN_1, TXN_2],
        p_reason: 'Removed by user',
      });
      expect(mockToastSuccess).toHaveBeenCalled();
    });
  });

  it('clears a full date via Delete day and prompts owner when day is closed', async () => {
    mockRpc
      .mockResolvedValueOnce({
        data: null,
        error: new Error(
          'This day is closed for the selected account. Reopen the day before modifying entries.',
        ),
      })
      .mockResolvedValueOnce({ data: null, error: null }) // reopen_day
      .mockResolvedValueOnce({ data: 2, error: null }); // retry void_transactions_by_date

    renderTransactionsPage();

    const deleteDayBtn = await screen.findByRole('button', { name: /delete day/i });
    fireEvent.click(deleteDayBtn);

    fireEvent.click(screen.getByRole('button', { name: /confirm delete/i }));

    // Reopen confirmation modal appears automatically
    expect(await screen.findByText(/reopen closed day\?/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /reopen & save/i }));

    await waitFor(() => {
      expect(mockRpc).toHaveBeenCalledWith(
        'reopen_day',
        expect.objectContaining({ p_closing_id: 'closing-1' }),
      );
      expect(mockRpc).toHaveBeenCalledWith('void_transactions_by_date', {
        p_workspace_id: WORKSPACE_ID,
        p_txn_date: TODAY,
        p_reason: 'Removed by user',
        p_account_id: undefined,
      });
      expect(mockToastSuccess).toHaveBeenCalled();
    });
  });

  it('supports selecting multiple categories and sends .in() query filter cleanly', async () => {
    renderTransactionsPage();

    expect(await screen.findByText('Morning sale')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^category$/i }));
    const listbox = screen.getByRole('listbox', { name: /^category$/i });
    fireEvent.click(within(listbox).getByRole('checkbox', { name: /sales/i }));
    fireEvent.click(within(listbox).getByRole('checkbox', { name: /shop rent/i }));

    expect(screen.getByRole('button', { name: /^category$/i })).toHaveTextContent(
      'Category: 2 selected',
    );

    await waitFor(() => {
      expect(mockInCalls).toContainEqual(['category_id', [CAT_SALES, CAT_RENT]]);
    });
  });
});
