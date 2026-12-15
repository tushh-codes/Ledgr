import {
  ACCOUNT_KINDS,
  type AccountKind,
  type CreateAccountInput,
  type Tables,
  type UpdateAccountInput,
} from '@ledgr/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { QUERY_KEYS } from '@/config/constants';
import { getSupabaseClient } from '@/lib/supabase';

export type CategoryRow = Tables<'categories'>;

export interface AccountBalanceItem {
  accountId: string;
  workspaceId: string;
  name: string;
  kind: AccountKind;
  openingBalancePaise: number;
  isActive: boolean;
  sortOrder: number;
  totalInPaise: number;
  totalOutPaise: number;
  currentBalancePaise: number;
  txnCount: number;
}

export function sumActiveBalances(accounts: readonly AccountBalanceItem[]): number {
  return accounts
    .filter((acc) => acc.isActive)
    .reduce((sum, acc) => sum + acc.currentBalancePaise, 0);
}

/**
 * Returns the reordered list of account IDs after shifting one item up or down.
 */
export function moveAccountOrder(
  accounts: readonly AccountBalanceItem[],
  accountId: string,
  direction: 'up' | 'down',
): string[] | null {
  const index = accounts.findIndex((item) => item.accountId === accountId);
  if (index === -1) {
    return null;
  }
  const targetIndex = direction === 'up' ? index - 1 : index + 1;
  if (targetIndex < 0 || targetIndex >= accounts.length) {
    return null;
  }

  const next = [...accounts];
  const current = next[index];
  const swapWith = next[targetIndex];
  if (!current || !swapWith) {
    return null;
  }

  next[index] = swapWith;
  next[targetIndex] = current;
  return next.map((item) => item.accountId);
}

export function useAccountBalances(workspaceId: string | undefined) {
  return useQuery({
    queryKey: QUERY_KEYS.ACCOUNTS(workspaceId ?? ''),
    enabled: Boolean(workspaceId),
    queryFn: async (): Promise<AccountBalanceItem[]> => {
      if (!workspaceId) {
        return [];
      }
      const supabase = getSupabaseClient();
      const { data, error } = await supabase
        .from('account_balances')
        .select('*')
        .eq('workspace_id', workspaceId)
        .order('sort_order', { ascending: true })
        .order('name', { ascending: true });

      if (error) {
        throw error;
      }

      return (data ?? []).map((row) => ({
        accountId: row.account_id ?? '',
        workspaceId: row.workspace_id ?? workspaceId,
        name: row.name ?? '',
        kind: (ACCOUNT_KINDS.includes(row.kind as AccountKind) ? row.kind : 'other') as AccountKind,
        openingBalancePaise: row.opening_balance_paise ?? 0,
        isActive: row.is_active ?? true,
        sortOrder: row.sort_order ?? 0,
        totalInPaise: row.total_in_paise ?? 0,
        totalOutPaise: row.total_out_paise ?? 0,
        currentBalancePaise: row.current_balance_paise ?? 0,
        txnCount: row.txn_count ?? 0,
      }));
    },
  });
}

export function useCreateAccount(workspaceId: string | undefined, userId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: CreateAccountInput & { sortOrder: number }) => {
      if (!workspaceId || !userId) {
        throw new Error('Workspace context required');
      }
      const supabase = getSupabaseClient();
      const { error } = await supabase.from('accounts').insert({
        workspace_id: workspaceId,
        name: input.name,
        kind: input.kind,
        opening_balance_paise: input.openingBalancePaise,
        sort_order: input.sortOrder,
        created_by: userId,
      });

      if (error) {
        throw error;
      }
    },
    onSuccess: async () => {
      if (!workspaceId) {
        return;
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.ACCOUNTS(workspaceId) }),
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.DASHBOARD_PREFIX(workspaceId) }),
      ]);
    },
  });
}

export function useUpdateAccount(workspaceId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: UpdateAccountInput & { accountId: string }) => {
      if (!workspaceId) {
        throw new Error('Workspace context required');
      }
      const supabase = getSupabaseClient();
      const patch: {
        name: string;
        kind: AccountKind;
        opening_balance_paise?: number;
      } = {
        name: input.name,
        kind: input.kind,
      };
      if (input.openingBalancePaise !== undefined) {
        patch.opening_balance_paise = input.openingBalancePaise;
      }

      const { error } = await supabase
        .from('accounts')
        .update(patch)
        .eq('id', input.accountId)
        .eq('workspace_id', workspaceId);

      if (error) {
        throw error;
      }
    },
    onSuccess: async () => {
      if (!workspaceId) {
        return;
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.ACCOUNTS(workspaceId) }),
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.DASHBOARD_PREFIX(workspaceId) }),
      ]);
    },
  });
}

export function useToggleAccountArchive(workspaceId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: { accountId: string; isActive: boolean }) => {
      if (!workspaceId) {
        throw new Error('Workspace context required');
      }
      const supabase = getSupabaseClient();
      const { error } = await supabase
        .from('accounts')
        .update({ is_active: input.isActive })
        .eq('id', input.accountId)
        .eq('workspace_id', workspaceId);

      if (error) {
        throw error;
      }
    },
    onSuccess: async () => {
      if (!workspaceId) {
        return;
      }
      await queryClient.invalidateQueries({ queryKey: QUERY_KEYS.ACCOUNTS(workspaceId) });
    },
  });
}

export function useReorderAccounts(workspaceId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (accountIds: string[]) => {
      if (!workspaceId) {
        throw new Error('Workspace context required');
      }
      const supabase = getSupabaseClient();
      const { error } = await supabase.rpc('reorder_accounts', {
        p_workspace_id: workspaceId,
        p_account_ids: accountIds,
      });

      if (error) {
        throw error;
      }
    },
    onSuccess: async () => {
      if (!workspaceId) {
        return;
      }
      await queryClient.invalidateQueries({ queryKey: QUERY_KEYS.ACCOUNTS(workspaceId) });
    },
  });
}
