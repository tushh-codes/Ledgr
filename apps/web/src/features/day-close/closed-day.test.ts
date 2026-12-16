import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AUTO_REOPEN_DAY_REASON } from '@/config/constants';
import { isClosedDayError, reopenClosedDayAccounts } from './closed-day';

const mockMaybeSingle = vi.fn();
const mockRpc = vi.fn();

vi.mock('@/lib/supabase', () => ({
  getSupabaseClient: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          eq: () => ({
            eq: () => ({
              eq: () => ({
                maybeSingle: mockMaybeSingle,
              }),
            }),
          }),
        }),
      }),
    }),
    rpc: mockRpc,
  }),
}));

describe('closed-day helpers', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('detects Postgres closed-day trigger errors accurately', () => {
    expect(
      isClosedDayError({
        code: '23514',
        message:
          'This day is closed for the selected account. Reopen the day before modifying entries.',
      }),
    ).toBe(true);
    expect(
      isClosedDayError(
        new Error('Cannot move an entry out of a closed day. Reopen the day first.'),
      ),
    ).toBe(true);
    expect(isClosedDayError(new Error('Staff cannot add entries more than 0 days ago.'))).toBe(
      false,
    );
    expect(isClosedDayError(null)).toBe(false);
  });

  it('deduplicates targets and invokes reopen_day RPC only for closed rows', async () => {
    mockMaybeSingle
      .mockResolvedValueOnce({ data: { id: 'closing-1' }, error: null })
      .mockResolvedValueOnce({ data: null, error: null });
    mockRpc.mockResolvedValue({ error: null });

    const count = await reopenClosedDayAccounts({
      workspaceId: 'ws-1',
      targets: [
        { accountId: 'acc-1', closingDate: '2026-12-16' },
        { accountId: 'acc-1', closingDate: '2026-12-16' },
        { accountId: 'acc-2', closingDate: '2026-12-16' },
      ],
    });

    expect(count).toBe(1);
    expect(mockMaybeSingle).toHaveBeenCalledTimes(2);
    expect(mockRpc).toHaveBeenCalledTimes(1);
    expect(mockRpc).toHaveBeenCalledWith('reopen_day', {
      p_closing_id: 'closing-1',
      p_reason: AUTO_REOPEN_DAY_REASON,
    });
  });
});
