import type { AccountKind, DateRangePreset, TxnDirection, TxnStatus } from '@ledgr/shared';
import { DATE_RANGE_PRESETS, DEFAULT_FY_START_MONTH, TXN_DIRECTIONS } from '@/config/constants';
import { getTodayKolkata, resolveDateRangePreset, shiftIsoDate } from '@/lib/date';

export interface TransactionFilterState {
  preset: DateRangePreset;
  from: string;
  to: string;
  accountId: string;
  categoryIds: string[];
  partyId: string;
  direction: '' | TxnDirection;
  search: string;
  includeVoided: boolean;
}

export interface TransactionRecord {
  id: string;
  workspaceId: string;
  accountId: string;
  accountName: string;
  accountKind: AccountKind;
  txnDate: string;
  direction: TxnDirection;
  amountPaise: number;
  categoryId: string | null;
  categoryName: string | null;
  partyId: string | null;
  partyName: string | null;
  note: string;
  transferGroupId: string | null;
  status: TxnStatus;
  voidReason: string | null;
  createdAt: string;
}

export interface DailyTransactionGroup {
  date: string;
  items: TransactionRecord[];
  inPaise: number;
  outPaise: number;
  netPaise: number;
}

export interface FilteredTotals {
  totalInPaise: number;
  totalOutPaise: number;
  netPaise: number;
}

export function getDefaultTransactionFilters(
  fyStartMonth: number = DEFAULT_FY_START_MONTH,
): TransactionFilterState {
  const { from, to } = resolveDateRangePreset('this_month', fyStartMonth);
  return {
    preset: 'this_month',
    from,
    to,
    accountId: '',
    categoryIds: [],
    partyId: '',
    direction: '',
    search: '',
    includeVoided: false,
  };
}

export function parseTransactionFilters(
  params: URLSearchParams,
  fyStartMonth: number = DEFAULT_FY_START_MONTH,
): TransactionFilterState {
  const rawPreset = params.get('preset') as DateRangePreset | null;
  const preset: DateRangePreset =
    rawPreset && DATE_RANGE_PRESETS.includes(rawPreset) ? rawPreset : 'this_month';

  const resolved = resolveDateRangePreset(preset, fyStartMonth);
  const singleDate = params.get('date') ?? params.get('from') ?? resolved.from;
  const from =
    preset === 'single_day'
      ? singleDate
      : preset === 'custom'
        ? (params.get('from') ?? resolved.from)
        : resolved.from;
  const to =
    preset === 'single_day'
      ? singleDate
      : preset === 'custom'
        ? (params.get('to') ?? resolved.to)
        : resolved.to;
  const rawDir = params.get('direction');
  const direction: '' | TxnDirection =
    rawDir && TXN_DIRECTIONS.includes(rawDir as TxnDirection) ? (rawDir as TxnDirection) : '';

  const multiCategoryParams = params
    .getAll('categoryIds')
    .flatMap((entry) => entry.split(','))
    .map((item) => item.trim())
    .filter(Boolean);
  const legacyCategoryId = (params.get('categoryId') ?? '').trim();
  const categoryIds =
    multiCategoryParams.length > 0
      ? Array.from(new Set(multiCategoryParams))
      : legacyCategoryId
        ? [legacyCategoryId]
        : [];

  return {
    preset,
    from,
    to,
    accountId: params.get('accountId') ?? '',
    categoryIds,
    partyId: params.get('partyId') ?? '',
    direction,
    search: params.get('q') ?? '',
    includeVoided: params.get('voided') === '1',
  };
}

export function buildTransactionSearchParams(state: TransactionFilterState): URLSearchParams {
  const params = new URLSearchParams();
  if (state.preset !== 'this_month') {
    params.set('preset', state.preset);
  }
  if (state.preset === 'single_day' && state.from) {
    params.set('date', state.from);
  }
  if (state.preset === 'custom') {
    if (state.from) params.set('from', state.from);
    if (state.to) params.set('to', state.to);
  }
  if (state.accountId) params.set('accountId', state.accountId);
  if (state.categoryIds.length > 0) {
    params.set('categoryIds', state.categoryIds.join(','));
  }
  if (state.partyId) params.set('partyId', state.partyId);
  if (state.direction) params.set('direction', state.direction);
  if (state.search.trim()) params.set('q', state.search.trim());
  if (state.includeVoided) params.set('voided', '1');
  return params;
}

/**
 * Groups transactions by txnDate while computing daily Money In/Out/Net
 * (excluding voided entries and transfers).
 */
export function groupTransactionsByDate(
  items: readonly TransactionRecord[],
): DailyTransactionGroup[] {
  const groups = new Map<string, DailyTransactionGroup>();

  for (const item of items) {
    let group = groups.get(item.txnDate);
    if (!group) {
      group = {
        date: item.txnDate,
        items: [],
        inPaise: 0,
        outPaise: 0,
        netPaise: 0,
      };
      groups.set(item.txnDate, group);
    }

    group.items.push(item);

    if (item.status === 'active' && item.transferGroupId === null) {
      if (item.direction === 'in') {
        group.inPaise += item.amountPaise;
        group.netPaise += item.amountPaise;
      } else {
        group.outPaise += item.amountPaise;
        group.netPaise -= item.amountPaise;
      }
    }
  }

  return Array.from(groups.values());
}

export function computeFilteredTotals(items: readonly TransactionRecord[]): FilteredTotals {
  let totalInPaise = 0;
  let totalOutPaise = 0;

  for (const item of items) {
    if (item.status === 'active' && item.transferGroupId === null) {
      if (item.direction === 'in') {
        totalInPaise += item.amountPaise;
      } else {
        totalOutPaise += item.amountPaise;
      }
    }
  }

  return {
    totalInPaise,
    totalOutPaise,
    netPaise: totalInPaise - totalOutPaise,
  };
}

export function getStaffMinDate(
  staffBackdateDays: number,
  referenceDate: Date = new Date(),
): string {
  return shiftIsoDate(getTodayKolkata(referenceDate), -Math.max(0, staffBackdateDays));
}
