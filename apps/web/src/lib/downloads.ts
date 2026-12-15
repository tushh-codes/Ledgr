import { getWebEnv } from './env';
import { getSupabaseClient } from './supabase';

/**
 * Downloads an authenticated file stream from the Express API via fetch + Blob.
 */
export async function downloadApiFile(path: string, fallbackFilename: string): Promise<void> {
  const { VITE_API_URL } = getWebEnv();
  const supabase = getSupabaseClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();

  const headers = new Headers();
  if (session?.access_token) {
    headers.set('Authorization', `Bearer ${session.access_token}`);
  }

  const response = await fetch(`${VITE_API_URL}${path}`, { headers });
  if (!response.ok) {
    throw new Error(`Export failed with HTTP ${response.status}`);
  }

  const disposition = response.headers.get('content-disposition') ?? '';
  const match = /filename="?([^";]+)"?/i.exec(disposition);
  const filename = match?.[1] ?? fallbackFilename;

  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(objectUrl);
}
