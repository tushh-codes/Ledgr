import { describe, expect, it } from 'vitest';
import {
  buildAuditFieldDiffs,
  buildAuditSummary,
  type AuditLookups,
  type AuditRow,
} from './audit-format';

const lookups: AuditLookups = {
  accountNames: new Map([['acc-1', 'UPI']]),
  categoryNames: new Map([['cat-1', 'Food']]),
  partyNames: new Map([['party-1', 'Sharma Hardware']]),
};

function makeLog(overrides: Partial<AuditRow>): AuditRow {
  return {
    id: 'log-1',
    workspace_id: 'ws-1',
    actor_id: 'user-1',
    entity_type: 'transactions',
    entity_id: 'entity-1',
    action: 'insert',
    before: null,
    after: null,
    created_at: '2026-12-16T10:31:00Z',
    ...overrides,
  };
}

describe('audit formatting helpers', () => {
  it('builds plain-English summaries for transactions and day reopen logs', () => {
    const txnLog = makeLog({
      entity_type: 'transactions',
      action: 'insert',
      after: {
        id: 'txn-1',
        workspace_id: 'ws-1',
        account_id: 'acc-1',
        category_id: 'cat-1',
        direction: 'out',
        amount_paise: 50_000,
        note: 'Team lunch',
      },
    });
    expect(buildAuditSummary(txnLog, lookups)).toBe('Money Out ₹500.00 · UPI · Food · Team lunch');

    const reopenLog = makeLog({
      entity_type: 'daily_closings',
      action: 'reopen',
      before: {
        id: 'close-1',
        account_id: 'acc-1',
        closing_date: '2026-12-16',
        is_closed: true,
      },
      after: {
        id: 'close-1',
        account_id: 'acc-1',
        closing_date: '2026-12-16',
        is_closed: false,
        reopen_reason: 'Missed payment entry',
      },
    });
    expect(buildAuditSummary(reopenLog, lookups)).toBe(
      'UPI · 16 Dec 2026 · Reason: Missed payment entry',
    );
  });

  it('filters out internal UUID fields and formats changed money, dates, and status values', () => {
    const reopenLog = makeLog({
      entity_type: 'daily_closings',
      action: 'reopen',
      before: {
        id: 'close-1',
        workspace_id: 'ws-1',
        closed_by: 'user-1',
        account_id: 'acc-1',
        closing_date: '2026-12-16',
        is_closed: true,
        reopen_reason: null,
      },
      after: {
        id: 'close-1',
        workspace_id: 'ws-1',
        closed_by: 'user-1',
        reopened_by: 'user-1',
        account_id: 'acc-1',
        closing_date: '2026-12-16',
        is_closed: false,
        reopen_reason: 'Add late entry',
      },
    });

    const diffs = buildAuditFieldDiffs(reopenLog, lookups);
    expect(diffs).toEqual([
      { field: 'is_closed', label: 'Day status', before: 'Closed', after: 'Open' },
      { field: 'reopen_reason', label: 'Reopen reason', before: '—', after: 'Add late entry' },
    ]);
  });
});
