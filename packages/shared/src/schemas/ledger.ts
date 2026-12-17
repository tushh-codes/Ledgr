import { z } from 'zod';
import { EXPORT_FORMATS, MAX_VOID_REASON_LENGTH, TXN_DIRECTIONS } from '../constants/domain.js';
import {
  AccountKindSchema,
  CategoryKindSchema,
  IsoDateSchema,
  NonNegativePaiseAmountSchema,
  NoteSchema,
  PaiseAmountSchema,
  ShortNameSchema,
  TxnDirectionSchema,
  UuidSchema,
  VoidReasonSchema,
} from './common.js';

export const CreateAccountSchema = z.object({
  name: ShortNameSchema,
  kind: AccountKindSchema,
  openingBalancePaise: NonNegativePaiseAmountSchema.default(0),
});
export type CreateAccountInput = z.infer<typeof CreateAccountSchema>;

export const UpdateAccountSchema = z.object({
  name: ShortNameSchema,
  kind: AccountKindSchema,
  openingBalancePaise: NonNegativePaiseAmountSchema.optional(),
});
export type UpdateAccountInput = z.infer<typeof UpdateAccountSchema>;

export const CreateCategorySchema = z.object({
  name: ShortNameSchema,
  kind: CategoryKindSchema,
});
export type CreateCategoryInput = z.infer<typeof CreateCategorySchema>;

export const UpdateCategorySchema = z.object({
  name: ShortNameSchema,
});
export type UpdateCategoryInput = z.infer<typeof UpdateCategorySchema>;

export const CreateTransactionSchema = z.object({
  accountId: UuidSchema,
  direction: TxnDirectionSchema,
  amountPaise: PaiseAmountSchema,
  categoryId: UuidSchema.nullable().optional(),
  partyId: UuidSchema.nullable().optional(),
  txnDate: IsoDateSchema,
  note: NoteSchema,
});
export type CreateTransactionInput = z.infer<typeof CreateTransactionSchema>;

export const UpdateTransactionSchema = z.object({
  accountId: UuidSchema,
  direction: TxnDirectionSchema,
  amountPaise: PaiseAmountSchema,
  categoryId: UuidSchema.nullable().optional(),
  partyId: UuidSchema.nullable().optional(),
  txnDate: IsoDateSchema,
  note: NoteSchema,
});
export type UpdateTransactionInput = z.infer<typeof UpdateTransactionSchema>;

export const VoidTransactionSchema = z.object({
  reason: VoidReasonSchema,
});
export type VoidTransactionInput = z.infer<typeof VoidTransactionSchema>;

export const BulkVoidTransactionsSchema = z.object({
  transactionIds: z.array(UuidSchema).min(1),
  reason: VoidReasonSchema,
});
export type BulkVoidTransactionsInput = z.infer<typeof BulkVoidTransactionsSchema>;

export const VoidTransactionsByDateSchema = z.object({
  txnDate: IsoDateSchema,
  accountId: UuidSchema.nullable().optional(),
  reason: VoidReasonSchema,
});
export type VoidTransactionsByDateInput = z.infer<typeof VoidTransactionsByDateSchema>;

export const ResetWorkspaceDataSchema = z.object({
  confirmationName: ShortNameSchema,
  resetOpeningBalances: z.boolean().default(true),
});
export type ResetWorkspaceDataInput = z.infer<typeof ResetWorkspaceDataSchema>;

export const CreateTransferSchema = z
  .object({
    fromAccountId: UuidSchema,
    toAccountId: UuidSchema,
    amountPaise: PaiseAmountSchema,
    txnDate: IsoDateSchema,
    note: NoteSchema,
  })
  .refine((data) => data.fromAccountId !== data.toAccountId, {
    path: ['toAccountId'],
    message: 'transactions.validation.sameTransferAccount',
  });
export type CreateTransferInput = z.infer<typeof CreateTransferSchema>;

export const CloseDaySchema = z.object({
  accountId: UuidSchema,
  closingDate: IsoDateSchema,
  countedPaise: NonNegativePaiseAmountSchema,
  note: NoteSchema,
});
export type CloseDayInput = z.infer<typeof CloseDaySchema>;

export const ReopenDaySchema = z.object({
  reason: z
    .string()
    .trim()
    .min(1, 'dailyBook.validation.reopenReasonRequired')
    .max(MAX_VOID_REASON_LENGTH),
});
export type ReopenDayInput = z.infer<typeof ReopenDaySchema>;

export const ExportTransactionsQuerySchema = z.object({
  format: z.enum(EXPORT_FORMATS).default('xlsx'),
  from: IsoDateSchema.optional(),
  to: IsoDateSchema.optional(),
  accountId: UuidSchema.optional(),
  categoryId: UuidSchema.optional(),
  categoryIds: z
    .union([z.string(), z.array(z.string())])
    .optional()
    .transform((value) => {
      if (!value) {
        return undefined;
      }
      const raw = Array.isArray(value)
        ? value.flatMap((entry) => entry.split(','))
        : value.split(',');
      const cleaned = Array.from(new Set(raw.map((item) => item.trim()).filter(Boolean)));
      return cleaned.length > 0 ? cleaned : undefined;
    })
    .pipe(z.array(UuidSchema).optional()),
  direction: z.enum(TXN_DIRECTIONS).optional(),
  includeVoided: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
});
export type ExportTransactionsQuery = z.infer<typeof ExportTransactionsQuerySchema>;

export const DayBookReportQuerySchema = z.object({
  format: z.enum(EXPORT_FORMATS).default('pdf'),
  date: IsoDateSchema,
});
export type DayBookReportQuery = z.infer<typeof DayBookReportQuerySchema>;
