import { zodResolver } from '@hookform/resolvers/zod';
import { LoginSchema, type LoginInput } from '@ledgr/shared';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { MIN_PASSWORD_LENGTH, WEB_ROUTES } from '@/config/constants';
import { getAuthRedirectUrl } from '@/lib/env';
import { getSupabaseClient } from '@/lib/supabase';
import { AuthShell } from './AuthShell';
import { PasswordField } from './PasswordField';
import { TextField } from './TextField';
import { extractAuthCallbackError, mapAuthErrorKey } from './auth-errors';

interface LocationState {
  from?: string;
}

export function LoginPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const [formError, setFormError] = useState<string | null>(() => {
    const callbackError = extractAuthCallbackError(location.search, location.hash);
    if (!callbackError) {
      return null;
    }
    const mappedKey = mapAuthErrorKey({
      code: callbackError.code,
      message: callbackError.description,
    });
    if (mappedKey !== 'auth.errors.generic') {
      return t(mappedKey, { min: MIN_PASSWORD_LENGTH });
    }
    return callbackError.description ?? t('auth.errors.generic');
  });
  const [unconfirmedEmail, setUnconfirmedEmail] = useState<string | null>(null);
  const [isResending, setIsResending] = useState(false);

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
    setUnconfirmedEmail(null);
    const supabase = getSupabaseClient();
    const { error } = await supabase.auth.signInWithPassword({
      email: values.email,
      password: values.password,
    });

    if (error) {
      const errorKey = mapAuthErrorKey(error);
      if (errorKey === 'auth.errors.emailNotConfirmed') {
        setUnconfirmedEmail(values.email);
      }
      setFormError(t(errorKey, { min: MIN_PASSWORD_LENGTH }));
      return;
    }

    toast.success(t('auth.welcomeBackToast'));
    const redirectTo = (location.state as LocationState | null)?.from ?? WEB_ROUTES.APP;
    navigate(redirectTo, { replace: true });
  }

  async function handleResendConfirmation() {
    if (!unconfirmedEmail || isResending) {
      return;
    }

    setIsResending(true);
    try {
      const supabase = getSupabaseClient();
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: unconfirmedEmail,
        options: {
          emailRedirectTo: getAuthRedirectUrl(WEB_ROUTES.APP),
        },
      });

      if (error) {
        setFormError(t(mapAuthErrorKey(error), { min: MIN_PASSWORD_LENGTH }));
        return;
      }

      toast.success(t('auth.confirmationResentToast'));
    } finally {
      setIsResending(false);
    }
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
            <p>{formError}</p>
            {unconfirmedEmail ? (
              <button
                type="button"
                disabled={isResending}
                onClick={() => void handleResendConfirmation()}
                className="mt-1.5 text-xs font-semibold underline disabled:opacity-60"
              >
                {isResending ? t('auth.resendingConfirmation') : t('auth.resendConfirmationButton')}
              </button>
            ) : null}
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
