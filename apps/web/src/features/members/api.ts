import {
  CreateInviteResponseSchema,
  type CreateInviteInput,
  type CreateInviteResponse,
  type InvitableRole,
  type Tables,
  type WorkspaceRole,
} from '@ledgr/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { QUERY_KEYS } from '@/config/constants';
import { useAuth } from '@/features/auth/auth-context';
import { apiFetch } from '@/lib/api';
import { API_ROUTES } from '@/config/constants';
import { getSupabaseClient } from '@/lib/supabase';

export interface WorkspaceMemberItem {
  userId: string;
  email: string;
  fullName: string;
  role: WorkspaceRole;
  createdAt: string;
}

export type WorkspaceInviteRow = Tables<'workspace_invites'>;

export async function sha256Hex(input: string): Promise<string> {
  const encoded = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function useWorkspaceMembers(workspaceId: string | undefined) {
  return useQuery({
    queryKey: QUERY_KEYS.MEMBERS(workspaceId ?? ''),
    enabled: Boolean(workspaceId),
    queryFn: async (): Promise<WorkspaceMemberItem[]> => {
      if (!workspaceId) return [];
      const supabase = getSupabaseClient();
      const { data, error } = await supabase.rpc('list_workspace_members', {
        p_workspace_id: workspaceId,
      });
      if (error) throw error;
      return (data ?? []).map((row) => ({
        userId: row.user_id,
        email: row.email,
        fullName: row.full_name,
        role: row.role,
        createdAt: row.created_at,
      }));
    },
  });
}

export function usePendingInvites(workspaceId: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: QUERY_KEYS.INVITES(workspaceId ?? ''),
    enabled: Boolean(workspaceId) && enabled,
    queryFn: async (): Promise<WorkspaceInviteRow[]> => {
      if (!workspaceId) return [];
      const supabase = getSupabaseClient();
      const { data, error } = await supabase
        .from('workspace_invites')
        .select('*')
        .eq('workspace_id', workspaceId)
        .is('accepted_at', null)
        .is('revoked_at', null)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useCreateInvite(workspaceId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: CreateInviteInput): Promise<CreateInviteResponse> => {
      if (!workspaceId) throw new Error('Workspace context required');
      const data = await apiFetch<unknown>(API_ROUTES.INVITES(workspaceId), {
        method: 'POST',
        body: JSON.stringify(input),
      });
      return CreateInviteResponseSchema.parse(data);
    },
    onSuccess: async () => {
      if (workspaceId) {
        await queryClient.invalidateQueries({ queryKey: QUERY_KEYS.INVITES(workspaceId) });
      }
    },
  });
}

export function useRevokeInvite(workspaceId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (inviteId: string) => {
      if (!workspaceId) throw new Error('Workspace context required');
      const supabase = getSupabaseClient();
      const { error } = await supabase
        .from('workspace_invites')
        .update({ revoked_at: new Date().toISOString() })
        .eq('id', inviteId)
        .eq('workspace_id', workspaceId);
      if (error) throw error;
    },
    onSuccess: async () => {
      if (workspaceId) {
        await queryClient.invalidateQueries({ queryKey: QUERY_KEYS.INVITES(workspaceId) });
      }
    },
  });
}

export function useChangeMemberRole(workspaceId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: { userId: string; role: InvitableRole }) => {
      if (!workspaceId) throw new Error('Workspace context required');
      const supabase = getSupabaseClient();
      const { error } = await supabase.rpc('change_member_role', {
        p_workspace_id: workspaceId,
        p_user_id: input.userId,
        p_new_role: input.role,
      });
      if (error) throw error;
    },
    onSuccess: async () => {
      if (workspaceId) {
        await queryClient.invalidateQueries({ queryKey: QUERY_KEYS.MEMBERS(workspaceId) });
      }
    },
  });
}

export function useRemoveMember(workspaceId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (userId: string) => {
      if (!workspaceId) throw new Error('Workspace context required');
      const supabase = getSupabaseClient();
      const { error } = await supabase.rpc('remove_workspace_member', {
        p_workspace_id: workspaceId,
        p_user_id: userId,
      });
      if (error) throw error;
    },
    onSuccess: async () => {
      if (workspaceId) {
        await queryClient.invalidateQueries({ queryKey: QUERY_KEYS.MEMBERS(workspaceId) });
      }
    },
  });
}

export function useAcceptInvite() {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  return useMutation({
    mutationFn: async (rawToken: string): Promise<string> => {
      const tokenHash = await sha256Hex(rawToken);
      const supabase = getSupabaseClient();
      const { data, error } = await supabase.rpc('accept_workspace_invite', {
        p_token_hash: tokenHash,
      });
      if (error || !data) throw error ?? new Error('Invite acceptance failed');
      return data;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: [QUERY_KEYS.ME, user?.id] });
    },
  });
}
