import type { Database } from '@ledgr/shared';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { getWebEnv } from './env';

let supabaseClient: SupabaseClient<Database> | null = null;

/**
 * Returns the singleton browser Supabase client using validated env variables.
 * Fails loudly if VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY are missing.
 */
export function getSupabaseClient(): SupabaseClient<Database> {
  if (supabaseClient) {
    return supabaseClient;
  }

  const { VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY } = getWebEnv();
  supabaseClient = createClient<Database>(VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });

  return supabaseClient;
}
