import type { AccountKind, Tables } from '@ledgr/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ATTENTION_DAYS_LIMIT, QUERY_KEYS } from '@/config/constants';
import type { AccountBalanceItem } from '@/features/accounts/api';
import { invalidateLedgerQueries, mapTransactionRow } from '@/features/transactions/api';
import type { TransactionRecord } from '@/features/transactions/filters';
import { getSupabaseClient } from '@/lib/supabase';

export type DailyClosingRow = Tables<'daily_closings'>;

export interface DailySummarySlice {
  accountId: string;
  summaryDate: string;
  openingPaise: number;
  inPaise: number;
  outPaise: number;
  expectedClosingPaise: number;
}

export interface DailyBookAccountSummary {
  accountId: string;
  accountName: string;
  accountKind: AccountKind;
  openingPaise: number;
  inPaise: number;
  outPaise: number;
  expectedClosingPaise: number;
  closing: DailyClosingRow | null;
}

export interface AttentionDayItem {
  summaryDate: string;
  accountId: string;
  accountName: string;
  accountKind: AccountKind;
  expectedClosingPaise: number;
  countedPaise: number | null;
  differencePaise: number | null;
  isClosed: boolean;
  issueType: 'variance' | 'unclosed';
}

/**
 * Combines account metadata, cumulative summaries up to targetDate, and closing rows
 * so even accounts with zero transactions on targetDate show accurate carry-forward opening balances.
 */
export function buildDailyBookAccountRows(
  accounts: readonly AccountBalanceItem[],
  summariesUpToDate: readonly DailySummarySlice[],
  closingsOnDate: readonly DailyClosingRow[],
  targetDate: string,
): DailyBookAccountSummary[] {
  const activeAccounts = accounts.filter((a) => a.isActive);
  const closingByAccount = new Map(closingsOnDate.map((c) => [c.account_id, c]));

  return activeAccounts.map((acc) => {
    const accountSummaries = summariesUpToDate.filter((s) => s.accountId === acc.accountId);
    const exactDay = accountSummaries.find((s) => s.summaryDate === targetDate);

    if (exactDay) {
      return {
        accountId: acc.accountId,
        accountName: acc.name,
        accountKind: acc.kind,
        openingPaise: exactDay.openingPaise,
        inPaise: exactDay.inPaise,
        outPaise: exactDay.outPaise,
        expectedClosingPaise: exactDay.expectedClosingPaise,
        closing: closingByAccount.get(acc.accountId) ?? null,
      };
    }

    // Find the latest summary strictly prior to targetDate to carry forward closing -> opening.
    const priorSummaries = accountSummaries
      .filter((s) => s.summaryDate < targetDate)
      .sort((a, b) => b.summaryDate.localeCompare(a.summaryDate));

    const carryForwardPaise = priorSummaries[0]?.expectedClosingPaise ?? acc.openingBalancePaise;

    return {
      accountId: acc.accountId,
      accountName: acc.name,
      accountKind: acc.kind,
      openingPaise: carryForwardPaise,
      inPaise: 0,
      outPaise: 0,
      expectedClosingPaise: carryForwardPaise,
      closing: closingByAccount.get(acc.accountId) ?? null,
    };
  });
}

export function computeCountedDifference(
  countedPaise: number | null,
  expectedPaise: number,
): number {
  return (countedPaise ?? 0) - expectedPaise;
}

export function getDefaultCountedPaise(expectedClosingPaise: number): number {
  return Math.max(0, expectedClosingPaise);
}

export function extractDayCloseErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.trim()) {
    return error.message;
  }
  if (typeof error === 'object' && error !== null && 'message' in error) {
    const raw = (error as { message?: unknown }).message;
    if (typeof raw === 'string' && raw.trim()) {
      return raw;
    }
  }
  return fallback;
}

export function useDailyBook(
  workspaceId: string | undefined,
  targetDate: string,
  accounts: readonly AccountBalanceItem[],
) {
  return useQuery({
    queryKey: QUERY_KEYS.DAILY_BOOK(workspaceId ?? '', targetDate),
    enabled: Boolean(workspaceId) && accounts.length > 0,
    queryFn: async (): Promise<{
      accountRows: DailyBookAccountSummary[];
      entries: TransactionRecord[];
    }> => {
      if (!workspaceId) {
        return { accountRows: [], entries: [] };
      }

      const supabase = getSupabaseClient();

      const [summariesRes, closingsRes, txnsRes] = await Promise.all([
        supabase
          .from('daily_summary')
          .select(
            'account_id, summary_date, opening_paise, in_paise, out_paise, expected_closing_paise',
          )
          .eq('workspace_id', workspaceId)
          .lte('summary_date', targetDate)
          .order('summary_date', { ascending: false }),
        supabase
          .from('daily_closings')
          .select('*')
          .eq('workspace_id', workspaceId)
          .eq('closing_date', targetDate),
        supabase
          .from('transactions')
          .select(
            'id, workspace_id, account_id, txn_date, direction, amount_paise, category_id, party_id, note, transfer_group_id, status, void_reason, created_at, accounts(name, kind), categories(name), parties(name)',
          )
          .eq('workspace_id', workspaceId)
          .eq('txn_date', targetDate)
          .order('created_at', { ascending: false }),
      ]);

      if (summariesRes.error) throw summariesRes.error;
      if (closingsRes.error) throw closingsRes.error;
      if (txnsRes.error) throw txnsRes.error;

      const slices: DailySummarySlice[] = (summariesRes.data ?? []).map((s) => ({
        accountId: s.account_id ?? '',
        summaryDate: s.summary_date ?? '',
        openingPaise: s.opening_paise ?? 0,
        inPaise: s.in_paise ?? 0,
        outPaise: s.out_paise ?? 0,
        expectedClosingPaise: s.expected_closing_paise ?? 0,
      }));

      const accountRows = buildDailyBookAccountRows(
        accounts,
        slices,
        closingsRes.data ?? [],
        targetDate,
      );

      const entries = (
        (txnsRes.data ?? []) as unknown as Parameters<typeof mapTransactionRow>[0][]
      ).map(mapTransactionRow);

      return { accountRows, entries };
    },
  });
}

export function useDaysNeedingAttention(workspaceId: string | undefined) {
  return useQuery({
    queryKey: QUERY_KEYS.ATTENTION_DAYS(workspaceId ?? ''),
    enabled: Boolean(workspaceId),
    queryFn: async (): Promise<AttentionDayItem[]> => {
      if (!workspaceId) {
        return [];
      }
      const supabase = getSupabaseClient();
      const { data, error } = await supabase.rpc('get_days_needing_attention', {
        p_workspace_id: workspaceId,
        p_limit: ATTENTION_DAYS_LIMIT,
      });

      if (error) {
        throw error;
      }

      return (data ?? []).map((row) => ({
        summaryDate: row.summary_date,
        accountId: row.account_id,
        accountName: row.account_name,
        accountKind: row.account_kind,
        expectedClosingPaise: row.expected_closing_paise,
        countedPaise: row.counted_paise,
        differencePaise: row.difference_paise,
        isClosed: row.is_closed,
        issueType: row.issue_type === 'variance' ? 'variance' : 'unclosed',
      }));
    },
  });
}

export function useCloseDay(workspaceId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: {
      accountId: string;
      closingDate: string;
      countedPaise: number;
      note: string;
    }) => {
      if (!workspaceId) {
        throw new Error('Workspace context required');
      }
      const supabase = getSupabaseClient();
      const { error } = await supabase.rpc('close_day', {
        p_workspace_id: workspaceId,
        p_account_id: input.accountId,
        p_closing_date: input.closingDate,
        p_counted_paise: input.countedPaise,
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

export function useReopenDay(workspaceId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: { closingId: string; reason: string }) => {
      const supabase = getSupabaseClient();
      const { error } = await supabase.rpc('reopen_day', {
        p_closing_id: input.closingId,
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
