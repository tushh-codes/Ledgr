import { zodResolver } from '@hookform/resolvers/zod';
import { SignupSchema, type SignupInput } from '@ledgr/shared';
import { MailCheck } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { MIN_PASSWORD_LENGTH, WEB_ROUTES } from '@/config/constants';
import { getAuthRedirectUrl } from '@/lib/env';
import { getSupabaseClient } from '@/lib/supabase';
import { AuthShell } from './AuthShell';
import { PasswordField } from './PasswordField';
import { TextField } from './TextField';
import { mapAuthErrorKey } from './auth-errors';

export function SignupPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [formError, setFormError] = useState<string | null>(null);
  const [pendingConfirmationEmail, setPendingConfirmationEmail] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SignupInput>({
    resolver: zodResolver(SignupSchema),
    defaultValues: { fullName: '', email: '', password: '' },
  });

  async function onSubmit(values: SignupInput) {
    setFormError(null);
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.auth.signUp({
      email: values.email,
      password: values.password,
      options: {
        data: { full_name: values.fullName },
        emailRedirectTo: getAuthRedirectUrl(WEB_ROUTES.APP),
      },
    });

    if (error) {
      setFormError(t(mapAuthErrorKey(error), { min: MIN_PASSWORD_LENGTH }));
      return;
    }

    if (data.session) {
      navigate(WEB_ROUTES.APP, { replace: true });
      return;
    }

    setPendingConfirmationEmail(values.email);
  }

  if (pendingConfirmationEmail) {
    return (
      <AuthShell
        title={t('auth.confirmEmailTitle')}
        subtitle={t('auth.confirmEmailDescription', { email: pendingConfirmationEmail })}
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
      title={t('auth.signupTitle')}
      subtitle={t('auth.signupSubtitle')}
      footer={
        <span>
          {t('auth.haveAccountPrompt')}{' '}
          <Link
            to={WEB_ROUTES.LOGIN}
            className="font-semibold text-[var(--accent)] hover:underline"
          >
            {t('auth.signInButton')}
          </Link>
        </span>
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
          label={t('auth.fullNameLabel')}
          autoComplete="name"
          placeholder={t('auth.fullNamePlaceholder')}
          error={errors.fullName?.message ? t(errors.fullName.message) : undefined}
          {...register('fullName')}
        />

        <TextField
          label={t('auth.emailLabel')}
          type="email"
          autoComplete="email"
          placeholder={t('auth.emailPlaceholder')}
          error={errors.email?.message ? t(errors.email.message) : undefined}
          {...register('email')}
        />

        <PasswordField
          label={t('auth.passwordLabel')}
          autoComplete="new-password"
          placeholder={t('auth.passwordPlaceholder', { min: MIN_PASSWORD_LENGTH })}
          error={
            errors.password?.message
              ? t(errors.password.message, { min: MIN_PASSWORD_LENGTH })
              : undefined
          }
          {...register('password')}
        />

        <Button type="submit" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? t('auth.signingUp') : t('auth.signUpButton')}
        </Button>
      </form>
    </AuthShell>
  );
}
