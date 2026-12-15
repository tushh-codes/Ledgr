import { describe, expect, it } from 'vitest';
import {
  buildTransactionSearchParams,
  computeFilteredTotals,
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
  it('round-trips URL filter params cleanly', () => {
    const params = buildTransactionSearchParams({
      preset: 'custom',
      from: '2026-12-01',
      to: '2026-12-15',
      accountId: 'acc-1',
      categoryId: '',
      partyId: 'party-1',
      direction: 'out',
      search: 'tea',
      includeVoided: true,
    });

    const parsed = parseTransactionFilters(params);
    expect(parsed.preset).toBe('custom');
    expect(parsed.from).toBe('2026-12-01');
    expect(parsed.to).toBe('2026-12-15');
    expect(parsed.accountId).toBe('acc-1');
    expect(parsed.partyId).toBe('party-1');
    expect(parsed.direction).toBe('out');
    expect(parsed.search).toBe('tea');
    expect(parsed.includeVoided).toBe(true);
  });

  it('excludes voided entries and transfers from daily net and summary totals', () => {
    const items: TransactionRecord[] = [
      makeTxn({ id: '1', direction: 'in', amountPaise: 10_000 }),
      makeTxn({ id: '2', direction: 'out', amountPaise: 2_500 }),
      makeTxn({
        id: '3',
        direction: 'out',
        amountPaise: 5_000,
        status: 'void',
        voidReason: 'typo',
      }),
      makeTxn({ id: '4', direction: 'out', amountPaise: 3_000, transferGroupId: 'grp-1' }),
    ];

    const groups = groupTransactionsByDate(items);
    expect(groups).toHaveLength(1);
    expect(groups[0]?.netPaise).toBe(7_500);

    expect(computeFilteredTotals(items)).toEqual({
      totalInPaise: 10_000,
      totalOutPaise: 2_500,
      netPaise: 7_500,
    });
  });

  it('computes staff minimum allowed date in Asia/Kolkata', () => {
    const ref = new Date('2026-12-15T10:00:00Z');
    expect(getStaffMinDate(0, ref)).toBe('2026-12-15');
    expect(getStaffMinDate(2, ref)).toBe('2026-12-13');
  });
});
