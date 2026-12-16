import { HTTP_STATUS } from '@ledgr/shared';

interface AuthErrorLike {
  message?: string;
  code?: string;
  status?: number;
}

/**
 * Parsed error parameters forwarded by Supabase Auth redirect callbacks.
 */
export interface AuthCallbackError {
  code?: string;
  description?: string;
}

/**
 * Extracts Supabase Auth error parameters from either URL search or hash.
 */
export function extractAuthCallbackError(search: string, hash: string): AuthCallbackError | null {
  const searchParams = new URLSearchParams(search);
  const hashParams = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash);

  const code =
    searchParams.get('error_code') ??
    hashParams.get('error_code') ??
    searchParams.get('error') ??
    hashParams.get('error') ??
    undefined;
  const description =
    searchParams.get('error_description') ?? hashParams.get('error_description') ?? undefined;

  if (!code && !description) {
    return null;
  }

  return {
    ...(code ? { code } : {}),
    ...(description ? { description: description.replace(/\+/g, ' ').trim() } : {}),
  };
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

  if (code === 'over_email_send_rate_limit' || message.includes('email rate limit')) {
    return 'auth.errors.emailRateLimited';
  }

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
    code === 'email_exists' ||
    code === 'identity_already_exists' ||
    message.includes('already registered') ||
    message.includes('already exists') ||
    message.includes('already in use')
  ) {
    return 'auth.errors.userAlreadyExists';
  }

  if (
    code === 'otp_expired' ||
    message.includes('link is invalid or has expired') ||
    message.includes('token has expired')
  ) {
    return 'auth.errors.otpExpired';
  }

  if (code === 'email_address_invalid' || code === 'email_address_not_authorized') {
    return 'auth.errors.invalidEmail';
  }

  if (code === 'signup_disabled') {
    return 'auth.errors.signupDisabled';
  }

  if (code === 'weak_password' || message.includes('password should be at least')) {
    return 'auth.errors.weakPassword';
  }

  if (code === 'same_password' || message.includes('different from the old password')) {
    return 'auth.errors.samePassword';
  }

  return 'auth.errors.generic';
}
