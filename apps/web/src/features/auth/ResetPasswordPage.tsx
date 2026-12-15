import { zodResolver } from '@hookform/resolvers/zod';
import { ResetPasswordSchema, type ResetPasswordInput } from '@ledgr/shared';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { MIN_PASSWORD_LENGTH, WEB_ROUTES } from '@/config/constants';
import { getSupabaseClient } from '@/lib/supabase';
import { AuthShell } from './AuthShell';
import { PasswordField } from './PasswordField';
import { useAuth } from './auth-context';
import { mapAuthErrorKey } from './auth-errors';

export function ResetPasswordPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { clearRecovery } = useAuth();
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordInput>({
    resolver: zodResolver(ResetPasswordSchema),
    defaultValues: { password: '', confirmPassword: '' },
  });

  async function onSubmit(values: ResetPasswordInput) {
    setFormError(null);
    const supabase = getSupabaseClient();
    const { error } = await supabase.auth.updateUser({ password: values.password });

    if (error) {
      setFormError(t(mapAuthErrorKey(error), { min: MIN_PASSWORD_LENGTH }));
      return;
    }

    clearRecovery();
    toast.success(t('auth.passwordUpdatedToast'));
    navigate(WEB_ROUTES.APP, { replace: true });
  }

  return (
    <AuthShell
      title={t('auth.resetTitle')}
      subtitle={t('auth.resetSubtitle')}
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

        <PasswordField
          label={t('auth.confirmPasswordLabel')}
          autoComplete="new-password"
          placeholder={t('auth.confirmPasswordPlaceholder')}
          error={errors.confirmPassword?.message ? t(errors.confirmPassword.message) : undefined}
          {...register('confirmPassword')}
        />

        <Button type="submit" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? t('auth.updatingPassword') : t('auth.updatePasswordButton')}
        </Button>
      </form>
    </AuthShell>
  );
}
