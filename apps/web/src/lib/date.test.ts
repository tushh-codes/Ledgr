import { describe, expect, it } from 'vitest';
import { formatDisplayDate, getTodayKolkata, shiftIsoDate } from './date';

describe('date helpers', () => {
  it('computes today in Asia/Kolkata across UTC midnight boundary', () => {
    // 2026-12-15T20:00:00Z is 2026-12-16 01:30 IST
    const utcEvening = new Date('2026-12-15T20:00:00Z');
    expect(getTodayKolkata(utcEvening)).toBe('2026-12-16');
  });

  it('formats YYYY-MM-DD dates consistently', () => {
    expect(formatDisplayDate('2026-12-15')).toBe('15 Dec 2026');
  });

  it('shifts ISO calendar dates cleanly', () => {
    expect(shiftIsoDate('2026-12-15', -1)).toBe('2026-12-14');
    expect(shiftIsoDate('2026-12-31', 1)).toBe('2027-01-01');
  });
});
