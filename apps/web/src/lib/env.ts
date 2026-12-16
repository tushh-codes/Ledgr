import { z } from 'zod';
import { DEFAULT_API_URL } from '@/config/constants';

const WebEnvSchema = z.object({
  VITE_SUPABASE_URL: z.string().url('VITE_SUPABASE_URL must be a valid Supabase project URL'),
  VITE_SUPABASE_ANON_KEY: z.string().min(1, 'VITE_SUPABASE_ANON_KEY is required'),
  VITE_API_URL: z.string().url().default(DEFAULT_API_URL),
  VITE_APP_URL: z.string().url().optional(),
});

export type WebEnv = z.infer<typeof WebEnvSchema>;

let cachedWebEnv: WebEnv | null = null;

/**
 * Validates web environment variables strictly, failing loudly with field-level details.
 */
export function parseWebEnv(rawEnv: Record<string, unknown>): WebEnv {
  const rawApiUrl = typeof rawEnv.VITE_API_URL === 'string' ? rawEnv.VITE_API_URL.trim() : '';
  const normalizedApiUrl = rawApiUrl.replace(/\/+$/, '') || DEFAULT_API_URL;
  const rawAppUrl = typeof rawEnv.VITE_APP_URL === 'string' ? rawEnv.VITE_APP_URL.trim() : '';
  const normalizedAppUrl = rawAppUrl.replace(/\/+$/, '') || undefined;

  const parsed = WebEnvSchema.safeParse({
    VITE_SUPABASE_URL: rawEnv.VITE_SUPABASE_URL,
    VITE_SUPABASE_ANON_KEY: rawEnv.VITE_SUPABASE_ANON_KEY,
    VITE_API_URL: normalizedApiUrl,
    VITE_APP_URL: normalizedAppUrl,
  });

  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid web environment configuration: ${details}`);
  }

  return parsed.data;
}

export function getWebEnv(): WebEnv {
  if (cachedWebEnv) {
    return cachedWebEnv;
  }

  cachedWebEnv = parseWebEnv(import.meta.env as Record<string, unknown>);
  return cachedWebEnv;
}

/**
 * Builds an absolute redirect URL for Supabase auth emails (signup confirmation / password reset).
 * Prefers configured VITE_APP_URL so emails never fall back to localhost in deployed builds.
 */
export function getAuthRedirectUrl(routePath: string): string {
  const normalizedPath = routePath.startsWith('/') ? routePath : `/${routePath}`;
  try {
    const appUrl = getWebEnv().VITE_APP_URL;
    if (appUrl) {
      return `${appUrl}${normalizedPath}`;
    }
  } catch {
    // Fall back to browser origin in test/unconfigured runtimes.
  }
  const origin = typeof window !== 'undefined' ? window.location.origin.replace(/\/+$/, '') : '';
  return `${origin}${normalizedPath}`;
}

export function hasConfiguredSupabaseEnv(): boolean {
  try {
    getWebEnv();
    return true;
  } catch {
    return false;
  }
}
