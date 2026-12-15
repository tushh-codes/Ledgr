import 'dotenv/config';
import { API_LIMITS, ENV_NAMES } from '@ledgr/shared';
import { z } from 'zod';
import { DEFAULT_CORS_ORIGINS } from './constants.js';

const EnvSchema = z.object({
  PORT: z.coerce
    .number()
    .int()
    .min(API_LIMITS.MIN_PORT)
    .max(API_LIMITS.MAX_PORT)
    .default(API_LIMITS.DEFAULT_PORT),
  NODE_ENV: z.enum(ENV_NAMES).default('development'),
  CORS_ORIGINS: z.string().default(DEFAULT_CORS_ORIGINS),
  SUPABASE_URL: z.string().url('SUPABASE_URL must be a valid URL'),
  SUPABASE_ANON_KEY: z.string().min(1, 'SUPABASE_ANON_KEY is required'),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1, 'SUPABASE_SERVICE_ROLE_KEY is required'),
});

export type Env = z.infer<typeof EnvSchema>;

let cachedEnv: Env | null = null;

/**
 * Validates and caches runtime environment variables, failing fast on invalid config.
 */
export function getEnv(): Env {
  if (cachedEnv) {
    return cachedEnv;
  }

  const parsed = EnvSchema.safeParse(process.env);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid API environment configuration: ${details}`);
  }

  cachedEnv = parsed.data;
  return cachedEnv;
}

export function resetEnvCacheForTesting(): void {
  cachedEnv = null;
}
