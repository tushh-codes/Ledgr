import type { Tables, WorkspaceMembershipSummary } from '@ledgr/shared';
import { createContext, useContext } from 'react';
import { STORAGE_KEYS } from '@/config/constants';

export type WorkspaceRow = Tables<'workspaces'>;

export interface WorkspaceContextValue {
  memberships: WorkspaceMembershipSummary[];
  activeWorkspace: WorkspaceMembershipSummary | null;
  workspaceDetails: WorkspaceRow | null;
  isLoading: boolean;
  isError: boolean;
  refetch: () => void;
  setActiveWorkspaceId: (workspaceId: string) => void;
}

export const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function readStoredWorkspaceId(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEYS.ACTIVE_WORKSPACE_ID);
  } catch {
    return null;
  }
}

export function writeStoredWorkspaceId(workspaceId: string): void {
  try {
    window.localStorage.setItem(STORAGE_KEYS.ACTIVE_WORKSPACE_ID, workspaceId);
  } catch {
    // Ignore storage errors in restricted browsing contexts.
  }
}

/**
 * Picks the active workspace matching stored preference, falling back to the first membership.
 */
export function resolveActiveWorkspace(
  memberships: readonly WorkspaceMembershipSummary[],
  preferredId: string | null,
): WorkspaceMembershipSummary | null {
  if (memberships.length === 0) {
    return null;
  }

  if (preferredId) {
    const match = memberships.find((item) => item.workspaceId === preferredId);
    if (match) {
      return match;
    }
  }

  return memberships[0] ?? null;
}

export function useWorkspace(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error('useWorkspace must be used inside WorkspaceProvider');
  }
  return ctx;
}
