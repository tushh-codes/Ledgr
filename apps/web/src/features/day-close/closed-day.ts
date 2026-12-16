import { AUTO_REOPEN_DAY_REASON, CLOSED_DAY_ERROR_PATTERNS } from '@/config/constants';
import { getSupabaseClient } from '@/lib/supabase';

export interface ClosedDayTarget {
  accountId: string;
  accountName?: string;
  closingDate: string;
}

/**
 * Checks whether a Postgres/Supabase mutation error was caused by attempting
 * to insert, edit, void, or transfer on a closed day for an account.
 */
export function isClosedDayError(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }

  const record = error as { message?: unknown };
  if (typeof record.message !== 'string') {
    return false;
  }

  const normalized = record.message.toLowerCase();
  return CLOSED_DAY_ERROR_PATTERNS.some((pattern) => normalized.includes(pattern));
}

/**
 * Deduplicates closed-day targets and calls reopen_day RPC for any closed
 * daily_closings record matching (workspaceId, accountId, closingDate).
 */
export async function reopenClosedDayAccounts({
  workspaceId,
  targets,
  reason = AUTO_REOPEN_DAY_REASON,
}: {
  workspaceId: string;
  targets: readonly ClosedDayTarget[];
  reason?: string;
}): Promise<number> {
  const uniqueTargets = new Map<string, ClosedDayTarget>();
  for (const target of targets) {
    if (!target.accountId || !target.closingDate) {
      continue;
    }
    const key = `${target.accountId}|${target.closingDate}`;
    if (!uniqueTargets.has(key)) {
      uniqueTargets.set(key, target);
    }
  }

  const supabase = getSupabaseClient();
  let reopenedCount = 0;

  for (const target of uniqueTargets.values()) {
    const { data, error: lookupError } = await supabase
      .from('daily_closings')
      .select('id')
      .eq('workspace_id', workspaceId)
      .eq('account_id', target.accountId)
      .eq('closing_date', target.closingDate)
      .eq('is_closed', true)
      .maybeSingle();

    if (lookupError) {
      throw lookupError;
    }

    if (data?.id) {
      const { error: reopenError } = await supabase.rpc('reopen_day', {
        p_closing_id: data.id,
        p_reason: reason,
      });
      if (reopenError) {
        throw reopenError;
      }
      reopenedCount += 1;
    }
  }

  return reopenedCount;
}
