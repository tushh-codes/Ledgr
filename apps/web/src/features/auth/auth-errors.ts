import { HTTP_STATUS } from '@ledgr/shared';

interface AuthErrorLike {
  message?: string;
  code?: string;
  status?: number;
}

/**
 * Maps Supabase Auth errors to safe, user-friendly i18n keys.
 */
export function mapAuthErrorKey(error: unknown): string {
  if (!error || typeof error !== 'object') {
    return 'auth.errors.generic';
  }

  const err = error as AuthErrorLike;
  const code = (err.code ?? '').toLowerCase();
  const message = (err.message ?? '').toLowerCase();

  if (
    err.status === HTTP_STATUS.TOO_MANY_REQUESTS ||
    code.includes('rate_limit') ||
    message.includes('rate limit')
  ) {
    return 'auth.errors.rateLimited';
  }

  if (code === 'invalid_credentials' || message.includes('invalid login credentials')) {
    return 'auth.errors.invalidCredentials';
  }

  if (code === 'email_not_confirmed' || message.includes('email not confirmed')) {
    return 'auth.errors.emailNotConfirmed';
  }

  if (
    code === 'user_already_exists' ||
    message.includes('already registered') ||
    message.includes('already exists')
  ) {
    return 'auth.errors.userAlreadyExists';
  }

  if (code === 'weak_password' || message.includes('password should be at least')) {
    return 'auth.errors.weakPassword';
  }

  if (code === 'same_password' || message.includes('different from the old password')) {
    return 'auth.errors.samePassword';
  }

  return 'auth.errors.generic';
}
