import { CreatePartySchema, PARTY_KINDS, type PartyKind } from '@ledgr/shared';
import { ChevronRight, Plus, Search, Users } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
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
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { UI_LIMITS, WEB_ROUTES } from '@/config/constants';
import { useAuth } from '@/features/auth/auth-context';
import { usePermissions } from '@/features/workspace/usePermissions';
import { useWorkspace } from '@/features/workspace/workspace-context';
import { formatDisplayDate } from '@/lib/date';
import { cn } from '@/lib/utils';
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
  const [searchQuery, setSearchQuery] = useState('');
  const [kindFilter, setKindFilter] = useState<'all' | PartyKind>('all');

  const partiesQuery = usePartyBalances(workspaceId);
  const createMutation = useCreateParty(workspaceId, user?.id);

  const parties = useMemo(() => partiesQuery.data ?? [], [partiesQuery.data]);
  const totalReceivablePaise = parties
    .filter((p) => p.isActive)
    .reduce((sum, p) => sum + Math.max(0, p.outstandingPaise), 0);

  const customerCount = parties.filter((p) => p.kind === 'customer').length;
  const supplierCount = parties.filter((p) => p.kind === 'supplier').length;

  const filteredParties = useMemo(() => {
    const term = searchQuery.trim().toLowerCase();
    return parties.filter((party) => {
      if (kindFilter !== 'all' && party.kind !== kindFilter) {
        return false;
      }
      if (!term) {
        return true;
      }
      return party.name.toLowerCase().includes(term) || party.phone.toLowerCase().includes(term);
    });
  }, [kindFilter, parties, searchQuery]);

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

      {/* Plain-English Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-medium tracking-wide text-[var(--text-muted)] uppercase">
              {t('parties.totalReceivable')}
            </p>
            <MoneyText
              paise={totalReceivablePaise}
              direction={totalReceivablePaise > 0 ? 'in' : undefined}
              className="mt-1 text-3xl font-bold"
            />
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-medium tracking-wide text-[var(--text-muted)] uppercase">
              {t('parties.totalParties')}
            </p>
            <p className="mt-1 text-3xl font-bold tabular-nums text-[var(--text)]">
              {parties.length}
            </p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              {`${customerCount} ${t('parties.kinds.customer')} · ${supplierCount} ${t('parties.kinds.supplier')}`}
            </p>
          </CardContent>
        </Card>
      </div>

      {parties.length > 0 ? (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 sm:max-w-xs">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
              aria-hidden="true"
            />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('parties.searchPlaceholder')}
              aria-label={t('parties.searchPlaceholder')}
              className="pl-9"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(['all', ...PARTY_KINDS] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setKindFilter(tab)}
                className={cn(
                  'rounded-lg px-3 py-1.5 text-xs font-medium transition-colors',
                  kindFilter === tab
                    ? 'bg-[var(--accent)] text-[var(--accent-foreground)]'
                    : 'border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text)]',
                )}
              >
                {tab === 'all' ? t('common.all') : t(`parties.kinds.${tab}`)}
              </button>
            ))}
          </div>
        </div>
      ) : null}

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
      ) : filteredParties.length === 0 ? (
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
            {filteredParties.map((party) => {
              const isSettled = party.outstandingPaise === 0;
              const isReceivable = party.outstandingPaise > 0;
              return (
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
                        : t('parties.noActivity')}
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    {isSettled ? (
                      <Badge variant="in">{t('parties.settled')}</Badge>
                    ) : (
                      <div className="text-right">
                        <p className="text-[11px] text-[var(--text-muted)]">
                          {isReceivable ? t('parties.youWillGet') : t('parties.youOwe')}
                        </p>
                        <MoneyText
                          paise={Math.abs(party.outstandingPaise)}
                          direction={isReceivable ? 'in' : 'out'}
                          className="text-sm font-semibold"
                        />
                      </div>
                    )}
                    <ChevronRight className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
                  </div>
                </Link>
              );
            })}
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
              <Select
                id="party-kind"
                value={kind}
                onChange={(e) => setKind(e.target.value as PartyKind)}
              >
                {PARTY_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {t(`parties.kinds.${k}`)}
                  </option>
                ))}
              </Select>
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
