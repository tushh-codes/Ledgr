import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { useWorkspace } from './workspace-context';

export function WorkspaceSwitcher() {
  const { t } = useTranslation();
  const { memberships, activeWorkspace, setActiveWorkspaceId } = useWorkspace();

  if (!activeWorkspace) {
    return null;
  }

  const roleLabel = t(`workspace.roles.${activeWorkspace.role}`);

  if (memberships.length <= 1) {
    return (
      <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/60 px-3 py-2">
        <span className="truncate text-sm font-semibold text-[var(--text)]">
          {activeWorkspace.workspaceName ?? t('common.appName')}
        </span>
        <Badge variant="neutral">{roleLabel}</Badge>
      </div>
    );
  }

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between px-1">
        <label
          htmlFor="workspace-switcher"
          className="text-[11px] font-medium text-[var(--text-muted)]"
        >
          {t('workspace.switcherLabel')}
        </label>
        <Badge variant="neutral">{roleLabel}</Badge>
      </div>
      <select
        id="workspace-switcher"
        value={activeWorkspace.workspaceId}
        onChange={(e) => setActiveWorkspaceId(e.target.value)}
        className="h-9 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2.5 text-sm font-medium text-[var(--text)]"
      >
        {memberships.map((ws) => (
          <option key={ws.workspaceId} value={ws.workspaceId}>
            {ws.workspaceName ?? ws.workspaceId}
          </option>
        ))}
      </select>
    </div>
  );
}
