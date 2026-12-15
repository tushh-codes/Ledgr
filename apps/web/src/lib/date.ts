import { format, parseISO, addDays } from 'date-fns';
import { BUSINESS_TIMEZONE } from '@/config/constants';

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
  return format(parsed, pattern);
}

/**
 * Shifts a YYYY-MM-DD calendar date by N days safely without timezone drift.
 */
export function shiftIsoDate(isoDate: string, deltaDays: number): string {
  const parsed = parseISO(isoDate);
  return format(addDays(parsed, deltaDays), 'yyyy-MM-dd');
}
