import { z } from 'zod';
import {
  ACCOUNT_KINDS,
  CATEGORY_KINDS,
  MAX_NAME_LENGTH,
  MAX_NOTE_LENGTH,
  MAX_PAISE_AMOUNT,
  MAX_VOID_REASON_LENGTH,
  SUPPORTED_LANGUAGES,
  TXN_DIRECTIONS,
  TXN_STATUSES,
  WORKSPACE_ROLES,
} from '../constants/domain.js';
import { API_LIMITS } from '../constants/http.js';

export const WorkspaceRoleSchema = z.enum(WORKSPACE_ROLES);
export const AccountKindSchema = z.enum(ACCOUNT_KINDS);
export const TxnDirectionSchema = z.enum(TXN_DIRECTIONS);
export const TxnStatusSchema = z.enum(TXN_STATUSES);
export const CategoryKindSchema = z.enum(CATEGORY_KINDS);
export const SupportedLanguageSchema = z.enum(SUPPORTED_LANGUAGES);

export const UuidSchema = z.string().uuid('Must be a valid UUID');

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
export const IsoDateSchema = z.string().regex(ISO_DATE_REGEX, 'Date must be in YYYY-MM-DD format');

/**
 * Positive monetary amount in integer paise. Never accepts floats or non-positive values.
 */
export const PaiseAmountSchema = z
  .number()
  .int('Amount must be an integer in paise')
  .positive('Amount must be greater than zero')
  .max(MAX_PAISE_AMOUNT, 'Amount exceeds safe integer limit');

/**
 * Non-negative monetary amount in integer paise (valid for opening balances and counted cash).
 */
export const NonNegativePaiseAmountSchema = z
  .number()
  .int('Amount must be an integer in paise')
  .min(0, 'Amount cannot be negative')
  .max(MAX_PAISE_AMOUNT, 'Amount exceeds safe integer limit');

export const ShortNameSchema = z.string().trim().min(1, 'Name is required').max(MAX_NAME_LENGTH);

export const NoteSchema = z.string().trim().max(MAX_NOTE_LENGTH).default('');

export const VoidReasonSchema = z
  .string()
  .trim()
  .min(1, 'Void reason is required')
  .max(MAX_VOID_REASON_LENGTH);

export const PaginationQuerySchema = z.object({
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(API_LIMITS.MAX_PAGE_SIZE)
    .default(API_LIMITS.DEFAULT_PAGE_SIZE),
  cursor: z.string().min(1).optional(),
});
export type PaginationQuery = z.infer<typeof PaginationQuerySchema>;
