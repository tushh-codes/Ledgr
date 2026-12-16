import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { WorkspaceRole } from '@ledgr/shared';
import { AuthContext } from '@/features/auth/auth-context';
import { WorkspaceContext } from '@/features/workspace/workspace-context';
import i18n from '@/lib/i18n';
import { readOfflineQueue } from '@/lib/offline-queue';
import { QuickAddDialog } from './QuickAddDialog';

const mockInsert = vi.fn();
const mockToastSuccess = vi.fn();
const mockToastInfo = vi.fn();

const WORKSPACE_ID = '11111111-1111-4111-8111-111111111111';
const USER_ID = '22222222-2222-4222-8222-222222222222';
const ACCOUNT_ID = '33333333-3333-4333-8333-333333333333';
const CATEGORY_ID = '44444444-4444-4444-8444-444444444444';
const PARTY_ID = '55555555-5555-4555-8555-555555555555';

function makeSelectChain(result: { data: unknown; error: unknown }) {
  const chain: Record<string, unknown> = {
    select: vi.fn(() => chain),
    eq: vi.fn(() => chain),
    order: vi.fn(() => chain),
    then: (
      onFulfilled?: (v: { data: unknown; error: unknown }) => unknown,
      onRejected?: (r: unknown) => unknown,
    ) => Promise.resolve(result).then(onFulfilled, onRejected),
  };
  return chain;
}

vi.mock('@/lib/supabase', () => ({
  getSupabaseClient: () => ({
    from: (table: string) => {
      if (table === 'account_balances') {
        return makeSelectChain({
          data: [
            {
              account_id: ACCOUNT_ID,
              workspace_id: WORKSPACE_ID,
              name: 'Cash',
              kind: 'cash',
              opening_balance_paise: 10_000,
              is_active: true,
              sort_order: 1,
              total_in_paise: 0,
              total_out_paise: 0,
              current_balance_paise: 10_000,
              txn_count: 0,
            },
          ],
          error: null,
        });
      }
      if (table === 'categories') {
        return makeSelectChain({
          data: [
            {
              id: CATEGORY_ID,
              workspace_id: WORKSPACE_ID,
              name: 'Supplies',
              kind: 'expense',
              is_active: true,
              sort_order: 1,
            },
          ],
          error: null,
        });
      }
      if (table === 'party_balances') {
        return makeSelectChain({
          data: [
            {
              party_id: PARTY_ID,
              workspace_id: WORKSPACE_ID,
              name: 'Sharma Hardware',
              phone: '9876543210',
              kind: 'supplier',
              notes: '',
              is_active: true,
              credit_given_paise: 0,
              payment_received_paise: 0,
              outstanding_paise: 0,
              last_activity_date: null,
            },
          ],
          error: null,
        });
      }
      if (table === 'transactions') {
        return {
          insert: mockInsert,
        };
      }
      return makeSelectChain({ data: [], error: null });
    },
  }),
}));

vi.mock('sonner', () => ({
  toast: {
    success: (msg: string, opts?: unknown) => mockToastSuccess(msg, opts),
    info: (msg: string) => mockToastInfo(msg),
    error: vi.fn(),
  },
}));

function renderQuickAdd(options?: {
  role?: WorkspaceRole;
  staffBackdateDays?: number;
  onOpenChange?: (open: boolean) => void;
}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const onOpenChange = options?.onOpenChange ?? vi.fn();

  return render(
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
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
                {
                  workspaceId: WORKSPACE_ID,
                  role: options?.role ?? 'owner',
                  workspaceName: 'Demo',
                },
              ],
              activeWorkspace: {
                workspaceId: WORKSPACE_ID,
                role: options?.role ?? 'owner',
                workspaceName: 'Demo',
              },
              workspaceDetails: {
                id: WORKSPACE_ID,
                name: 'Demo',
                currency: 'INR',
                fy_start_month: 4,
                staff_backdate_days: options?.staffBackdateDays ?? 0,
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
            <QuickAddDialog open={true} onOpenChange={onOpenChange} />
          </WorkspaceContext.Provider>
        </AuthContext.Provider>
      </I18nextProvider>
    </QueryClientProvider>,
  );
}

describe('QuickAddDialog UI Integration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
    mockInsert.mockImplementation(() => ({
      select: () => ({
        single: () => Promise.resolve({ data: { id: 'new-txn-1' }, error: null }),
      }),
    }));
  });

  afterEach(() => {
    cleanup();
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
  });

  it('validates zero amount inline and supports inline calculator math + category + party submission', async () => {
    const onOpenChange = vi.fn();
    renderQuickAdd({ onOpenChange });

    await waitFor(() => {
      expect(screen.getByRole('option', { name: 'Sharma Hardware' })).toBeInTheDocument();
    });

    // Rejects missing/zero amount inline before network call
    fireEvent.click(screen.getByRole('button', { name: /save money in/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/greater than ₹0\.00/i);
    expect(mockInsert).not.toHaveBeenCalled();

    // Enter calculator sum "400+100", toggle Money Out, pick Supplies category & Sharma Hardware party
    const amountInput = screen.getByLabelText(/amount \(inr\)/i, { selector: 'input' });
    fireEvent.change(amountInput, { target: { value: '400+100' } });
    fireEvent.click(screen.getByRole('button', { name: /money out/i }));

    await waitFor(() => {
      expect(screen.getByRole('option', { name: 'Supplies' })).toBeInTheDocument();
    });
    fireEvent.change(screen.getByLabelText(/category/i), { target: { value: CATEGORY_ID } });
    fireEvent.change(screen.getByLabelText(/party/i), { target: { value: PARTY_ID } });
    fireEvent.change(screen.getByLabelText(/note/i), { target: { value: 'Courier bill' } });

    fireEvent.click(screen.getByRole('button', { name: /save money out/i }));

    await waitFor(() => {
      expect(mockInsert).toHaveBeenCalledWith(
        expect.objectContaining({
          workspace_id: WORKSPACE_ID,
          account_id: ACCOUNT_ID,
          direction: 'out',
          amount_paise: 50_000,
          category_id: CATEGORY_ID,
          party_id: PARTY_ID,
          note: 'Courier bill',
        }),
      );
    });
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(mockToastSuccess).toHaveBeenCalled();
  });

  it('enforces staff backdate bounds (0 days disables Yesterday chip and sets min=max=today)', async () => {
    renderQuickAdd({ role: 'staff', staffBackdateDays: 0 });
    await waitFor(() => {
      expect(screen.getByLabelText(/entry date/i)).toBeInTheDocument();
    });

    const dateInput = screen.getByLabelText(/entry date/i) as HTMLInputElement;
    expect(dateInput.min).toBeTruthy();
    expect(dateInput.max).toBe(dateInput.min);
    expect(screen.queryByRole('button', { name: /yesterday/i })).not.toBeInTheDocument();
  });

  it('queues Quick-Add entry offline when navigator.onLine is false and preserves Keep open flow', async () => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false });
    const onOpenChange = vi.fn();
    renderQuickAdd({ onOpenChange });

    await waitFor(() => {
      expect(screen.getByRole('option', { name: 'Cash' })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByLabelText(/keep open & add another/i));
    fireEvent.change(screen.getByLabelText(/amount \(inr\)/i, { selector: 'input' }), {
      target: { value: '250' },
    });
    fireEvent.click(screen.getByRole('button', { name: /save money in/i }));

    await waitFor(() => {
      expect(readOfflineQueue()).toHaveLength(1);
    });
    expect(mockInsert).not.toHaveBeenCalled();
    expect(mockToastInfo).toHaveBeenCalled();
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
    expect(
      (screen.getByLabelText(/amount \(inr\)/i, { selector: 'input' }) as HTMLInputElement).value,
    ).toBe('');
  });
});
