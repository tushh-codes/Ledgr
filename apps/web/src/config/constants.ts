import {
  API_ROUTES,
  ATTENTION_DAYS_LIMIT,
  AUDIT_PAGE_SIZE,
  BUSINESS_TIMEZONE,
  DATE_RANGE_PRESETS,
  DEFAULT_ACCOUNT_TEMPLATES,
  DEFAULT_CURRENCY,
  DEFAULT_FY_START_MONTH,
  DEFAULT_LOCALE,
  EXPORT_FORMATS,
  INVITABLE_ROLES,
  MAX_DECIMAL_PLACES,
  MAX_PAISE_AMOUNT,
  MAX_STAFF_BACKDATE_DAYS,
  MIN_PASSWORD_LENGTH,
  PAISE_PER_RUPEE,
  PARTY_KINDS,
  RECENT_ENTRIES_LIMIT,
  TXN_DIRECTIONS,
  TXN_PAGE_SIZE,
  UNDO_VOID_REASON,
  WEB_ROUTES,
} from '@ledgr/shared';

export {
  API_ROUTES,
  ATTENTION_DAYS_LIMIT,
  AUDIT_PAGE_SIZE,
  BUSINESS_TIMEZONE,
  DATE_RANGE_PRESETS,
  DEFAULT_ACCOUNT_TEMPLATES,
  DEFAULT_CURRENCY,
  DEFAULT_FY_START_MONTH,
  DEFAULT_LOCALE,
  EXPORT_FORMATS,
  INVITABLE_ROLES,
  MAX_DECIMAL_PLACES,
  MAX_PAISE_AMOUNT,
  MAX_STAFF_BACKDATE_DAYS,
  MIN_PASSWORD_LENGTH,
  PAISE_PER_RUPEE,
  PARTY_KINDS,
  RECENT_ENTRIES_LIMIT,
  TXN_DIRECTIONS,
  TXN_PAGE_SIZE,
  UNDO_VOID_REASON,
  WEB_ROUTES,
};

export const QUERY_KEYS = {
  ME: 'me',
  WORKSPACE: 'workspace',
  ACCOUNTS: (workspaceId: string) => ['accounts', workspaceId] as const,
  CATEGORIES: (workspaceId: string) => ['categories', workspaceId] as const,
  TRANSACTIONS: (workspaceId: string, filterKey: string) =>
    ['transactions', workspaceId, filterKey] as const,
  TRANSACTIONS_PREFIX: (workspaceId: string) => ['transactions', workspaceId] as const,
  DAILY_BOOK: (workspaceId: string, date: string) => ['daily-book', workspaceId, date] as const,
  DAILY_BOOK_PREFIX: (workspaceId: string) => ['daily-book', workspaceId] as const,
  ATTENTION_DAYS: (workspaceId: string) => ['attention-days', workspaceId] as const,
  DASHBOARD_SUMMARY: (workspaceId: string, from: string, to: string) =>
    ['dashboard-summary', workspaceId, from, to] as const,
  DASHBOARD_SERIES: (workspaceId: string, from: string, to: string) =>
    ['dashboard-series', workspaceId, from, to] as const,
  DASHBOARD_EXPENSE_CATS: (workspaceId: string, from: string, to: string) =>
    ['dashboard-expense-cats', workspaceId, from, to] as const,
  DASHBOARD_INCOME_KINDS: (workspaceId: string, from: string, to: string) =>
    ['dashboard-income-kinds', workspaceId, from, to] as const,
  DASHBOARD_PREFIX: (workspaceId: string) => ['dashboard', workspaceId] as const,
  RECENT_TXNS: (workspaceId: string) => ['recent-txns', workspaceId] as const,
  MEMBERS: (workspaceId: string) => ['members', workspaceId] as const,
  INVITES: (workspaceId: string) => ['invites', workspaceId] as const,
  AUDIT_LOG: (workspaceId: string, filterKey: string) => ['audit', workspaceId, filterKey] as const,
  PARTIES: (workspaceId: string) => ['parties', workspaceId] as const,
  PARTY_ENTRIES: (workspaceId: string, partyId: string) =>
    ['party-entries', workspaceId, partyId] as const,
  IMPORT_BATCHES: (workspaceId: string) => ['import-batches', workspaceId] as const,
} as const;

export const STORAGE_KEYS = {
  THEME: 'ledgr.theme',
  LANGUAGE: 'ledgr.language',
  ACTIVE_WORKSPACE_ID: 'ledgr.workspace_id',
  LAST_ACCOUNT_ID: 'ledgr.last_account_id',
  OFFLINE_QUEUE: 'ledgr.offline_queue',
} as const;

export const QUERY_DEFAULTS = {
  STALE_TIME_MS: 30_000,
  GC_TIME_MS: 300_000,
  RETRY_COUNT: 1,
} as const;

export const KEYBOARD_SHORTCUTS = {
  QUICK_ADD: 'n',
  COMMAND_PALETTE: 'k',
} as const;

export const UI_LIMITS = {
  SKELETON_ROWS_DEFAULT: 5,
  SEARCH_DEBOUNCE_MS: 300,
  TOAST_DURATION_MS: 4_000,
  UNDO_TOAST_DURATION_MS: 6_000,
} as const;

export const CHART_PALETTE = [
  '#0f766e',
  '#2563eb',
  '#d97706',
  '#e11d48',
  '#7c3aed',
  '#059669',
  '#64748b',
] as const;

export const DEFAULT_API_URL = 'http://localhost:4000';

export const CURRENCY_SYMBOL = '₹';
