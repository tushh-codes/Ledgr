import { describe, expect, it } from 'vitest';
import { parseWebEnv } from './env';

describe('parseWebEnv', () => {
  it('accepts valid supabase env values and applies default API URL', () => {
    const parsed = parseWebEnv({
      VITE_SUPABASE_URL: 'https://demo.supabase.co',
      VITE_SUPABASE_ANON_KEY: 'public-anon-key',
    });

    expect(parsed.VITE_SUPABASE_URL).toBe('https://demo.supabase.co');
    expect(parsed.VITE_API_URL).toBe('http://localhost:4000');
  });

  it('throws loudly when required Supabase variables are missing', () => {
    expect(() => parseWebEnv({})).toThrow('Invalid web environment configuration');
  });
});
