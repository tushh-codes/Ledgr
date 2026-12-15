import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { getEnv } from '../config/env.js';

/**
 * Creates a per-request Supabase client scoped to the caller's JWT so RLS applies.
 */
export function createUserClient(accessToken: string): SupabaseClient {
  const { SUPABASE_URL, SUPABASE_ANON_KEY } = getEnv();

  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
