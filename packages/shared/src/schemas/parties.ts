import { z } from 'zod';
import { MAX_PHONE_LENGTH, PARTY_KINDS } from '../constants/domain.js';
import {
  IsoDateSchema,
  NoteSchema,
  PaiseAmountSchema,
  ShortNameSchema,
  UuidSchema,
} from './common.js';

export const PartyKindSchema = z.enum(PARTY_KINDS);

export const CreatePartySchema = z.object({
  name: ShortNameSchema,
  phone: z.string().trim().max(MAX_PHONE_LENGTH).default(''),
  kind: PartyKindSchema.default('customer'),
  notes: NoteSchema,
});
export type CreatePartyInput = z.infer<typeof CreatePartySchema>;

export const UpdatePartySchema = CreatePartySchema;
export type UpdatePartyInput = z.infer<typeof UpdatePartySchema>;

export const RecordCreditGivenSchema = z.object({
  partyId: UuidSchema,
  entryDate: IsoDateSchema,
  amountPaise: PaiseAmountSchema,
  note: NoteSchema,
  accountId: UuidSchema.nullable().optional(),
});
export type RecordCreditGivenInput = z.infer<typeof RecordCreditGivenSchema>;

export const RecordPartySettlementSchema = z.object({
  partyId: UuidSchema,
  accountId: UuidSchema,
  entryDate: IsoDateSchema,
  amountPaise: PaiseAmountSchema,
  note: NoteSchema,
});
export type RecordPartySettlementInput = z.infer<typeof RecordPartySettlementSchema>;
