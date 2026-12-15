export const PAISE_PER_RUPEE = 100;
export const MAX_PAISE_AMOUNT = Number.MAX_SAFE_INTEGER;
export const MAX_DECIMAL_PLACES = 2;

export const DEFAULT_CURRENCY = 'INR';
export const DEFAULT_LOCALE = 'en-IN';
export const BUSINESS_TIMEZONE = 'Asia/Kolkata';

export const DEFAULT_FY_START_MONTH = 4;
export const DEFAULT_STAFF_BACKDATE_DAYS = 0;
export const MAX_STAFF_BACKDATE_DAYS = 365;

export const TXN_PAGE_SIZE = 50;
export const EXPORT_BATCH_SIZE = 500;
export const EXPORT_MAX_ROWS = 50_000;
export const RECENT_ENTRIES_LIMIT = 8;
export const ATTENTION_DAYS_LIMIT = 10;
export const UNDO_VOID_REASON = 'Undone by user';

export const DATE_RANGE_PRESETS = [
  'today',
  'yesterday',
  'this_week',
  'this_month',
  'last_month',
  'this_fy',
  'custom',
] as const;
export type DateRangePreset = (typeof DATE_RANGE_PRESETS)[number];

export const EXPORT_FORMATS = ['xlsx', 'pdf'] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];

export const INVITABLE_ROLES = ['admin', 'staff', 'viewer'] as const;
export type InvitableRole = (typeof INVITABLE_ROLES)[number];
export const INVITE_EXPIRY_DAYS = 7;
export const AUDIT_PAGE_SIZE = 50;

export const PARTY_KINDS = ['customer', 'supplier', 'other'] as const;
export type PartyKind = (typeof PARTY_KINDS)[number];

export const PARTY_ENTRY_KINDS = ['credit_given', 'payment_received', 'opening_balance'] as const;
export type PartyEntryKind = (typeof PARTY_ENTRY_KINDS)[number];

export const MAX_PHONE_LENGTH = 20;
export const IMPORT_MAX_PREVIEW_ROWS = 2_000;
export const IMPORT_ALLOWED_MIME_TYPES = [
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
  'application/octet-stream',
] as const;

export const MIN_PASSWORD_LENGTH = 10;
export const MAX_PASSWORD_LENGTH = 128;
export const MAX_NAME_LENGTH = 120;
export const MAX_NOTE_LENGTH = 500;
export const MAX_VOID_REASON_LENGTH = 250;

export const WORKSPACE_ROLES = ['owner', 'admin', 'staff', 'viewer'] as const;
export type WorkspaceRole = (typeof WORKSPACE_ROLES)[number];

export const ACCOUNT_KINDS = ['cash', 'upi', 'bank', 'other'] as const;
export type AccountKind = (typeof ACCOUNT_KINDS)[number];

export interface DefaultAccountTemplate {
  name: string;
  kind: AccountKind;
}

export const DEFAULT_ACCOUNT_TEMPLATES: readonly DefaultAccountTemplate[] = [
  { name: 'Cash', kind: 'cash' },
  { name: 'UPI', kind: 'upi' },
  { name: 'Bank', kind: 'bank' },
] as const;

export const TXN_DIRECTIONS = ['in', 'out'] as const;
export type TxnDirection = (typeof TXN_DIRECTIONS)[number];

export const TXN_STATUSES = ['active', 'void'] as const;
export type TxnStatus = (typeof TXN_STATUSES)[number];

export const CATEGORY_KINDS = ['income', 'expense'] as const;
export type CategoryKind = (typeof CATEGORY_KINDS)[number];

export const SUPPORTED_LANGUAGES = ['en', 'hi'] as const;
export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number];

export const CAPABILITIES = [
  'view_ledger',
  'add_transaction',
  'edit_transaction',
  'void_transaction',
  'close_day',
  'reopen_day',
  'manage_accounts',
  'manage_categories',
  'manage_parties',
  'export_reports',
  'manage_members',
  'view_audit_log',
  'manage_workspace_settings',
] as const;
export type Capability = (typeof CAPABILITIES)[number];

/**
 * Single source of truth for role-to-capability mapping (matches HANDOVER.md Section 5.8).
 * Backend RLS & RPCs enforce this authoritatively; UI uses it only to hide/disable controls.
 */
export const ROLE_CAPABILITIES: Record<WorkspaceRole, readonly Capability[]> = {
  owner: CAPABILITIES,
  admin: [
    'view_ledger',
    'add_transaction',
    'edit_transaction',
    'void_transaction',
    'close_day',
    'reopen_day',
    'manage_accounts',
    'manage_categories',
    'manage_parties',
    'export_reports',
    'view_audit_log',
  ],
  staff: ['view_ledger', 'add_transaction'],
  viewer: ['view_ledger', 'export_reports'],
} as const;

export function hasCapability(role: WorkspaceRole, capability: Capability): boolean {
  return ROLE_CAPABILITIES[role].includes(capability);
}
