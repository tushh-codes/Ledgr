import { zodResolver } from '@hookform/resolvers/zod';
import { ForgotPasswordSchema, type ForgotPasswordInput } from '@ledgr/shared';
import { MailCheck } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { MIN_PASSWORD_LENGTH, WEB_ROUTES } from '@/config/constants';
import { getAuthRedirectUrl } from '@/lib/env';
import { getSupabaseClient } from '@/lib/supabase';
import { AuthShell } from './AuthShell';
import { TextField } from './TextField';
import { mapAuthErrorKey } from './auth-errors';

export function ForgotPasswordPage() {
  const { t } = useTranslation();
  const [formError, setFormError] = useState<string | null>(null);
  const [sentEmail, setSentEmail] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordInput>({
    resolver: zodResolver(ForgotPasswordSchema),
    defaultValues: { email: '' },
  });

  async function onSubmit(values: ForgotPasswordInput) {
    setFormError(null);
    const supabase = getSupabaseClient();
    const { error } = await supabase.auth.resetPasswordForEmail(values.email, {
      redirectTo: getAuthRedirectUrl(WEB_ROUTES.RESET_PASSWORD),
    });

    if (error) {
      setFormError(t(mapAuthErrorKey(error), { min: MIN_PASSWORD_LENGTH }));
      return;
    }

    setSentEmail(values.email);
  }

  if (sentEmail) {
    return (
      <AuthShell
        title={t('auth.resetSentTitle')}
        subtitle={t('auth.resetSentDescription', { email: sentEmail })}
      >
        <div className="flex flex-col items-center gap-4 py-2 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--in-bg)] text-[var(--in)]">
            <MailCheck className="h-6 w-6" aria-hidden="true" />
          </div>
          <Link to={WEB_ROUTES.LOGIN} className="w-full">
            <Button className="w-full">{t('auth.backToLoginLink')}</Button>
          </Link>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title={t('auth.forgotTitle')}
      subtitle={t('auth.forgotSubtitle')}
      footer={
        <Link to={WEB_ROUTES.LOGIN} className="font-semibold text-[var(--accent)] hover:underline">
          {t('auth.backToLoginLink')}
        </Link>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        {formError ? (
          <div
            role="alert"
            className="rounded-xl border border-[var(--out)]/30 bg-[var(--out-bg)] px-3.5 py-2.5 text-sm font-medium text-[var(--out)]"
          >
            {formError}
          </div>
        ) : null}

        <TextField
          label={t('auth.emailLabel')}
          type="email"
          autoComplete="email"
          placeholder={t('auth.emailPlaceholder')}
          error={errors.email?.message ? t(errors.email.message) : undefined}
          {...register('email')}
        />

        <Button type="submit" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? t('auth.sendingResetLink') : t('auth.sendResetLink')}
        </Button>
      </form>
    </AuthShell>
  );
}
