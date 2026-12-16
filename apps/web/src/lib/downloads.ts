import { fetchWithAuthRetry } from './api';

/**
 * Downloads an authenticated file stream from the Express API via fetch + Blob.
 */
export async function downloadApiFile(path: string, fallbackFilename: string): Promise<void> {
  const response = await fetchWithAuthRetry(path);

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
