/**
 * Strips raw Electron IPC error wrapper strings (e.g., "Error invoking remote method 'x': Error: ...")
 * so users always see clean, readable, actionable error messages.
 */
export function cleanErrorMessage(err: unknown, fallback = 'Something went wrong. Please try again.'): string {
  const raw =
    typeof err === 'string'
      ? err
      : err && typeof err === 'object' && 'message' in err
        ? String((err as { message: unknown }).message)
        : '';

  if (!raw.trim()) return fallback;

  let cleaned = raw
    .replace(/^Error invoking remote method '[^']+':\s*/i, '')
    .replace(/^Error:\s*/i, '')
    .trim();

  if (cleaned.toLowerCase().includes('fetch failed') || cleaned.toLowerCase().includes('enotfound')) {
    return 'Network connection unavailable. Check your internet connection and retry.';
  }
  if (cleaned.toLowerCase().includes('enoent') && cleaned.toLowerCase().includes('yt-dlp')) {
    return 'yt-dlp is not installed yet. Click "Install yt-dlp" in Command Center or Settings.';
  }
  return cleaned || fallback;
}
