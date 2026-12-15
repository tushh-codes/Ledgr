import { describe, expect, it } from 'vitest';
import { formatDisplayDate, getTodayKolkata, resolveDateRangePreset, shiftIsoDate } from './date';

describe('date helpers', () => {
  it('computes today in Asia/Kolkata across UTC midnight boundary', () => {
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

  it('resolves presets including Indian financial year (April start)', () => {
    const refDec = new Date('2026-12-15T10:00:00Z');
    expect(resolveDateRangePreset('today', 4, refDec)).toEqual({
      from: '2026-12-15',
      to: '2026-12-15',
    });
    expect(resolveDateRangePreset('this_month', 4, refDec)).toEqual({
      from: '2026-12-01',
      to: '2026-12-15',
    });
    expect(resolveDateRangePreset('last_month', 4, refDec)).toEqual({
      from: '2026-11-01',
      to: '2026-11-30',
    });
    expect(resolveDateRangePreset('this_fy', 4, refDec)).toEqual({
      from: '2026-04-01',
      to: '2026-12-15',
    });

    const refFeb = new Date('2027-02-10T10:00:00Z');
    expect(resolveDateRangePreset('this_fy', 4, refFeb)).toEqual({
      from: '2026-04-01',
      to: '2027-02-10',
    });
  });
});
