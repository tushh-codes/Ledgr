import { zodResolver } from '@hookform/resolvers/zod';
import { LoginSchema, type LoginInput } from '@ledgr/shared';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { MIN_PASSWORD_LENGTH, WEB_ROUTES } from '@/config/constants';
import { getSupabaseClient } from '@/lib/supabase';
import { AuthShell } from './AuthShell';
import { PasswordField } from './PasswordField';
import { TextField } from './TextField';
import { mapAuthErrorKey } from './auth-errors';

interface LocationState {
  from?: string;
}

function readCallbackError(search: string, hash: string): string | null {
  const searchParams = new URLSearchParams(search);
  const hashParams = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash);
  return searchParams.get('error_description') ?? hashParams.get('error_description') ?? null;
}

export function LoginPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const [formError, setFormError] = useState<string | null>(() =>
    readCallbackError(location.search, location.hash),
  );

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(LoginSchema),
    defaultValues: { email: '', password: '' },
  });

  async function onSubmit(values: LoginInput) {
    setFormError(null);
    const supabase = getSupabaseClient();
    const { error } = await supabase.auth.signInWithPassword({
      email: values.email,
      password: values.password,
    });

    if (error) {
      setFormError(t(mapAuthErrorKey(error), { min: MIN_PASSWORD_LENGTH }));
      return;
    }

    toast.success(t('auth.welcomeBackToast'));
    const redirectTo = (location.state as LocationState | null)?.from ?? WEB_ROUTES.APP;
    navigate(redirectTo, { replace: true });
  }

  return (
    <AuthShell
      title={t('auth.loginTitle')}
      subtitle={t('auth.loginSubtitle')}
      footer={
        <span>
          {t('auth.noAccountPrompt')}{' '}
          <Link
            to={WEB_ROUTES.SIGNUP}
            className="font-semibold text-[var(--accent)] hover:underline"
          >
            {t('auth.createAccountLink')}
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
          label={t('auth.emailLabel')}
          type="email"
          autoComplete="email"
          placeholder={t('auth.emailPlaceholder')}
          error={errors.email?.message ? t(errors.email.message) : undefined}
          {...register('email')}
        />

        <div className="space-y-1">
          <PasswordField
            label={t('auth.passwordLabel')}
            autoComplete="current-password"
            placeholder={t('auth.passwordPlaceholder', { min: MIN_PASSWORD_LENGTH })}
            error={
              errors.password?.message
                ? t(errors.password.message, { min: MIN_PASSWORD_LENGTH })
                : undefined
            }
            {...register('password')}
          />
          <div className="flex justify-end">
            <Link
              to={WEB_ROUTES.FORGOT_PASSWORD}
              className="text-xs font-medium text-[var(--accent)] hover:underline"
            >
              {t('auth.forgotPasswordLink')}
            </Link>
          </div>
        </div>

        <Button type="submit" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? t('auth.signingIn') : t('auth.signInButton')}
        </Button>
      </form>
    </AuthShell>
  );
}
