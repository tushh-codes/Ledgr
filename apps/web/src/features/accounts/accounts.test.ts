import { describe, expect, it } from 'vitest';
import { moveAccountOrder, sumActiveBalances, type AccountBalanceItem } from './api';

const sampleAccounts: AccountBalanceItem[] = [
  {
    accountId: 'a1',
    workspaceId: 'ws',
    name: 'Cash',
    kind: 'cash',
    openingBalancePaise: 1000,
    isActive: true,
    sortOrder: 1,
    totalInPaise: 500,
    totalOutPaise: 200,
    currentBalancePaise: 1300,
    txnCount: 2,
  },
  {
    accountId: 'a2',
    workspaceId: 'ws',
    name: 'UPI',
    kind: 'upi',
    openingBalancePaise: 0,
    isActive: true,
    sortOrder: 2,
    totalInPaise: 2000,
    totalOutPaise: 0,
    currentBalancePaise: 2000,
    txnCount: 1,
  },
  {
    accountId: 'a3',
    workspaceId: 'ws',
    name: 'Old Bank',
    kind: 'bank',
    openingBalancePaise: 5000,
    isActive: false,
    sortOrder: 3,
    totalInPaise: 0,
    totalOutPaise: 0,
    currentBalancePaise: 5000,
    txnCount: 0,
  },
];

describe('accounts helpers', () => {
  it('sums balances across active accounts only', () => {
    expect(sumActiveBalances(sampleAccounts)).toBe(3300);
  });

  it('reorders adjacent accounts cleanly and guards bounds', () => {
    expect(moveAccountOrder(sampleAccounts, 'a1', 'up')).toBeNull();
    expect(moveAccountOrder(sampleAccounts, 'a3', 'down')).toBeNull();
    expect(moveAccountOrder(sampleAccounts, 'a2', 'up')).toEqual(['a2', 'a1', 'a3']);
  });
});
