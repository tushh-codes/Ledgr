import {
  API_ERROR_CODES,
  HTTP_STATUS,
  type Database,
  type WorkspaceMembershipSummary,
  type WorkspaceRole,
} from '@ledgr/shared';
import type { SupabaseClient } from '@supabase/supabase-js';
import { AppError } from '../../middleware/error.js';

interface MembershipRow {
  workspace_id: string;
  role: WorkspaceRole;
  workspaces: { name: string } | { name: string }[] | null;
}

/**
 * Loads the signed-in user's workspace memberships through the user-scoped client.
 */
export async function listUserMemberships(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<WorkspaceMembershipSummary[]> {
  const { data, error } = await supabase
    .from('workspace_members')
    .select('workspace_id, role, workspaces(name)')
    .eq('user_id', userId);

  if (error) {
    throw new AppError(
      HTTP_STATUS.INTERNAL_SERVER_ERROR,
      API_ERROR_CODES.INTERNAL_ERROR,
      'Failed to load workspace memberships',
    );
  }

  if (!data) {
    return [];
  }

  return (data as unknown as MembershipRow[]).map((row) => {
    const workspaceRel = Array.isArray(row.workspaces) ? row.workspaces[0] : row.workspaces;
    return {
      workspaceId: row.workspace_id,
      role: row.role,
      ...(workspaceRel?.name ? { workspaceName: workspaceRel.name } : {}),
    };
  });
}
