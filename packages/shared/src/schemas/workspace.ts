import { z } from 'zod';
import { MAX_STAFF_BACKDATE_DAYS } from '../constants/domain.js';
import { AccountKindSchema, NonNegativePaiseAmountSchema, ShortNameSchema } from './common.js';

export const WorkspaceAccountDraftSchema = z.object({
  name: ShortNameSchema,
  kind: AccountKindSchema,
  openingBalancePaise: NonNegativePaiseAmountSchema.default(0),
  enabled: z.boolean().default(true),
});
export type WorkspaceAccountDraft = z.infer<typeof WorkspaceAccountDraftSchema>;

export const CreateWorkspaceSchema = z.object({
  name: ShortNameSchema,
  openingCashPaise: NonNegativePaiseAmountSchema.default(0),
  accounts: z
    .array(WorkspaceAccountDraftSchema)
    .refine(
      (items) => items.some((item) => item.enabled),
      'workspace.validation.atLeastOneAccount',
    ),
});
export type CreateWorkspaceInput = z.infer<typeof CreateWorkspaceSchema>;

export const UpdateWorkspaceSettingsSchema = z.object({
  name: ShortNameSchema,
  fyStartMonth: z.coerce.number().int().min(1).max(12).optional(),
  staffBackdateDays: z.coerce
    .number()
    .int('workspace.validation.backdateInteger')
    .min(0, 'workspace.validation.backdateRange')
    .max(MAX_STAFF_BACKDATE_DAYS, 'workspace.validation.backdateRange')
    .optional(),
});
export type UpdateWorkspaceSettingsInput = z.infer<typeof UpdateWorkspaceSettingsSchema>;
