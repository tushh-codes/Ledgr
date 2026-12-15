import { describe, expect, it } from 'vitest';
import { buildPermissions } from './usePermissions';
import { resolveActiveWorkspace } from './workspace-context';

describe('resolveActiveWorkspace', () => {
  const sample = [
    { workspaceId: 'ws-1', role: 'owner' as const, workspaceName: 'Alpha' },
    { workspaceId: 'ws-2', role: 'staff' as const, workspaceName: 'Beta' },
  ];

  it('returns null when user has no memberships', () => {
    expect(resolveActiveWorkspace([], 'ws-1')).toBeNull();
  });

  it('prefers matching stored workspace id and falls back to first', () => {
    expect(resolveActiveWorkspace(sample, 'ws-2')?.workspaceId).toBe('ws-2');
    expect(resolveActiveWorkspace(sample, 'missing-id')?.workspaceId).toBe('ws-1');
    expect(resolveActiveWorkspace(sample, null)?.workspaceId).toBe('ws-1');
  });
});

describe('buildPermissions', () => {
  it('maps capabilities accurately per role (Section 5.8)', () => {
    const owner = buildPermissions('owner');
    expect(owner.canManageWorkspaceSettings).toBe(true);
    expect(owner.canManageMembers).toBe(true);
    expect(owner.canVoidTransaction).toBe(true);

    const admin = buildPermissions('admin');
    expect(admin.canManageWorkspaceSettings).toBe(false);
    expect(admin.canManageMembers).toBe(false);
    expect(admin.canReopenDay).toBe(true);
    expect(admin.canViewAuditLog).toBe(true);

    const staff = buildPermissions('staff');
    expect(staff.canViewLedger).toBe(true);
    expect(staff.canAddTransaction).toBe(true);
    expect(staff.canEditTransaction).toBe(false);
    expect(staff.canExportReports).toBe(false);
    expect(staff.canCloseDay).toBe(false);

    const viewer = buildPermissions('viewer');
    expect(viewer.canViewLedger).toBe(true);
    expect(viewer.canExportReports).toBe(true);
    expect(viewer.canAddTransaction).toBe(false);

    const none = buildPermissions(null);
    expect(none.canViewLedger).toBe(false);
  });
});
