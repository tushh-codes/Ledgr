import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '@/app/theme';
import { AuthContext } from '@/features/auth/auth-context';
import { OverviewPage } from '@/features/dashboard/OverviewPage';
import { WorkspaceContext } from '@/features/workspace/workspace-context';
import { getTodayKolkata } from '@/lib/date';
import i18n from '@/lib/i18n';
import { createQueryClient } from '@/lib/query-client';
import { QuickAddDialog } from './QuickAddDialog';
import { TransactionsPage } from './TransactionsPage';
import { QuickAddContext } from './quick-add-context';

interface InMemoryTxn {
  id: string;
  workspace_id: string;
  account_id: string;
  txn_date: string;
  direction: 'in' | 'out';
  amount_paise: number;
  category_id: string | null;
  party_id: string | null;
  note: string;
  transfer_group_id: string | null;
  status: 'active' | 'void';
  void_reason: string | null;
  created_at: string;
  accounts: { name: string; kind: 'cash' };
  categories: { name: string } | null;
  parties: null;
}

const WORKSPACE_ID = '11111111-1111-4111-8111-111111111111';
const USER_ID = '22222222-2222-4222-8222-222222222222';
const ACCOUNT_ID = '33333333-3333-4333-8333-333333333333';
const CATEGORY_IN_ID = '44444444-4444-4444-8444-444444444444';
const CATEGORY_OUT_ID = '55555555-5555-4555-8555-555555555555';

let dbTxns: InMemoryTxn[] = [];
const rpcCalls: string[] = [];

function createChainableQuery(table: string) {
  let activeOnly = false;
  let insertPayload: Record<string, unknown> | null = null;

  const resolveRows = () => {
    if (table === 'account_balances') {
      const totalIn = dbTxns
        .filter((t) => t.status === 'active' && t.direction === 'in')
        .reduce((sum, t) => sum + t.amount_paise, 0);
      const totalOut = dbTxns
        .filter((t) => t.status === 'active' && t.direction === 'out')
        .reduce((sum, t) => sum + t.amount_paise, 0);
      return {
        data: [
          {
            account_id: ACCOUNT_ID,
            workspace_id: WORKSPACE_ID,
            name: 'Main Cash',
            kind: 'cash',
            opening_balance_paise: 100_000,
            is_active: true,
            sort_order: 1,
            total_in_paise: totalIn,
            total_out_paise: totalOut,
            current_balance_paise: 100_000 + totalIn - totalOut,
            txn_count: dbTxns.length,
          },
        ],
        error: null,
      };
    }

    if (table === 'categories') {
      return {
        data: [
          {
            id: CATEGORY_IN_ID,
            workspace_id: WORKSPACE_ID,
            name: 'Sales',
            kind: 'income',
            is_active: true,
            sort_order: 1,
          },
          {
            id: CATEGORY_OUT_ID,
            workspace_id: WORKSPACE_ID,
            name: 'Snacks',
            kind: 'expense',
            is_active: true,
            sort_order: 2,
          },
        ],
        error: null,
      };
    }

    if (table === 'party_balances') {
      return { data: [], error: null };
    }

    if (table === 'transactions') {
      const items = activeOnly ? dbTxns.filter((t) => t.status === 'active') : [...dbTxns];
      return { data: items, error: null };
    }

    return { data: [], error: null };
  };

  const chain: {
    select: () => typeof chain;
    eq: (col: string, val: unknown) => typeof chain;
    gte: () => typeof chain;
    lte: () => typeof chain;
    ilike: () => typeof chain;
    or: () => typeof chain;
    order: () => typeof chain;
    limit: () => typeof chain;
    insert: (payload: Record<string, unknown>) => {
      select: () => {
        single: () => Promise<{ data: { id: string }; error: null }>;
      };
    };
    then: (onFulfilled: (value: { data: unknown[]; error: null }) => unknown) => Promise<unknown>;
  } = {
    select: () => chain,
    eq: (col: string, val: unknown) => {
      if (table === 'transactions' && col === 'status' && val === 'active') {
        activeOnly = true;
      }
      return chain;
    },
    gte: () => chain,
    lte: () => chain,
    ilike: () => chain,
    or: () => chain,
    order: () => chain,
    limit: () => chain,
    insert: (payload: Record<string, unknown>) => {
      insertPayload = payload;
      return {
        select: () => ({
          single: async () => {
            const newId = `txn-${dbTxns.length + 1}`;
            const catId = (insertPayload?.category_id as string | null) ?? null;
            const catName =
              catId === CATEGORY_IN_ID ? 'Sales' : catId === CATEGORY_OUT_ID ? 'Snacks' : null;
            dbTxns.unshift({
              id: newId,
              workspace_id: WORKSPACE_ID,
              account_id: ACCOUNT_ID,
              txn_date: (insertPayload?.txn_date as string) ?? getTodayKolkata(),
              direction: (insertPayload?.direction as 'in' | 'out') ?? 'in',
              amount_paise: (insertPayload?.amount_paise as number) ?? 0,
              category_id: catId,
              party_id: null,
              note: (insertPayload?.note as string) ?? '',
              transfer_group_id: null,
              status: 'active',
              void_reason: null,
              created_at: new Date().toISOString(),
              accounts: { name: 'Main Cash', kind: 'cash' },
              categories: catName ? { name: catName } : null,
              parties: null,
            });
            return { data: { id: newId }, error: null };
          },
        }),
      };
    },
    then: (onFulfilled) => Promise.resolve(resolveRows()).then(onFulfilled),
  };

  return chain;
}

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    info: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock('@/lib/supabase', () => ({
  getSupabaseClient: () => ({
    from: (table: string) => createChainableQuery(table),
    rpc: async (fnName: string) => {
      rpcCalls.push(fnName);
      const totalIn = dbTxns
        .filter((t) => t.status === 'active' && t.direction === 'in')
        .reduce((sum, t) => sum + t.amount_paise, 0);
      const totalOut = dbTxns
        .filter((t) => t.status === 'active' && t.direction === 'out')
        .reduce((sum, t) => sum + t.amount_paise, 0);

      if (fnName === 'get_dashboard_summary') {
        return {
          data: [
            {
              total_balance_paise: 100_000 + totalIn - totalOut,
              today_in_paise: totalIn,
              today_out_paise: totalOut,
              month_net_paise: totalIn - totalOut,
              period_in_paise: totalIn,
              period_out_paise: totalOut,
              period_net_paise: totalIn - totalOut,
            },
          ],
          error: null,
        };
      }
      if (fnName === 'get_dashboard_series') {
        return {
          data: [
            {
              series_date: getTodayKolkata(),
              in_paise: totalIn,
              out_paise: totalOut,
              closing_balance_paise: 100_000 + totalIn - totalOut,
            },
          ],
          error: null,
        };
      }
      if (fnName === 'get_expense_by_category' || fnName === 'get_income_by_account_kind') {
        return { data: [], error: null };
      }
      if (fnName === 'get_days_needing_attention') {
        return { data: [], error: null };
      }
      return { data: [], error: null };
    },
  }),
}));

function TestAppShell({ page }: { page: 'dashboard' | 'transactions' }) {
  const [quickAddOpen, setQuickAddOpen] = useState(false);

  return (
    <QuickAddContext.Provider value={{ openQuickAdd: () => setQuickAddOpen(true) }}>
      {page === 'dashboard' ? <OverviewPage /> : <TransactionsPage />}
      <QuickAddDialog open={quickAddOpen} onOpenChange={setQuickAddOpen} />
    </QuickAddContext.Provider>
  );
}

function renderWithAppProviders(page: 'dashboard' | 'transactions') {
  const queryClient = createQueryClient();
  return render(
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
                <TestAppShell page={page} />
              </WorkspaceContext.Provider>
            </AuthContext.Provider>
          </MemoryRouter>
        </QueryClientProvider>
      </ThemeProvider>
    </I18nextProvider>,
  );
}

describe('Instant UI refresh after adding entries', () => {
  beforeEach(() => {
    dbTxns = [];
    rpcCalls.length = 0;
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('updates Dashboard KPIs and Recent Entries immediately when adding an entry without reload', async () => {
    renderWithAppProviders('dashboard');

    // Initial Dashboard reflects opening balance ₹1,000.00 and empty recent entries
    expect(await screen.findAllByText(/₹1,000\.00/)).not.toHaveLength(0);
    expect(await screen.findByText(/no entries match your filters/i)).toBeInTheDocument();

    const summaryCallsBefore = rpcCalls.filter((c) => c === 'get_dashboard_summary').length;

    fireEvent.click(screen.getAllByRole('button', { name: /add entry/i })[0]!);
    fireEvent.change(screen.getByLabelText(/amount \(inr\)/i, { selector: 'input' }), {
      target: { value: '500' },
    });
    fireEvent.change(screen.getByLabelText(/note \(optional\)/i), {
      target: { value: 'Morning counter sale' },
    });
    fireEvent.click(screen.getByRole('button', { name: /save money in/i }));

    // Dashboard summary, series, and recent entries update immediately without reload
    await waitFor(() => {
      expect(rpcCalls.filter((c) => c === 'get_dashboard_summary').length).toBeGreaterThan(
        summaryCallsBefore,
      );
      expect(screen.getAllByText(/₹1,500\.00/).length).toBeGreaterThan(0);
      expect(screen.getByText(/morning counter sale/i)).toBeInTheDocument();
    });
  }, 15_000);

  it('updates Transactions list and summary totals immediately when adding an entry without reload', async () => {
    dbTxns = [
      {
        id: 'seed-1',
        workspace_id: WORKSPACE_ID,
        account_id: ACCOUNT_ID,
        txn_date: getTodayKolkata(),
        direction: 'in',
        amount_paise: 100_000,
        category_id: CATEGORY_IN_ID,
        party_id: null,
        note: 'Opening sale',
        transfer_group_id: null,
        status: 'active',
        void_reason: null,
        created_at: new Date().toISOString(),
        accounts: { name: 'Main Cash', kind: 'cash' },
        categories: { name: 'Sales' },
        parties: null,
      },
    ];

    renderWithAppProviders('transactions');

    expect(await screen.findByText(/opening sale/i)).toBeInTheDocument();
    expect(screen.getAllByText(/\+₹1,000\.00/).length).toBeGreaterThan(0);

    fireEvent.click(screen.getAllByRole('button', { name: /add entry/i })[0]!);
    fireEvent.click(screen.getByRole('button', { name: /money out/i }));
    fireEvent.change(screen.getByLabelText(/amount \(inr\)/i, { selector: 'input' }), {
      target: { value: '250' },
    });
    fireEvent.change(screen.getByLabelText(/note \(optional\)/i), {
      target: { value: 'Tea & snacks' },
    });
    fireEvent.click(screen.getByRole('button', { name: /save money out/i }));

    await waitFor(() => {
      expect(screen.getByText(/tea & snacks/i)).toBeInTheDocument();
      expect(screen.getAllByText(/\+₹750\.00/).length).toBeGreaterThan(0);
    });
  });
});
