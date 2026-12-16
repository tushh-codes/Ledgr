import { describe, expect, it } from 'vitest';
import type { AccountBalanceItem } from '@/features/accounts/api';
import {
  buildDailyBookAccountRows,
  computeCountedDifference,
  extractDayCloseErrorMessage,
  getDefaultCountedPaise,
} from './api';

const accounts: AccountBalanceItem[] = [
  {
    accountId: 'cash-1',
    workspaceId: 'ws-1',
    name: 'Cash',
    kind: 'cash',
    openingBalancePaise: 10_000,
    isActive: true,
    sortOrder: 1,
    totalInPaise: 5_000,
    totalOutPaise: 2_000,
    currentBalancePaise: 13_000,
    txnCount: 2,
  },
  {
    accountId: 'upi-1',
    workspaceId: 'ws-1',
    name: 'UPI',
    kind: 'upi',
    openingBalancePaise: 0,
    isActive: true,
    sortOrder: 2,
    totalInPaise: 0,
    totalOutPaise: 25_000,
    currentBalancePaise: -25_000,
    txnCount: 1,
  },
  {
    accountId: 'archived-1',
    workspaceId: 'ws-1',
    name: 'Old Account',
    kind: 'other',
    openingBalancePaise: 50_000,
    isActive: false,
    sortOrder: 3,
    totalInPaise: 0,
    totalOutPaise: 0,
    currentBalancePaise: 50_000,
    txnCount: 0,
  },
];

describe('day-close helpers', () => {
  it('excludes inactive accounts and carries forward multi-day opening balances including negative balances', () => {
    const rows = buildDailyBookAccountRows(
      accounts,
      [
        {
          accountId: 'cash-1',
          summaryDate: '2026-12-10',
          openingPaise: 10_000,
          inPaise: 5_000,
          outPaise: 2_000,
          expectedClosingPaise: 13_000,
        },
        {
          accountId: 'upi-1',
          summaryDate: '2026-12-15',
          openingPaise: 0,
          inPaise: 0,
          outPaise: 25_000,
          expectedClosingPaise: -25_000,
        },
      ],
      [],
      '2026-12-16',
    );

    expect(rows).toHaveLength(2);
    expect(rows[0]?.openingPaise).toBe(13_000);
    expect(rows[0]?.expectedClosingPaise).toBe(13_000);
    expect(rows[1]?.openingPaise).toBe(-25_000);
    expect(rows[1]?.expectedClosingPaise).toBe(-25_000);
  });

  it('prefers exact-day summary over prior carry-forward and attaches closing row', () => {
    const closingRow = {
      id: 'dc-1',
      workspace_id: 'ws-1',
      account_id: 'cash-1',
      closing_date: '2026-12-16',
      expected_paise: 18_000,
      counted_paise: 17_500,
      difference_paise: -500,
      note: 'Shortage',
      is_closed: true,
      closed_by: 'u-1',
      closed_at: '2026-12-16T12:00:00Z',
      reopened_by: null,
      reopened_at: null,
      reopen_reason: null,
      created_at: '2026-12-16T12:00:00Z',
      updated_at: '2026-12-16T12:00:00Z',
    };

    const rows = buildDailyBookAccountRows(
      [accounts[0]!],
      [
        {
          accountId: 'cash-1',
          summaryDate: '2026-12-15',
          openingPaise: 10_000,
          inPaise: 3_000,
          outPaise: 0,
          expectedClosingPaise: 13_000,
        },
        {
          accountId: 'cash-1',
          summaryDate: '2026-12-16',
          openingPaise: 13_000,
          inPaise: 5_000,
          outPaise: 0,
          expectedClosingPaise: 18_000,
        },
      ],
      [closingRow],
      '2026-12-16',
    );

    expect(rows[0]?.openingPaise).toBe(13_000);
    expect(rows[0]?.expectedClosingPaise).toBe(18_000);
    expect(rows[0]?.closing?.difference_paise).toBe(-500);
  });

  it('computes shortage, excess, balanced, null-counted, and negative-expected variance accurately', () => {
    expect(computeCountedDifference(12_500, 13_000)).toBe(-500);
    expect(computeCountedDifference(13_000, 13_000)).toBe(0);
    expect(computeCountedDifference(13_200, 13_000)).toBe(200);
    expect(computeCountedDifference(null, 13_000)).toBe(-13_000);
    expect(computeCountedDifference(0, -25_000)).toBe(25_000);
  });

  it('clamps negative expected balances to 0 and extracts readable database/runtime errors', () => {
    expect(getDefaultCountedPaise(-25_000)).toBe(0);
    expect(getDefaultCountedPaise(0)).toBe(0);
    expect(getDefaultCountedPaise(110_000)).toBe(110_000);

    expect(extractDayCloseErrorMessage(new Error('This day is already closed.'), 'fallback')).toBe(
      'This day is already closed.',
    );
    expect(
      extractDayCloseErrorMessage({ message: 'Counted amount cannot be negative.' }, 'fallback'),
    ).toBe('Counted amount cannot be negative.');
    expect(extractDayCloseErrorMessage({ message: '   ' }, 'fallback')).toBe('fallback');
    expect(extractDayCloseErrorMessage(null, 'fallback')).toBe('fallback');
  });
});
