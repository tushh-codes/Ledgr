import { describe, expect, it } from 'vitest';
import { parseWebEnv } from './env';

describe('parseWebEnv', () => {
  it('accepts valid supabase env values, trims trailing slash on API URL, and applies default API URL', () => {
    const parsed = parseWebEnv({
      VITE_SUPABASE_URL: 'https://demo.supabase.co',
      VITE_SUPABASE_ANON_KEY: 'public-anon-key',
    });

    expect(parsed.VITE_SUPABASE_URL).toBe('https://demo.supabase.co');
    expect(parsed.VITE_API_URL).toBe('http://localhost:4000');

    const prod = parseWebEnv({
      VITE_SUPABASE_URL: 'https://demo.supabase.co',
      VITE_SUPABASE_ANON_KEY: 'public-anon-key',
      VITE_API_URL: 'https://ledgr-api-z61h.onrender.com/',
      VITE_APP_URL: 'https://ledgr-web-us6l.onrender.com/',
    });
    expect(prod.VITE_API_URL).toBe('https://ledgr-api-z61h.onrender.com');
    expect(prod.VITE_APP_URL).toBe('https://ledgr-web-us6l.onrender.com');
  });

  it('throws loudly when required Supabase variables are missing', () => {
    expect(() => parseWebEnv({})).toThrow('Invalid web environment configuration');
  });
});
