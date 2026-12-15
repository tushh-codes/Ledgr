import {
  CreateWorkspaceSchema,
  DEFAULT_ACCOUNT_TEMPLATES,
  type WorkspaceAccountDraft,
} from '@ledgr/shared';
import { useQueryClient } from '@tanstack/react-query';
import { BookOpenCheck, Check, LogOut } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { AmountInput } from '@/components/shared/AmountInput';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { QUERY_KEYS } from '@/config/constants';
import { useAuth } from '@/features/auth/auth-context';
import { getSupabaseClient } from '@/lib/supabase';
import { cn } from '@/lib/utils';
import { writeStoredWorkspaceId } from './workspace-context';

export function OnboardingWizard() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { user, signOut } = useAuth();

  const [name, setName] = useState('');
  const [openingCashPaise, setOpeningCashPaise] = useState<number | null>(0);
  const [accounts, setAccounts] = useState<WorkspaceAccountDraft[]>(() =>
    DEFAULT_ACCOUNT_TEMPLATES.map((template) => ({
      name: template.name,
      kind: template.kind,
      openingBalancePaise: 0,
      enabled: true,
    })),
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const hasCashAccount = accounts.some((acc) => acc.enabled && acc.kind === 'cash');

  function toggleAccount(index: number) {
    setAccounts((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, enabled: !item.enabled } : item)),
    );
  }

  function renameAccount(index: number, nextName: string) {
    setAccounts((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, name: nextName } : item)),
    );
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);

    const safeOpening = hasCashAccount ? (openingCashPaise ?? 0) : 0;
    const preparedAccounts = accounts.map((acc) => ({
      ...acc,
      openingBalancePaise: acc.kind === 'cash' ? safeOpening : 0,
    }));

    const parsed = CreateWorkspaceSchema.safeParse({
      name,
      openingCashPaise: safeOpening,
      accounts: preparedAccounts,
    });

    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      const msg = firstIssue?.message ?? 'workspace.onboarding.createError';
      setFormError(msg.startsWith('workspace.') ? t(msg) : msg);
      return;
    }

    const enabledPayload = parsed.data.accounts
      .filter((acc) => acc.enabled)
      .map((acc) => ({
        name: acc.name,
        kind: acc.kind,
        opening_balance_paise: acc.openingBalancePaise,
      }));

    setIsSubmitting(true);
    try {
      const supabase = getSupabaseClient();
      const { data: workspaceId, error } = await supabase.rpc('create_workspace', {
        p_name: parsed.data.name,
        p_opening_cash_paise: parsed.data.openingCashPaise,
        p_accounts: enabledPayload,
      });

      if (error || !workspaceId) {
        setFormError(t('workspace.onboarding.createError'));
        return;
      }

      writeStoredWorkspaceId(workspaceId);
      toast.success(t('workspace.onboarding.createdToast'));
      await queryClient.invalidateQueries({ queryKey: [QUERY_KEYS.ME, user?.id] });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-[var(--bg)] px-4 py-10">
      <div className="w-full max-w-xl space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent)] text-[var(--accent-foreground)]">
              <BookOpenCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <span className="text-lg font-bold tracking-tight">{t('common.appName')}</span>
          </div>
          <Button variant="ghost" size="sm" onClick={() => void signOut()}>
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>{t('common.signOut')}</span>
          </Button>
        </div>

        <Card>
          <CardHeader className="space-y-1.5">
            <Badge variant="accent" className="w-fit">
              {t('workspace.onboarding.badge')}
            </Badge>
            <CardTitle className="text-xl">{t('workspace.onboarding.title')}</CardTitle>
            <CardDescription>{t('workspace.onboarding.subtitle')}</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-5" noValidate>
              {formError ? (
                <div
                  role="alert"
                  className="rounded-xl border border-[var(--out)]/30 bg-[var(--out-bg)] px-3.5 py-2.5 text-sm font-medium text-[var(--out)]"
                >
                  {formError}
                </div>
              ) : null}

              <div className="space-y-1.5">
                <label
                  htmlFor="workspace-name"
                  className="block text-sm font-medium text-[var(--text)]"
                >
                  {t('workspace.onboarding.businessNameLabel')}
                </label>
                <Input
                  id="workspace-name"
                  autoFocus
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t('workspace.onboarding.businessNamePlaceholder')}
                />
              </div>

              {hasCashAccount ? (
                <AmountInput
                  label={t('workspace.onboarding.openingCashLabel')}
                  valuePaise={openingCashPaise}
                  onPaiseChange={setOpeningCashPaise}
                />
              ) : null}

              <div className="space-y-2.5">
                <div>
                  <p className="text-sm font-medium text-[var(--text)]">
                    {t('workspace.onboarding.accountsHeading')}
                  </p>
                  <p className="text-xs text-[var(--text-muted)]">
                    {t('workspace.onboarding.accountsHint')}
                  </p>
                </div>

                <div className="space-y-2">
                  {accounts.map((acc, index) => (
                    <div
                      key={acc.kind}
                      className={cn(
                        'flex items-center gap-3 rounded-xl border px-3 py-2 transition-colors',
                        acc.enabled
                          ? 'border-[var(--accent)]/40 bg-[var(--surface)]'
                          : 'border-[var(--border)] bg-[var(--surface-muted)]/50 opacity-60',
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => toggleAccount(index)}
                        aria-pressed={acc.enabled}
                        aria-label={`${acc.name} (${acc.kind})`}
                        className={cn(
                          'flex h-6 w-6 shrink-0 items-center justify-center rounded-md border transition-colors',
                          acc.enabled
                            ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-foreground)]'
                            : 'border-[var(--border)] bg-[var(--surface)]',
                        )}
                      >
                        {acc.enabled ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : null}
                      </button>
                      <Input
                        value={acc.name}
                        disabled={!acc.enabled}
                        onChange={(e) => renameAccount(index, e.target.value)}
                        aria-label={`${acc.kind} account name`}
                        className="h-9 flex-1"
                      />
                      <Badge variant="neutral" className="uppercase">
                        {acc.kind}
                      </Badge>
                    </div>
                  ))}
                </div>
              </div>

              <Button type="submit" className="w-full" disabled={isSubmitting}>
                {isSubmitting
                  ? t('workspace.onboarding.submitting')
                  : t('workspace.onboarding.submitButton')}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
