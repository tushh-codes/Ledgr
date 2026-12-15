import { PAISE_PER_RUPEE, type AccountKind } from '@ledgr/shared';
import { useQuery } from '@tanstack/react-query';
import { QUERY_KEYS, RECENT_ENTRIES_LIMIT } from '@/config/constants';
import { mapTransactionRow } from '@/features/transactions/api';
import type { TransactionRecord } from '@/features/transactions/filters';
import { formatDisplayDate } from '@/lib/date';
import { getSupabaseClient } from '@/lib/supabase';

export interface DashboardSummary {
  totalBalancePaise: number;
  todayInPaise: number;
  todayOutPaise: number;
  monthNetPaise: number;
  periodInPaise: number;
  periodOutPaise: number;
  periodNetPaise: number;
}

export interface DashboardSeriesPoint {
  date: string;
  label: string;
  inPaise: number;
  outPaise: number;
  closingBalancePaise: number;
  inRupees: number;
  outRupees: number;
  closingRupees: number;
}

export interface ExpenseCategoryRow {
  categoryId: string | null;
  categoryName: string;
  totalPaise: number;
  txnCount: number;
  sharePercent: number;
}

export interface IncomeAccountKindRow {
  kind: AccountKind;
  totalPaise: number;
  txnCount: number;
  rupees: number;
}

export function paiseToRupeesChartValue(paise: number): number {
  const isNeg = paise < 0;
  const absBig = BigInt(isNeg ? -paise : paise);
  const divisor = BigInt(PAISE_PER_RUPEE);
  const value = Number(absBig / divisor) + Number(absBig % divisor) / PAISE_PER_RUPEE;
  return isNeg ? -value : value;
}

export function transformSeriesRows(
  rows: ReadonlyArray<{
    series_date: string;
    in_paise: number;
    out_paise: number;
    closing_balance_paise: number;
  }>,
): DashboardSeriesPoint[] {
  return rows.map((row) => ({
    date: row.series_date,
    label: formatDisplayDate(row.series_date, 'dd MMM'),
    inPaise: row.in_paise,
    outPaise: row.out_paise,
    closingBalancePaise: row.closing_balance_paise,
    inRupees: paiseToRupeesChartValue(row.in_paise),
    outRupees: paiseToRupeesChartValue(row.out_paise),
    closingRupees: paiseToRupeesChartValue(row.closing_balance_paise),
  }));
}

export function transformExpenseCategoryRows(
  rows: ReadonlyArray<{
    category_id: string | null;
    category_name: string;
    total_paise: number;
    txn_count: number;
  }>,
): ExpenseCategoryRow[] {
  const grandTotal = rows.reduce((sum, r) => sum + r.total_paise, 0);
  return rows.map((r) => ({
    categoryId: r.category_id,
    categoryName: r.category_name,
    totalPaise: r.total_paise,
    txnCount: r.txn_count,
    sharePercent: grandTotal > 0 ? Math.round((r.total_paise / grandTotal) * 100) : 0,
  }));
}

export function useDashboardSummary(workspaceId: string | undefined, from: string, to: string) {
  return useQuery({
    queryKey: QUERY_KEYS.DASHBOARD_SUMMARY(workspaceId ?? '', from, to),
    enabled: Boolean(workspaceId),
    queryFn: async (): Promise<DashboardSummary> => {
      if (!workspaceId) {
        return {
          totalBalancePaise: 0,
          todayInPaise: 0,
          todayOutPaise: 0,
          monthNetPaise: 0,
          periodInPaise: 0,
          periodOutPaise: 0,
          periodNetPaise: 0,
        };
      }
      const supabase = getSupabaseClient();
      const { data, error } = await supabase.rpc('get_dashboard_summary', {
        p_workspace_id: workspaceId,
        p_from: from,
        p_to: to,
      });

      if (error) throw error;
      const row = data?.[0];
      return {
        totalBalancePaise: row?.total_balance_paise ?? 0,
        todayInPaise: row?.today_in_paise ?? 0,
        todayOutPaise: row?.today_out_paise ?? 0,
        monthNetPaise: row?.month_net_paise ?? 0,
        periodInPaise: row?.period_in_paise ?? 0,
        periodOutPaise: row?.period_out_paise ?? 0,
        periodNetPaise: row?.period_net_paise ?? 0,
      };
    },
  });
}

export function useDashboardSeries(workspaceId: string | undefined, from: string, to: string) {
  return useQuery({
    queryKey: QUERY_KEYS.DASHBOARD_SERIES(workspaceId ?? '', from, to),
    enabled: Boolean(workspaceId),
    queryFn: async (): Promise<DashboardSeriesPoint[]> => {
      if (!workspaceId) return [];
      const supabase = getSupabaseClient();
      const { data, error } = await supabase.rpc('get_dashboard_series', {
        p_workspace_id: workspaceId,
        p_from: from,
        p_to: to,
      });

      if (error) throw error;
      return transformSeriesRows(data ?? []);
    },
  });
}

export function useExpenseByCategory(workspaceId: string | undefined, from: string, to: string) {
  return useQuery({
    queryKey: QUERY_KEYS.DASHBOARD_EXPENSE_CATS(workspaceId ?? '', from, to),
    enabled: Boolean(workspaceId),
    queryFn: async (): Promise<ExpenseCategoryRow[]> => {
      if (!workspaceId) return [];
      const supabase = getSupabaseClient();
      const { data, error } = await supabase.rpc('get_expense_by_category', {
        p_workspace_id: workspaceId,
        p_from: from,
        p_to: to,
      });

      if (error) throw error;
      return transformExpenseCategoryRows(data ?? []);
    },
  });
}

export function useIncomeByAccountKind(workspaceId: string | undefined, from: string, to: string) {
  return useQuery({
    queryKey: QUERY_KEYS.DASHBOARD_INCOME_KINDS(workspaceId ?? '', from, to),
    enabled: Boolean(workspaceId),
    queryFn: async (): Promise<IncomeAccountKindRow[]> => {
      if (!workspaceId) return [];
      const supabase = getSupabaseClient();
      const { data, error } = await supabase.rpc('get_income_by_account_kind', {
        p_workspace_id: workspaceId,
        p_from: from,
        p_to: to,
      });

      if (error) throw error;
      return (data ?? []).map((row) => ({
        kind: row.kind,
        totalPaise: row.total_paise,
        txnCount: row.txn_count,
        rupees: paiseToRupeesChartValue(row.total_paise),
      }));
    },
  });
}

export function useRecentTransactions(workspaceId: string | undefined) {
  return useQuery({
    queryKey: QUERY_KEYS.RECENT_TXNS(workspaceId ?? ''),
    enabled: Boolean(workspaceId),
    queryFn: async (): Promise<TransactionRecord[]> => {
      if (!workspaceId) return [];
      const supabase = getSupabaseClient();
      const { data, error } = await supabase
        .from('transactions')
        .select(
          'id, workspace_id, account_id, txn_date, direction, amount_paise, category_id, note, transfer_group_id, status, void_reason, created_at, accounts(name, kind), categories(name)',
        )
        .eq('workspace_id', workspaceId)
        .eq('status', 'active')
        .order('txn_date', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(RECENT_ENTRIES_LIMIT);

      if (error) throw error;
      return ((data ?? []) as unknown as Parameters<typeof mapTransactionRow>[0][]).map(
        mapTransactionRow,
      );
    },
  });
}
