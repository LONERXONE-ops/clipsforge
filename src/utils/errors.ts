export interface StructuredErrorInfo {
  title: string;
  summary: string;
  fixHint: string;
  rawDetail: string;
}

/**
 * Strips raw Electron IPC error wrapper strings (e.g., "Error invoking remote method 'x': Error: ...")
 * and translates common technical errors into clear, actionable guidance for users.
 */
export function parseStructuredError(
  err: unknown,
  fallback = 'Something went wrong. Please try again.',
): StructuredErrorInfo {
  const raw =
    typeof err === 'string'
      ? err
      : err && typeof err === 'object' && 'message' in err
        ? String((err as { message: unknown }).message)
        : '';

  const cleaned = raw
    .replace(/^Error invoking remote method '[^']+':\s*/i, '')
    .replace(/^Error:\s*/i, '')
    .replace(/^Ingest (?:error|failed):\s*/i, '')
    .trim();

  if (!cleaned) {
    return {
      title: 'Unexpected error',
      summary: fallback,
      fixHint: 'Try the action again or check Engine Activity in Overview.',
      rawDetail: raw,
    };
  }

  const lower = cleaned.toLowerCase();

  // 1. YouTube HTTP 429 Too Many Requests (especially subtitle downloads)
  if (lower.includes('http error 429') || lower.includes('too many requests')) {
    const isSub = lower.includes('subtitle');
    return {
      title: isSub
        ? 'YouTube rate-limited subtitle download (HTTP 429)'
        : 'YouTube temporarily rate-limited this request (HTTP 429)',
      summary: isSub
        ? 'YouTube blocked rapid auto-caption requests for this video.'
        : 'YouTube temporarily slowed down requests from your network.',
      fixHint: isSub
        ? 'Click Retry — Cliforge now downloads the video cleanly first and skips blocked caption tracks automatically.'
        : 'Wait 30–60 seconds and click Retry, or import a local MP4 file.',
      rawDetail: cleaned,
    };
  }

  // 2. yt-dlp Missing JS Runtime (EJS / Deno / Node) — NEVER match "--js-runtimes" in a failed CLI command string!
  if (
    lower.includes('no supported javascript runtime') ||
    lower.includes('javascript runtime could not be found') ||
    lower.includes('wiki/ejs')
  ) {
    return {
      title: 'JavaScript runtime needed for YouTube extraction',
      summary: 'Modern yt-dlp requires a JavaScript runtime (Node.js or Deno) to unlock all YouTube video formats.',
      fixHint: 'Go to Settings → System & Binaries to verify Node.js or click "Install Deno", then click Retry.',
      rawDetail: cleaned,
    };
  }

  // 3. YouTube Bot Check / Age Restriction
  if (
    lower.includes('confirm you') ||
    lower.includes('not a bot') ||
    lower.includes('confirm your age') ||
    lower.includes('sign in to confirm')
  ) {
    return {
      title: 'YouTube requested sign-in verification',
      summary: 'YouTube temporarily flagged anonymous downloads from this network or marked this video as age-restricted.',
      fixHint: 'Wait 1–2 minutes and click Retry, try another public video, or import a local MP4 file directly.',
      rawDetail: cleaned,
    };
  }

  // 4. Request / Process Timeout
  if (lower.includes('timed out') || lower.includes('timeout') || lower.includes('etimedout')) {
    return {
      title: 'Video download request timed out',
      summary: 'The remote server did not respond in time while fetching this video.',
      fixHint: 'Check your internet connection or VPN, then click Retry Download.',
      rawDetail: cleaned,
    };
  }

  // 5. Private / Unavailable / Members-Only Video
  if (
    lower.includes('video unavailable') ||
    lower.includes('private video') ||
    lower.includes('members-only') ||
    lower.includes('this video has been removed')
  ) {
    return {
      title: 'Video is private or unavailable',
      summary: 'This link cannot be accessed because the video is private, members-only, region-locked, or removed.',
      fixHint: 'Verify the URL opens publicly in your browser and paste the direct watch link.',
      rawDetail: cleaned,
    };
  }

  // 6. Invalid / Unsupported URL
  if (lower.includes('is not a valid url') || lower.includes('unsupported url')) {
    return {
      title: 'Video link not recognized',
      summary: 'The link you pasted does not point to a supported public YouTube or Twitch video.',
      fixHint: 'Copy the full video URL (for example: https://www.youtube.com/watch?v=...) and try again.',
      rawDetail: cleaned,
    };
  }

  // 7. yt-dlp Not Installed
  if ((lower.includes('enoent') && lower.includes('yt-dlp')) || lower.includes('yt-dlp not found')) {
    return {
      title: 'yt-dlp downloader not installed yet',
      summary: 'Cliforge uses yt-dlp to download source videos from YouTube and Twitch.',
      fixHint: 'Open Settings → System & Binaries and click "Install yt-dlp" or "Locate .exe".',
      rawDetail: cleaned,
    };
  }

  // 8. FFmpeg Render Error (skip raw command lines that merely pass --ffmpeg-location)
  if (lower.includes('ffmpeg') && !lower.includes('--ffmpeg-location')) {
    return {
      title: 'Video rendering failed in FFmpeg',
      summary: 'FFmpeg could not encode this clip with the current trim or layout settings.',
      fixHint: 'Confirm Start time is before End time in Clip Studio and try rendering again.',
      rawDetail: cleaned,
    };
  }

  // 9. OAuth Expired / Revoked Refresh Token (e.g. Google Cloud 7-day "Testing" mode expiry)
  if (
    lower.includes('token has been expired or revoked') ||
    lower.includes('invalid_grant') ||
    lower.includes('token refresh failed') ||
    lower.includes('session expired')
  ) {
    const isGoogle = lower.includes('youtube') || lower.includes('google');
    return {
      title: isGoogle ? 'YouTube sign-in expired (Google 7-day Testing limit)' : 'Account sign-in expired',
      summary: isGoogle
        ? 'Google automatically expires OAuth tokens every 7 days while your Google Cloud app is in "Testing" mode.'
        : 'Your saved OAuth access token was expired or revoked by the platform.',
      fixHint: isGoogle
        ? 'Click "Reconnect" on your YouTube card (no re-pasting keys). To stop 7-day expiries permanently, open Google Auth Platform → Audience and click "Publish app".'
        : 'Click "Reconnect" on your account card in Social Accounts to sign in again.',
      rawDetail: cleaned,
    };
  }

  // 10. OAuth Client ID Not Configured
  if (lower.includes('client id not configured') || lower.includes('client key not configured')) {
    return {
      title: 'OAuth API credentials not configured yet',
      summary: 'Direct OAuth auto-upload requires developer app keys from the platform portal.',
      fixHint: 'Use the "Instant (No Keys)" tab to connect immediately with your @handle or Built-In Studio Sign-In.',
      rawDetail: cleaned,
    };
  }

  // 10. Network / Offline / DNS Errors
  if (
    lower.includes('fetch failed') ||
    lower.includes('enotfound') ||
    lower.includes('econnreset') ||
    lower.includes('unable to download webpage') ||
    lower.includes('getaddrinfo')
  ) {
    return {
      title: 'Network connection unavailable',
      summary: 'Cliforge could not reach the remote server while completing this request.',
      fixHint: 'Check your internet connection or VPN, then click Retry.',
      rawDetail: cleaned,
    };
  }

  // 11. Raw execFile "Command failed: <path> ..." without stderr
  if (lower.startsWith('command failed:') && lower.includes('yt-dlp')) {
    return {
      title: 'yt-dlp could not complete the request',
      summary: 'The video downloader exited before finishing (typically a temporary timeout or YouTube connection drop).',
      fixHint: 'Click Retry Download, or inspect Show technical details below if the issue persists.',
      rawDetail: cleaned,
    };
  }

  // Fallback: extract concise headline from cleaned error
  const compact = cleaned.length > 160 ? `${cleaned.slice(0, 157)}...` : cleaned;
  return {
    title: 'Action could not complete',
    summary: compact,
    fixHint: 'Check your input or connection and try again.',
    rawDetail: cleaned,
  };
}

export function cleanErrorMessage(err: unknown, fallback = 'Something went wrong. Please try again.'): string {
  const parsed = parseStructuredError(err, fallback);
  if (parsed.title === 'Action could not complete') {
    return parsed.summary;
  }
  return `${parsed.title} — ${parsed.fixHint}`;
}
