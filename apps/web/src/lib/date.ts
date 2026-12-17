import type { DateRangePreset } from '@ledgr/shared';
import {
  addDays,
  endOfMonth,
  format,
  parseISO,
  startOfMonth,
  startOfWeek,
  subMonths,
} from 'date-fns';
import {
  ALL_TIME_START_DATE,
  BUSINESS_TIMEZONE,
  DEFAULT_FY_START_MONTH,
  LAST_30_DAYS_OFFSET,
} from '@/config/constants';

const kolkataIsoFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: BUSINESS_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/**
 * Returns today's calendar date (YYYY-MM-DD) evaluated in Asia/Kolkata.
 */
export function getTodayKolkata(referenceDate: Date = new Date()): string {
  return kolkataIsoFormatter.format(referenceDate);
}

/**
 * Formats a YYYY-MM-DD date string for human display (e.g. "15 Dec 2026").
 */
export function formatDisplayDate(isoDate: string, pattern = 'dd MMM yyyy'): string {
  const parsed = parseISO(isoDate);
  if (Number.isNaN(parsed.getTime())) {
    return isoDate;
  }
  return format(parsed, pattern);
}

/**
 * Shifts a YYYY-MM-DD calendar date by N days safely without timezone drift.
 */
export function shiftIsoDate(isoDate: string, deltaDays: number): string {
  const parsed = parseISO(isoDate);
  return format(addDays(parsed, deltaDays), 'yyyy-MM-dd');
}

export interface DateRange {
  from: string;
  to: string;
}

/**
 * Resolves a named preset into inclusive [from, to] YYYY-MM-DD bounds in Asia/Kolkata.
 */
export function resolveDateRangePreset(
  preset: DateRangePreset,
  fyStartMonth: number = DEFAULT_FY_START_MONTH,
  referenceDate: Date = new Date(),
): DateRange {
  const todayStr = getTodayKolkata(referenceDate);
  const today = parseISO(todayStr);

  switch (preset) {
    case 'today':
      return { from: todayStr, to: todayStr };
    case 'yesterday': {
      const yest = shiftIsoDate(todayStr, -1);
      return { from: yest, to: yest };
    }
    case 'this_week': {
      const monday = startOfWeek(today, { weekStartsOn: 1 });
      return { from: format(monday, 'yyyy-MM-dd'), to: todayStr };
    }
    case 'this_month': {
      const start = startOfMonth(today);
      return { from: format(start, 'yyyy-MM-dd'), to: todayStr };
    }
    case 'last_month': {
      const prev = subMonths(today, 1);
      return {
        from: format(startOfMonth(prev), 'yyyy-MM-dd'),
        to: format(endOfMonth(prev), 'yyyy-MM-dd'),
      };
    }
    case 'last_30_days':
      return { from: shiftIsoDate(todayStr, LAST_30_DAYS_OFFSET), to: todayStr };
    case 'this_fy': {
      const currentMonth = today.getMonth() + 1;
      const fyYear = currentMonth >= fyStartMonth ? today.getFullYear() : today.getFullYear() - 1;
      const fyStart = new Date(fyYear, fyStartMonth - 1, 1);
      return { from: format(fyStart, 'yyyy-MM-dd'), to: todayStr };
    }
    case 'all_time':
      return { from: ALL_TIME_START_DATE, to: todayStr };
    case 'single_day':
      return { from: todayStr, to: todayStr };
    case 'custom':
    default:
      return { from: format(startOfMonth(today), 'yyyy-MM-dd'), to: todayStr };
  }
}
