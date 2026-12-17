import { describe, expect, it } from 'vitest';
import {
  buildTransactionSearchParams,
  computeFilteredTotals,
  getDefaultTransactionFilters,
  getStaffMinDate,
  groupTransactionsByDate,
  parseTransactionFilters,
  type TransactionRecord,
} from './filters';

const makeTxn = (overrides: Partial<TransactionRecord>): TransactionRecord => ({
  id: 'id-1',
  workspaceId: 'ws-1',
  accountId: 'acc-1',
  accountName: 'Cash',
  accountKind: 'cash',
  txnDate: '2026-12-15',
  direction: 'in',
  amountPaise: 1000,
  categoryId: 'cat-1',
  categoryName: 'Sales',
  partyId: null,
  partyName: null,
  note: '',
  transferGroupId: null,
  status: 'active',
  voidReason: null,
  createdAt: '2026-12-15T10:00:00Z',
  ...overrides,
});

describe('transactions helpers', () => {
  it('round-trips all URL filter params including custom date, multiple categories, party, search, direction, and voided', () => {
    const params = buildTransactionSearchParams({
      preset: 'custom',
      from: '2026-12-01',
      to: '2026-12-16',
      accountId: 'acc-1',
      categoryIds: ['cat-2', 'cat-5'],
      partyId: 'party-1',
      direction: 'out',
      search: '  tea snacks  ',
      includeVoided: true,
    });

    const parsed = parseTransactionFilters(params);
    expect(parsed.preset).toBe('custom');
    expect(parsed.from).toBe('2026-12-01');
    expect(parsed.to).toBe('2026-12-16');
    expect(parsed.accountId).toBe('acc-1');
    expect(parsed.categoryIds).toEqual(['cat-2', 'cat-5']);
    expect(parsed.partyId).toBe('party-1');
    expect(parsed.direction).toBe('out');
    expect(parsed.search).toBe('tea snacks');
    expect(parsed.includeVoided).toBe(true);

    // Backward-compatible fallback for legacy single categoryId links
    expect(parseTransactionFilters(new URLSearchParams('categoryId=cat-9')).categoryIds).toEqual([
      'cat-9',
    ]);
  });

  it('sanitizes invalid URL query params to safe defaults', () => {
    const parsed = parseTransactionFilters(
      new URLSearchParams('preset=bogus_preset&direction=sideways&voided=0'),
    );
    const defaults = getDefaultTransactionFilters();
    expect(parsed.preset).toBe(defaults.preset);
    expect(parsed.direction).toBe('');
    expect(parsed.includeVoided).toBe(false);
  });

  it('groups across multiple dates while excluding voided entries and transfers from daily net and summary totals', () => {
    const items: TransactionRecord[] = [
      makeTxn({ id: '1', txnDate: '2026-12-16', direction: 'in', amountPaise: 10_000 }),
      makeTxn({ id: '2', txnDate: '2026-12-16', direction: 'out', amountPaise: 2_500 }),
      makeTxn({
        id: '3',
        txnDate: '2026-12-16',
        direction: 'out',
        amountPaise: 5_000,
        status: 'void',
        voidReason: 'typo',
      }),
      makeTxn({
        id: '4',
        txnDate: '2026-12-16',
        direction: 'out',
        amountPaise: 3_000,
        transferGroupId: 'grp-1',
      }),
      makeTxn({
        id: '5',
        txnDate: '2026-12-15',
        direction: 'out',
        amountPaise: 4_000,
        partyId: 'p-1',
        partyName: 'Sharma Hardware',
      }),
    ];

    const groups = groupTransactionsByDate(items);
    expect(groups).toHaveLength(2);
    expect(groups[0]?.date).toBe('2026-12-16');
    expect(groups[0]?.items).toHaveLength(4);
    expect(groups[0]?.inPaise).toBe(10_000);
    expect(groups[0]?.outPaise).toBe(2_500);
    expect(groups[0]?.netPaise).toBe(7_500);

    expect(groups[1]?.date).toBe('2026-12-15');
    expect(groups[1]?.netPaise).toBe(-4_000);

    expect(computeFilteredTotals(items)).toEqual({
      totalInPaise: 10_000,
      totalOutPaise: 6_500,
      netPaise: 3_500,
    });
  });

  it('computes staff minimum allowed date in Asia/Kolkata across UTC midnight', () => {
    const utcLate = new Date('2026-12-15T20:00:00Z'); // Dec 16 01:30 AM IST
    expect(getStaffMinDate(0, utcLate)).toBe('2026-12-16');
    expect(getStaffMinDate(2, utcLate)).toBe('2026-12-14');
    expect(getStaffMinDate(-5, utcLate)).toBe('2026-12-16');
  });
});
