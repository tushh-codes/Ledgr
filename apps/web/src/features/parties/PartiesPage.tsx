import { CreatePartySchema, PARTY_KINDS, type PartyKind } from '@ledgr/shared';
import { ChevronRight, Plus, Users } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { EmptyState } from '@/components/shared/EmptyState';
import { MoneyText } from '@/components/shared/MoneyText';
import { PageHeader } from '@/components/shared/PageHeader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { UI_LIMITS, WEB_ROUTES } from '@/config/constants';
import { useAuth } from '@/features/auth/auth-context';
import { usePermissions } from '@/features/workspace/usePermissions';
import { useWorkspace } from '@/features/workspace/workspace-context';
import { formatDisplayDate } from '@/lib/date';
import { useCreateParty, usePartyBalances } from './api';

export function PartiesPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { activeWorkspace } = useWorkspace();
  const { canManageParties } = usePermissions();
  const workspaceId = activeWorkspace?.workspaceId;

  const [dialogOpen, setDialogOpen] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [kind, setKind] = useState<PartyKind>('customer');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const partiesQuery = usePartyBalances(workspaceId);
  const createMutation = useCreateParty(workspaceId, user?.id);

  const parties = partiesQuery.data ?? [];
  const totalReceivablePaise = parties
    .filter((p) => p.isActive)
    .reduce((sum, p) => sum + Math.max(0, p.outstandingPaise), 0);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);

    const parsed = CreatePartySchema.safeParse({ name, phone, kind, notes });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? t('parties.loadError'));
      return;
    }

    try {
      await createMutation.mutateAsync(parsed.data);
      toast.success(t('parties.savedToast'));
      setName('');
      setPhone('');
      setNotes('');
      setDialogOpen(false);
    } catch {
      setFormError(t('parties.loadError'));
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('pages.parties.title')}
        subtitle={t('pages.parties.subtitle')}
        actions={
          canManageParties ? (
            <Button size="sm" onClick={() => setDialogOpen(true)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>{t('parties.addParty')}</span>
            </Button>
          ) : null
        }
      />

      <Card>
        <CardContent className="p-5">
          <p className="text-xs font-medium tracking-wide text-[var(--text-muted)] uppercase">
            {t('parties.totalReceivable')}
          </p>
          <MoneyText paise={totalReceivablePaise} className="mt-1 text-3xl font-bold" />
        </CardContent>
      </Card>

      {partiesQuery.isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: UI_LIMITS.SKELETON_ROWS_DEFAULT }).map((_, idx) => (
            <Skeleton key={idx} className="h-16 w-full rounded-2xl" />
          ))}
        </div>
      ) : partiesQuery.isError ? (
        <EmptyState
          icon={Users}
          title={t('parties.loadError')}
          description={t('parties.emptyDescription')}
        />
      ) : parties.length === 0 ? (
        <EmptyState
          icon={Users}
          title={t('parties.emptyTitle')}
          description={t('parties.emptyDescription')}
          action={
            canManageParties ? (
              <Button onClick={() => setDialogOpen(true)}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>{t('parties.addParty')}</span>
              </Button>
            ) : undefined
          }
        />
      ) : (
        <Card>
          <CardContent className="divide-y divide-[var(--border)] p-0">
            {parties.map((party) => (
              <Link
                key={party.partyId}
                to={`${WEB_ROUTES.PARTIES}/${party.partyId}`}
                className="flex items-center justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-[var(--surface-muted)]/60"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-sm font-semibold">{party.name}</span>
                    <Badge variant="neutral">{t(`parties.kinds.${party.kind}`)}</Badge>
                  </div>
                  <p className="text-xs text-[var(--text-muted)]">
                    {party.phone ? `${party.phone} · ` : ''}
                    {party.lastActivityDate
                      ? t('parties.lastActivity', {
                          date: formatDisplayDate(party.lastActivityDate),
                        })
                      : t('parties.settled')}
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {t('parties.outstanding')}
                    </p>
                    <MoneyText paise={party.outstandingPaise} className="text-sm" />
                  </div>
                  <ChevronRight className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
                </div>
              </Link>
            ))}
          </CardContent>
        </Card>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen} title={t('parties.addParty')}>
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError ? (
            <div
              role="alert"
              className="rounded-xl border border-[var(--out)]/30 bg-[var(--out-bg)] px-3 py-2 text-sm text-[var(--out)]"
            >
              {formError}
            </div>
          ) : null}

          <div className="space-y-1.5">
            <label htmlFor="party-name" className="block text-sm font-medium">
              {t('parties.nameLabel')}
            </label>
            <Input
              id="party-name"
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t('parties.namePlaceholder')}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="party-phone" className="block text-sm font-medium">
                {t('parties.phoneLabel')}
              </label>
              <Input id="party-phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="party-kind" className="block text-sm font-medium">
                {t('parties.kindLabel')}
              </label>
              <select
                id="party-kind"
                value={kind}
                onChange={(e) => setKind(e.target.value as PartyKind)}
                className="h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-sm"
              >
                {PARTY_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {t(`parties.kinds.${k}`)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="party-notes" className="block text-sm font-medium">
              {t('parties.notesLabel')}
            </label>
            <Input id="party-notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={createMutation.isPending}>
              {createMutation.isPending ? t('common.saving') : t('common.save')}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
