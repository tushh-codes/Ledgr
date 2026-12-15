import { z } from 'zod';
import { INVITABLE_ROLES } from '../constants/domain.js';

export const InvitableRoleSchema = z.enum(INVITABLE_ROLES);

export const CreateInviteSchema = z.object({
  email: z.string().trim().email('auth.validation.emailInvalid'),
  role: InvitableRoleSchema,
});
export type CreateInviteInput = z.infer<typeof CreateInviteSchema>;

export const CreateInviteResponseSchema = z.object({
  inviteId: z.string().uuid(),
  email: z.string().email(),
  role: InvitableRoleSchema,
  expiresAt: z.string(),
  inviteUrl: z.string(),
});
export type CreateInviteResponse = z.infer<typeof CreateInviteResponseSchema>;

export const ChangeMemberRoleSchema = z.object({
  role: InvitableRoleSchema,
});
export type ChangeMemberRoleInput = z.infer<typeof ChangeMemberRoleSchema>;
