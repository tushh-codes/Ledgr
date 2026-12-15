import {
  API_ERROR_CODES,
  HTTP_STATUS,
  INVITE_EXPIRY_DAYS,
  type CreateInviteInput,
  type CreateInviteResponse,
} from '@ledgr/shared';
import crypto from 'node:crypto';
import { getAdminClient } from '../../lib/admin.js';
import { AppError } from '../../middleware/error.js';

const TOKEN_BYTE_LENGTH = 32;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function hashInviteToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export async function createWorkspaceInvite(
  workspaceId: string,
  invitedByUserId: string,
  input: CreateInviteInput,
  webOrigin: string,
): Promise<CreateInviteResponse> {
  const admin = getAdminClient();
  const rawToken = crypto.randomBytes(TOKEN_BYTE_LENGTH).toString('hex');
  const tokenHash = hashInviteToken(rawToken);
  const expiresAt = new Date(Date.now() + INVITE_EXPIRY_DAYS * MS_PER_DAY).toISOString();

  const { data, error } = await admin
    .from('workspace_invites')
    .insert({
      workspace_id: workspaceId,
      email: input.email.toLowerCase(),
      role: input.role,
      token_hash: tokenHash,
      expires_at: expiresAt,
      invited_by: invitedByUserId,
    })
    .select('id, email, role, expires_at')
    .single();

  if (error || !data) {
    throw new AppError(
      HTTP_STATUS.INTERNAL_SERVER_ERROR,
      API_ERROR_CODES.INTERNAL_ERROR,
      'Failed to create workspace invite',
    );
  }

  const baseOrigin = webOrigin.split(',')[0]?.trim() || 'http://localhost:5173';
  const inviteUrl = `${baseOrigin}/accept-invite?token=${rawToken}`;

  return {
    inviteId: data.id,
    email: data.email,
    role: data.role as CreateInviteResponse['role'],
    expiresAt: data.expires_at,
    inviteUrl,
  };
}
