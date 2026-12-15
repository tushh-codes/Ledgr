export const API_PREFIX = '/api';

/**
 * Route pattern constants for Express route registration.
 */
export const API_ROUTE_PATTERNS = {
  HEALTH: '/health',
  API_BASE: API_PREFIX,
  ME: `${API_PREFIX}/me`,
  WORKSPACE_EXPORTS_TRANSACTIONS: `${API_PREFIX}/workspaces/:wid/exports/transactions`,
  WORKSPACE_REPORTS_DAY_BOOK: `${API_PREFIX}/workspaces/:wid/reports/day-book`,
  WORKSPACE_REPORTS_PARTY_STATEMENT: `${API_PREFIX}/workspaces/:wid/reports/party-statement/:partyId`,
  WORKSPACE_IMPORTS_PREVIEW: `${API_PREFIX}/workspaces/:wid/imports/preview`,
  WORKSPACE_IMPORTS_COMMIT: `${API_PREFIX}/workspaces/:wid/imports/commit`,
  WORKSPACE_INVITES: `${API_PREFIX}/workspaces/:wid/invites`,
} as const;

/**
 * Strongly-typed endpoint builders for frontend and integration tests.
 */
export const API_ROUTES = {
  HEALTH: API_ROUTE_PATTERNS.HEALTH,
  ME: API_ROUTE_PATTERNS.ME,
  EXPORTS_TRANSACTIONS: (workspaceId: string) =>
    `${API_PREFIX}/workspaces/${workspaceId}/exports/transactions`,
  REPORTS_DAY_BOOK: (workspaceId: string) =>
    `${API_PREFIX}/workspaces/${workspaceId}/reports/day-book`,
  REPORTS_PARTY_STATEMENT: (workspaceId: string, partyId: string) =>
    `${API_PREFIX}/workspaces/${workspaceId}/reports/party-statement/${partyId}`,
  IMPORTS_PREVIEW: (workspaceId: string) =>
    `${API_PREFIX}/workspaces/${workspaceId}/imports/preview`,
  IMPORTS_COMMIT: (workspaceId: string) => `${API_PREFIX}/workspaces/${workspaceId}/imports/commit`,
  INVITES: (workspaceId: string) => `${API_PREFIX}/workspaces/${workspaceId}/invites`,
} as const;

/**
 * Centralized frontend route paths.
 */
export const WEB_ROUTES = {
  ROOT: '/',
  LOGIN: '/login',
  SIGNUP: '/signup',
  FORGOT_PASSWORD: '/forgot-password',
  RESET_PASSWORD: '/reset-password',
  ACCEPT_INVITE: '/accept-invite',
  APP: '/app',
  TRANSACTIONS: '/app/transactions',
  DAILY_BOOK: '/app/daily-book',
  ACCOUNTS: '/app/accounts',
  PARTIES: '/app/parties',
  IMPORT: '/app/import',
  MEMBERS: '/app/members',
  AUDIT: '/app/audit',
  SETTINGS: '/app/settings',
} as const;
