import { CreateInviteSchema, INVITABLE_ROLES, type InvitableRole } from '@ledgr/shared';
import { Copy, Trash2, UserPlus, Users } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { EmptyState } from '@/components/shared/EmptyState';
import { PageHeader } from '@/components/shared/PageHeader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { usePermissions } from '@/features/workspace/usePermissions';
import { useWorkspace } from '@/features/workspace/workspace-context';
import { formatDisplayDate } from '@/lib/date';
import {
  useChangeMemberRole,
  useCreateInvite,
  usePendingInvites,
  useRemoveMember,
  useRevokeInvite,
  useWorkspaceMembers,
  type WorkspaceMemberItem,
} from './api';

export function MembersPage() {
  const { t } = useTranslation();
  const { activeWorkspace } = useWorkspace();
  const { canManageMembers } = usePermissions();
  const workspaceId = activeWorkspace?.workspaceId;

  const [inviteOpen, setInviteOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<InvitableRole>('staff');
  const [inviteUrl, setInviteUrl] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [removingMember, setRemovingMember] = useState<WorkspaceMemberItem | null>(null);

  const membersQuery = useWorkspaceMembers(workspaceId);
  const invitesQuery = usePendingInvites(workspaceId, canManageMembers);
  const createInviteMutation = useCreateInvite(workspaceId);
  const revokeInviteMutation = useRevokeInvite(workspaceId);
  const changeRoleMutation = useChangeMemberRole(workspaceId);
  const removeMemberMutation = useRemoveMember(workspaceId);

  async function handleCreateInvite(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    setInviteUrl(null);

    const parsed = CreateInviteSchema.safeParse({ email, role });
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message ?? 'auth.validation.emailInvalid';
      setFormError(t(msg));
      return;
    }

    try {
      const created = await createInviteMutation.mutateAsync(parsed.data);
      setInviteUrl(created.inviteUrl);
      setEmail('');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : t('members.loadError'));
    }
  }

  async function handleCopyUrl() {
    if (!inviteUrl) return;
    await navigator.clipboard.writeText(inviteUrl);
    toast.success(t('members.copiedToast'));
  }

  async function handleRoleChange(userId: string, nextRole: InvitableRole) {
    try {
      await changeRoleMutation.mutateAsync({ userId, role: nextRole });
      toast.success(t('members.roleUpdatedToast'));
    } catch {
      toast.error(t('members.loadError'));
    }
  }

  async function handleConfirmRemove() {
    if (!removingMember) return;
    try {
      await removeMemberMutation.mutateAsync(removingMember.userId);
      toast.success(t('members.removedToast'));
      setRemovingMember(null);
    } catch {
      toast.error(t('members.loadError'));
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('pages.members.title')}
        subtitle={t('pages.members.subtitle')}
        actions={
          canManageMembers ? (
            <Button
              size="sm"
              onClick={() => {
                setInviteUrl(null);
                setFormError(null);
                setInviteOpen(true);
              }}
            >
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              <span>{t('members.inviteButton')}</span>
            </Button>
          ) : null
        }
      />

      {membersQuery.isLoading ? (
        <Skeleton className="h-48 w-full rounded-2xl" />
      ) : membersQuery.isError ? (
        <EmptyState
          icon={Users}
          title={t('members.loadError')}
          description={t('pages.members.subtitle')}
        />
      ) : (
        <Card>
          <CardContent className="divide-y divide-[var(--border)] p-0">
            {(membersQuery.data ?? []).map((member) => {
              const isOwner = member.role === 'owner';
              return (
                <div
                  key={member.userId}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">
                      {member.fullName || member.email}
                    </p>
                    <p className="truncate text-xs text-[var(--text-muted)]">{member.email}</p>
                  </div>

                  <div className="flex items-center gap-2">
                    {canManageMembers && !isOwner ? (
                      <>
                        <select
                          aria-label={`${t('members.roleLabel')} for ${member.email}`}
                          value={member.role}
                          disabled={changeRoleMutation.isPending}
                          onChange={(e) =>
                            void handleRoleChange(member.userId, e.target.value as InvitableRole)
                          }
                          className="h-8 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 text-xs font-medium"
                        >
                          {INVITABLE_ROLES.map((r) => (
                            <option key={r} value={r}>
                              {t(`workspace.roles.${r}`)}
                            </option>
                          ))}
                        </select>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => setRemovingMember(member)}
                          aria-label={`Remove ${member.email}`}
                        >
                          <Trash2 className="h-4 w-4 text-[var(--out)]" aria-hidden="true" />
                        </Button>
                      </>
                    ) : (
                      <Badge variant={isOwner ? 'accent' : 'neutral'}>
                        {t(`workspace.roles.${member.role}`)}
                      </Badge>
                    )}
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      {canManageMembers ? (
        <Card>
          <CardHeader>
            <CardTitle>{t('members.pendingInvites')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {(invitesQuery.data ?? []).length === 0 ? (
              <p className="text-sm text-[var(--text-muted)]">{t('members.noInvites')}</p>
            ) : (
              (invitesQuery.data ?? []).map((inv) => (
                <div
                  key={inv.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] px-3.5 py-2.5"
                >
                  <div>
                    <p className="text-sm font-medium">{inv.email}</p>
                    <p className="text-xs text-[var(--text-muted)]">
                      {t(`workspace.roles.${inv.role}`)} ·{' '}
                      {t('members.expiresOn', {
                        date: formatDisplayDate(inv.expires_at.slice(0, 10)),
                      })}
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      void revokeInviteMutation
                        .mutateAsync(inv.id)
                        .then(() => toast.success(t('members.revokedToast')))
                    }
                  >
                    {t('members.revoke')}
                  </Button>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      ) : null}

      <Dialog
        open={inviteOpen}
        onOpenChange={setInviteOpen}
        title={t('members.inviteTitle')}
        description={t('members.inviteDescription')}
      >
        <form onSubmit={handleCreateInvite} className="space-y-4">
          {formError ? (
            <div
              role="alert"
              className="rounded-xl border border-[var(--out)]/30 bg-[var(--out-bg)] px-3 py-2 text-sm text-[var(--out)]"
            >
              {formError}
            </div>
          ) : null}

          <div className="space-y-1.5">
            <label htmlFor="invite-email" className="block text-sm font-medium">
              {t('members.emailLabel')}
            </label>
            <Input
              id="invite-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={t('auth.emailPlaceholder')}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="invite-role" className="block text-sm font-medium">
              {t('members.roleLabel')}
            </label>
            <select
              id="invite-role"
              value={role}
              onChange={(e) => setRole(e.target.value as InvitableRole)}
              className="h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-sm"
            >
              {INVITABLE_ROLES.map((r) => (
                <option key={r} value={r}>
                  {t(`workspace.roles.${r}`)}
                </option>
              ))}
            </select>
          </div>

          {inviteUrl ? (
            <div className="space-y-2 rounded-xl border border-[var(--in)]/30 bg-[var(--in-bg)] p-3">
              <p className="text-xs font-medium text-[var(--in)]">{t('members.inviteCreated')}</p>
              <div className="flex items-center gap-2">
                <Input readOnly value={inviteUrl} className="h-8 text-xs" />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void handleCopyUrl()}
                >
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t('members.copyLink')}</span>
                </Button>
              </div>
            </div>
          ) : null}

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setInviteOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={createInviteMutation.isPending}>
              {createInviteMutation.isPending ? t('common.saving') : t('members.sendInvite')}
            </Button>
          </div>
        </form>
      </Dialog>

      <ConfirmDialog
        open={Boolean(removingMember)}
        onOpenChange={(open) => {
          if (!open) setRemovingMember(null);
        }}
        title={t('members.removeConfirmTitle')}
        description={t('members.removeConfirmDescription', {
          name: removingMember?.fullName || removingMember?.email || '',
        })}
        destructive
        loading={removeMemberMutation.isPending}
        onConfirm={() => void handleConfirmRemove()}
      />
    </div>
  );
}
