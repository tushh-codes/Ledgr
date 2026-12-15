import type {
  AccountKind,
  CreateTransactionInput,
  CreateTransferInput,
  UpdateTransactionInput,
} from '@ledgr/shared';
import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
  type InfiniteData,
} from '@tanstack/react-query';
import { QUERY_KEYS, STORAGE_KEYS, TXN_PAGE_SIZE } from '@/config/constants';
import { getSupabaseClient } from '@/lib/supabase';
import type { TransactionFilterState, TransactionRecord } from './filters';

interface RawTransactionRow {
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
  accounts: { name: string; kind: AccountKind } | { name: string; kind: AccountKind }[] | null;
  categories: { name: string } | { name: string }[] | null;
  parties: { name: string } | { name: string }[] | null;
}

export interface TransactionCursor {
  txnDate: string;
  createdAt: string;
  id: string;
}

export interface TransactionsPageResult {
  items: TransactionRecord[];
  nextCursor: TransactionCursor | null;
}

export function readLastAccountId(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEYS.LAST_ACCOUNT_ID);
  } catch {
    return null;
  }
}

export function writeLastAccountId(accountId: string): void {
  try {
    window.localStorage.setItem(STORAGE_KEYS.LAST_ACCOUNT_ID, accountId);
  } catch {
    // Ignore storage errors in restricted contexts.
  }
}

export function mapTransactionRow(row: RawTransactionRow): TransactionRecord {
  const accountRel = Array.isArray(row.accounts) ? row.accounts[0] : row.accounts;
  const categoryRel = Array.isArray(row.categories) ? row.categories[0] : row.categories;
  const partyRel = Array.isArray(row.parties) ? row.parties[0] : row.parties;

  return {
    id: row.id,
    workspaceId: row.workspace_id,
    accountId: row.account_id,
    accountName: accountRel?.name ?? '',
    accountKind: accountRel?.kind ?? 'other',
    txnDate: row.txn_date,
    direction: row.direction,
    amountPaise: row.amount_paise,
    categoryId: row.category_id,
    categoryName: categoryRel?.name ?? null,
    partyId: row.party_id,
    partyName: partyRel?.name ?? null,
    note: row.note,
    transferGroupId: row.transfer_group_id,
    status: row.status,
    voidReason: row.void_reason,
    createdAt: row.created_at,
  };
}

export async function invalidateLedgerQueries(
  queryClient: ReturnType<typeof useQueryClient>,
  workspaceId: string,
): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: QUERY_KEYS.TRANSACTIONS_PREFIX(workspaceId) }),
    queryClient.invalidateQueries({ queryKey: QUERY_KEYS.ACCOUNTS(workspaceId) }),
    queryClient.invalidateQueries({ queryKey: QUERY_KEYS.DAILY_BOOK_PREFIX(workspaceId) }),
    queryClient.invalidateQueries({ queryKey: QUERY_KEYS.ATTENTION_DAYS(workspaceId) }),
    queryClient.invalidateQueries({ queryKey: QUERY_KEYS.DASHBOARD_PREFIX(workspaceId) }),
    queryClient.invalidateQueries({ queryKey: QUERY_KEYS.RECENT_TXNS(workspaceId) }),
    queryClient.invalidateQueries({ queryKey: QUERY_KEYS.PARTIES(workspaceId) }),
  ]);
}

export function useTransactionsInfinite(
  workspaceId: string | undefined,
  filters: TransactionFilterState,
) {
  const filterKey = JSON.stringify(filters);

  return useInfiniteQuery<
    TransactionsPageResult,
    Error,
    InfiniteData<TransactionsPageResult>,
    readonly string[],
    TransactionCursor | null
  >({
    queryKey: QUERY_KEYS.TRANSACTIONS(workspaceId ?? '', filterKey),
    enabled: Boolean(workspaceId),
    initialPageParam: null,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    queryFn: async ({ pageParam }): Promise<TransactionsPageResult> => {
      if (!workspaceId) {
        return { items: [], nextCursor: null };
      }

      const supabase = getSupabaseClient();
      let query = supabase
        .from('transactions')
        .select(
          'id, workspace_id, account_id, txn_date, direction, amount_paise, category_id, party_id, note, transfer_group_id, status, void_reason, created_at, accounts(name, kind), categories(name), parties(name)',
        )
        .eq('workspace_id', workspaceId)
        .gte('txn_date', filters.from)
        .lte('txn_date', filters.to)
        .order('txn_date', { ascending: false })
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .limit(TXN_PAGE_SIZE);

      if (!filters.includeVoided) {
        query = query.eq('status', 'active');
      }
      if (filters.accountId) {
        query = query.eq('account_id', filters.accountId);
      }
      if (filters.categoryId) {
        query = query.eq('category_id', filters.categoryId);
      }
      if (filters.partyId) {
        query = query.eq('party_id', filters.partyId);
      }
      if (filters.direction) {
        query = query.eq('direction', filters.direction);
      }
      if (filters.search.trim()) {
        query = query.ilike('note', `%${filters.search.trim()}%`);
      }

      if (pageParam) {
        const { txnDate, createdAt, id } = pageParam;
        query = query.or(
          `txn_date.lt.${txnDate},and(txn_date.eq.${txnDate},created_at.lt.${createdAt}),and(txn_date.eq.${txnDate},created_at.eq.${createdAt},id.lt.${id})`,
        );
      }

      const { data, error } = await query;
      if (error) {
        throw error;
      }

      const rows = ((data ?? []) as unknown as RawTransactionRow[]).map(mapTransactionRow);
      const lastRow = rows[rows.length - 1];
      const nextCursor: TransactionCursor | null =
        rows.length === TXN_PAGE_SIZE && lastRow
          ? {
              txnDate: lastRow.txnDate,
              createdAt: lastRow.createdAt,
              id: lastRow.id,
            }
          : null;

      return { items: rows, nextCursor };
    },
  });
}

export function useCreateTransaction(workspaceId: string | undefined, userId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (
      input: CreateTransactionInput & { id?: string },
    ): Promise<{ id: string }> => {
      if (!workspaceId || !userId) {
        throw new Error('Workspace context required');
      }
      const supabase = getSupabaseClient();
      const { data, error } = await supabase
        .from('transactions')
        .insert({
          ...(input.id ? { id: input.id } : {}),
          workspace_id: workspaceId,
          account_id: input.accountId,
          direction: input.direction,
          amount_paise: input.amountPaise,
          category_id: input.categoryId ?? null,
          party_id: input.partyId ?? null,
          txn_date: input.txnDate,
          note: input.note,
          created_by: userId,
        })
        .select('id')
        .single();

      if (error || !data) {
        throw error ?? new Error('Insert failed');
      }
      writeLastAccountId(input.accountId);
      return { id: data.id };
    },
    onSuccess: async () => {
      if (workspaceId) {
        await invalidateLedgerQueries(queryClient, workspaceId);
      }
    },
  });
}

export function useUpdateTransaction(workspaceId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: UpdateTransactionInput & { id: string }) => {
      if (!workspaceId) {
        throw new Error('Workspace context required');
      }
      const supabase = getSupabaseClient();
      const { error } = await supabase
        .from('transactions')
        .update({
          account_id: input.accountId,
          direction: input.direction,
          amount_paise: input.amountPaise,
          category_id: input.categoryId ?? null,
          party_id: input.partyId ?? null,
          txn_date: input.txnDate,
          note: input.note,
        })
        .eq('id', input.id)
        .eq('workspace_id', workspaceId);

      if (error) {
        throw error;
      }
    },
    onSuccess: async () => {
      if (workspaceId) {
        await invalidateLedgerQueries(queryClient, workspaceId);
      }
    },
  });
}

export function useVoidTransaction(workspaceId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: { transactionId: string; reason: string }) => {
      const supabase = getSupabaseClient();
      const { error } = await supabase.rpc('void_transaction', {
        p_transaction_id: input.transactionId,
        p_reason: input.reason,
      });

      if (error) {
        throw error;
      }
    },
    onSuccess: async () => {
      if (workspaceId) {
        await invalidateLedgerQueries(queryClient, workspaceId);
      }
    },
  });
}

export function useCreateTransfer(workspaceId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: CreateTransferInput) => {
      if (!workspaceId) {
        throw new Error('Workspace context required');
      }
      const supabase = getSupabaseClient();
      const { error } = await supabase.rpc('create_transfer', {
        p_workspace_id: workspaceId,
        p_from_account_id: input.fromAccountId,
        p_to_account_id: input.toAccountId,
        p_amount_paise: input.amountPaise,
        p_txn_date: input.txnDate,
        p_note: input.note,
      });

      if (error) {
        throw error;
      }
    },
    onSuccess: async () => {
      if (workspaceId) {
        await invalidateLedgerQueries(queryClient, workspaceId);
      }
    },
  });
}
