import { AUTO_REOPEN_DAY_REASON, CLOSED_DAY_ERROR_PATTERNS } from '@/config/constants';
import { getSupabaseClient } from '@/lib/supabase';

export interface ClosedDayTarget {
  accountId: string;
  accountName?: string;
  closingDate: string;
}

export interface ResolvedClosedDayTarget extends ClosedDayTarget {
  closingId: string;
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

function deduplicateTargets(targets: readonly ClosedDayTarget[]): ClosedDayTarget[] {
  const unique = new Map<string, ClosedDayTarget>();
  for (const target of targets) {
    if (!target.accountId || !target.closingDate) {
      continue;
    }
    const key = `${target.accountId}|${target.closingDate}`;
    if (!unique.has(key)) {
      unique.set(key, target);
    }
  }
  return Array.from(unique.values());
}

/**
 * Finds which candidate (accountId, closingDate) targets are currently closed
 * so confirmation prompts name only the account(s)/date(s) actually locked.
 */
export async function findClosedDayTargets({
  workspaceId,
  targets,
}: {
  workspaceId: string;
  targets: readonly ClosedDayTarget[];
}): Promise<ResolvedClosedDayTarget[]> {
  const uniqueTargets = deduplicateTargets(targets);
  const supabase = getSupabaseClient();
  const resolved: ResolvedClosedDayTarget[] = [];

  for (const target of uniqueTargets) {
    const { data, error } = await supabase
      .from('daily_closings')
      .select('id')
      .eq('workspace_id', workspaceId)
      .eq('account_id', target.accountId)
      .eq('closing_date', target.closingDate)
      .eq('is_closed', true)
      .maybeSingle();

    if (error) {
      throw error;
    }

    if (data?.id) {
      resolved.push({
        ...target,
        closingId: data.id,
      });
    }
  }

  return resolved;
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
  targets: readonly (ClosedDayTarget | ResolvedClosedDayTarget)[];
  reason?: string;
}): Promise<number> {
  const supabase = getSupabaseClient();
  const preResolved = targets.filter(
    (item): item is ResolvedClosedDayTarget => 'closingId' in item && Boolean(item.closingId),
  );

  const toReopen: ResolvedClosedDayTarget[] =
    preResolved.length > 0 ? preResolved : await findClosedDayTargets({ workspaceId, targets });

  let reopenedCount = 0;
  for (const item of toReopen) {
    const { error: reopenError } = await supabase.rpc('reopen_day', {
      p_closing_id: item.closingId,
      p_reason: reason,
    });
    if (reopenError) {
      throw reopenError;
    }
    reopenedCount += 1;
  }

  return reopenedCount;
}
