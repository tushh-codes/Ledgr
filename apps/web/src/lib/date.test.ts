import { describe, expect, it } from 'vitest';
import { formatDisplayDate, getTodayKolkata, resolveDateRangePreset, shiftIsoDate } from './date';

describe('date helpers', () => {
  it('computes today in Asia/Kolkata precisely across UTC 18:29:59Z / 18:30:00Z midnight boundary', () => {
    expect(getTodayKolkata(new Date('2026-12-15T18:29:59Z'))).toBe('2026-12-15');
    expect(getTodayKolkata(new Date('2026-12-15T18:30:00Z'))).toBe('2026-12-16');
    expect(getTodayKolkata(new Date('2026-12-15T20:00:00Z'))).toBe('2026-12-16');
  });

  it('formats YYYY-MM-DD dates consistently and falls back cleanly', () => {
    expect(formatDisplayDate('2026-12-15')).toBe('15 Dec 2026');
    expect(formatDisplayDate('2026-12-15', 'EEE, dd MMM yyyy')).toBe('Tue, 15 Dec 2026');
    expect(formatDisplayDate('invalid-date')).toBe('invalid-date');
  });

  it('shifts ISO calendar dates across months, years, and leap years', () => {
    expect(shiftIsoDate('2026-12-15', -1)).toBe('2026-12-14');
    expect(shiftIsoDate('2026-12-31', 1)).toBe('2027-01-01');
    expect(shiftIsoDate('2027-01-01', -1)).toBe('2026-12-31');
    expect(shiftIsoDate('2024-02-28', 1)).toBe('2024-02-29');
    expect(shiftIsoDate('2024-03-01', -1)).toBe('2024-02-29');
  });

  it('resolves all 7 presets including Indian FY boundary before/after April and January FY', () => {
    const refTue = new Date('2026-12-15T10:00:00Z'); // Tuesday
    expect(resolveDateRangePreset('today', 4, refTue)).toEqual({
      from: '2026-12-15',
      to: '2026-12-15',
    });
    expect(resolveDateRangePreset('yesterday', 4, refTue)).toEqual({
      from: '2026-12-14',
      to: '2026-12-14',
    });
    expect(resolveDateRangePreset('this_week', 4, refTue)).toEqual({
      from: '2026-12-14', // Monday of that week
      to: '2026-12-15',
    });
    expect(resolveDateRangePreset('this_month', 4, refTue)).toEqual({
      from: '2026-12-01',
      to: '2026-12-15',
    });
    expect(resolveDateRangePreset('last_month', 4, refTue)).toEqual({
      from: '2026-11-01',
      to: '2026-11-30',
    });
    expect(resolveDateRangePreset('this_fy', 4, refTue)).toEqual({
      from: '2026-04-01',
      to: '2026-12-15',
    });

    // January last_month rolls cleanly into December of prior year; FY stays 2026-04-01
    const refJan = new Date('2027-01-10T10:00:00Z');
    expect(resolveDateRangePreset('last_month', 4, refJan)).toEqual({
      from: '2026-12-01',
      to: '2026-12-31',
    });
    expect(resolveDateRangePreset('this_fy', 4, refJan)).toEqual({
      from: '2026-04-01',
      to: '2027-01-10',
    });

    // Calendar FY (startMonth = 1)
    expect(resolveDateRangePreset('this_fy', 1, refJan)).toEqual({
      from: '2027-01-01',
      to: '2027-01-10',
    });

    // Last 30 days, all time, and single day
    expect(resolveDateRangePreset('last_30_days', 4, refTue)).toEqual({
      from: '2026-11-16',
      to: '2026-12-15',
    });
    expect(resolveDateRangePreset('all_time', 4, refTue)).toEqual({
      from: '2000-01-01',
      to: '2026-12-15',
    });
    expect(resolveDateRangePreset('single_day', 4, refTue)).toEqual({
      from: '2026-12-15',
      to: '2026-12-15',
    });
  });
});
