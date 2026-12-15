import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { getWebEnv } from './env';

let supabaseClient: SupabaseClient | null = null;

/**
 * Returns the singleton browser Supabase client using validated env variables.
 * Fails loudly if VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY are missing.
 */
export function getSupabaseClient(): SupabaseClient {
  if (supabaseClient) {
    return supabaseClient;
  }

  const { VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY } = getWebEnv();
  supabaseClient = createClient(VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });

  return supabaseClient;
}
