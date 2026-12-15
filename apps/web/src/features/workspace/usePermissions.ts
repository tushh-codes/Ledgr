import { hasCapability, type Capability, type WorkspaceRole } from '@ledgr/shared';
import { useMemo } from 'react';
import { useWorkspace } from './workspace-context';

export interface WorkspacePermissions {
  role: WorkspaceRole | null;
  can: (capability: Capability) => boolean;
  canViewLedger: boolean;
  canAddTransaction: boolean;
  canEditTransaction: boolean;
  canVoidTransaction: boolean;
  canCloseDay: boolean;
  canReopenDay: boolean;
  canManageAccounts: boolean;
  canManageCategories: boolean;
  canManageParties: boolean;
  canExportReports: boolean;
  canManageMembers: boolean;
  canViewAuditLog: boolean;
  canManageWorkspaceSettings: boolean;
}

export function buildPermissions(role: WorkspaceRole | null): WorkspacePermissions {
  const can = (capability: Capability): boolean => role !== null && hasCapability(role, capability);

  return {
    role,
    can,
    canViewLedger: can('view_ledger'),
    canAddTransaction: can('add_transaction'),
    canEditTransaction: can('edit_transaction'),
    canVoidTransaction: can('void_transaction'),
    canCloseDay: can('close_day'),
    canReopenDay: can('reopen_day'),
    canManageAccounts: can('manage_accounts'),
    canManageCategories: can('manage_categories'),
    canManageParties: can('manage_parties'),
    canExportReports: can('export_reports'),
    canManageMembers: can('manage_members'),
    canViewAuditLog: can('view_audit_log'),
    canManageWorkspaceSettings: can('manage_workspace_settings'),
  };
}

/**
 * Exposes UI capability flags matching HANDOVER.md Section 5.8.
 * RLS remains the authoritative security boundary.
 */
export function usePermissions(): WorkspacePermissions {
  const { activeWorkspace } = useWorkspace();
  const role = activeWorkspace?.role ?? null;

  return useMemo(() => buildPermissions(role), [role]);
}
