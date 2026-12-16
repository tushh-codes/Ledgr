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
];

describe('day-close helpers', () => {
  it('carries forward prior day expected closing when target day has zero transactions', () => {
    const rows = buildDailyBookAccountRows(
      accounts,
      [
        {
          accountId: 'cash-1',
          summaryDate: '2026-12-14',
          openingPaise: 10_000,
          inPaise: 5_000,
          outPaise: 2_000,
          expectedClosingPaise: 13_000,
        },
      ],
      [],
      '2026-12-15',
    );

    expect(rows).toHaveLength(1);
    expect(rows[0]?.openingPaise).toBe(13_000);
    expect(rows[0]?.inPaise).toBe(0);
    expect(rows[0]?.expectedClosingPaise).toBe(13_000);
  });

  it('computes shortage/excess difference accurately', () => {
    expect(computeCountedDifference(12_500, 13_000)).toBe(-500);
    expect(computeCountedDifference(13_000, 13_000)).toBe(0);
    expect(computeCountedDifference(13_200, 13_000)).toBe(200);
    expect(computeCountedDifference(0, -25_000)).toBe(25_000);
  });

  it('clamps negative expected balances to 0 for physical counted defaults and extracts errors', () => {
    expect(getDefaultCountedPaise(-25_000)).toBe(0);
    expect(getDefaultCountedPaise(110_000)).toBe(110_000);
    expect(extractDayCloseErrorMessage(new Error('This day is already closed.'), 'fallback')).toBe(
      'This day is already closed.',
    );
    expect(
      extractDayCloseErrorMessage({ message: 'Counted amount cannot be negative.' }, 'fallback'),
    ).toBe('Counted amount cannot be negative.');
    expect(extractDayCloseErrorMessage(null, 'fallback')).toBe('fallback');
  });
});
