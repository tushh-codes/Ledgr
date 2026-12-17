import {
  ALL_TIME_START_DATE,
  API_ERROR_CODES,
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
  HTTP_STATUS,
  LAST_30_DAYS_OFFSET,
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
  ALL_TIME_START_DATE,
  API_ERROR_CODES,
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
  HTTP_STATUS,
  LAST_30_DAYS_OFFSET,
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
    ['dashboard', workspaceId, 'summary', from, to] as const,
  DASHBOARD_SERIES: (workspaceId: string, from: string, to: string) =>
    ['dashboard', workspaceId, 'series', from, to] as const,
  DASHBOARD_EXPENSE_CATS: (workspaceId: string, from: string, to: string) =>
    ['dashboard', workspaceId, 'expense-cats', from, to] as const,
  DASHBOARD_INCOME_KINDS: (workspaceId: string, from: string, to: string) =>
    ['dashboard', workspaceId, 'income-kinds', from, to] as const,
  DASHBOARD_PREFIX: (workspaceId: string) => ['dashboard', workspaceId] as const,
  RECENT_TXNS: (workspaceId: string) => ['recent-txns', workspaceId] as const,
  AUDIT_LOG: (workspaceId: string, filterKey: string) => ['audit', workspaceId, filterKey] as const,
  AUDIT_LOG_PREFIX: (workspaceId: string) => ['audit', workspaceId] as const,
  PARTIES: (workspaceId: string) => ['parties', workspaceId] as const,
  PARTY_ENTRIES: (workspaceId: string, partyId: string) =>
    ['party-entries', workspaceId, partyId] as const,
  PARTY_ENTRIES_PREFIX: (workspaceId: string) => ['party-entries', workspaceId] as const,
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

export const INR_DENOMINATIONS = [500, 200, 100, 50, 20, 10, 5, 2, 1] as const;

export const SUPABASE_UNAUTHORIZED_CODES = [
  'PGRST301',
  'PGRST302',
  'PGRST303',
  'session_not_found',
  'session_expired',
  'bad_jwt',
  'invalid_jwt',
] as const;

export const UNAUTHORIZED_MESSAGE_PATTERNS = [
  'jwt expired',
  'invalid jwt',
  'invalid or expired session token',
  'missing or invalid authorization header',
  'missing bearer token',
  'session from session_id claim in jwt does not exist',
] as const;

export const CLOSED_DAY_ERROR_PATTERNS = [
  'this day is closed',
  'cannot move an entry out of a closed day',
] as const;

export const AUTO_REOPEN_DAY_REASON = 'Reopened automatically while saving ledger entry';

export const AUDIT_ENTITY_TYPES = [
  'transactions',
  'daily_closings',
  'accounts',
  'categories',
  'parties',
  'party_entries',
] as const;

export const AUDIT_ACTIONS = ['insert', 'update', 'void', 'close', 'reopen', 'delete'] as const;

export const AUDIT_HIDDEN_FIELDS = [
  'id',
  'workspace_id',
  'created_by',
  'updated_by',
  'created_at',
  'updated_at',
  'transfer_group_id',
  'closed_by',
  'reopened_by',
  'voided_by',
  'import_batch_id',
] as const;

export const MONTH_OPTIONS = [
  { value: 1, label: 'January' },
  { value: 2, label: 'February' },
  { value: 3, label: 'March' },
  { value: 4, label: 'April (India Standard FY)' },
  { value: 5, label: 'May' },
  { value: 6, label: 'June' },
  { value: 7, label: 'July' },
  { value: 8, label: 'August' },
  { value: 9, label: 'September' },
  { value: 10, label: 'October' },
  { value: 11, label: 'November' },
  { value: 12, label: 'December' },
] as const;

export const AUTH_SESSION_CONSTANTS = {
  UNAUTHORIZED_DEDUP_WINDOW_MS: 2_000,
} as const;

export const PUBLIC_AUTH_ROUTES: readonly string[] = [
  WEB_ROUTES.LOGIN,
  WEB_ROUTES.SIGNUP,
  WEB_ROUTES.FORGOT_PASSWORD,
  WEB_ROUTES.RESET_PASSWORD,
];
