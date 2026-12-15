import { z } from 'zod';
import {
  IsoDateSchema,
  NoteSchema,
  PaiseAmountSchema,
  TxnDirectionSchema,
  UuidSchema,
} from './common.js';

export const ImportCommitRowSchema = z.object({
  txnDate: IsoDateSchema,
  accountId: UuidSchema,
  categoryId: UuidSchema.nullable().optional(),
  direction: TxnDirectionSchema,
  amountPaise: PaiseAmountSchema,
  note: NoteSchema,
});
export type ImportCommitRow = z.infer<typeof ImportCommitRowSchema>;

export const ImportCommitRequestSchema = z.object({
  filename: z.string().trim().min(1).max(200),
  rows: z.array(ImportCommitRowSchema).min(1, 'At least one valid row is required'),
});
export type ImportCommitRequest = z.infer<typeof ImportCommitRequestSchema>;
