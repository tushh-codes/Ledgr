import {
  API_ROUTES,
  BUSINESS_TIMEZONE,
  DEFAULT_CURRENCY,
  DEFAULT_LOCALE,
  MAX_DECIMAL_PLACES,
  MAX_PAISE_AMOUNT,
  MIN_PASSWORD_LENGTH,
  PAISE_PER_RUPEE,
  WEB_ROUTES,
} from '@ledgr/shared';

export {
  API_ROUTES,
  BUSINESS_TIMEZONE,
  DEFAULT_CURRENCY,
  DEFAULT_LOCALE,
  MAX_DECIMAL_PLACES,
  MAX_PAISE_AMOUNT,
  MIN_PASSWORD_LENGTH,
  PAISE_PER_RUPEE,
  WEB_ROUTES,
};

export const STORAGE_KEYS = {
  THEME: 'ledgr.theme',
  LANGUAGE: 'ledgr.language',
  ACTIVE_WORKSPACE_ID: 'ledgr.workspace_id',
  LAST_ACCOUNT_ID: 'ledgr.last_account_id',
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
} as const;

export const DEFAULT_API_URL = 'http://localhost:4000';

export const CURRENCY_SYMBOL = '₹';
