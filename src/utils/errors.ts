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

  // 2. yt-dlp Missing JS Runtime (EJS / Deno / Node)
  if (lower.includes('no supported javascript runtime') || lower.includes('--js-runtimes') || lower.includes('wiki/ejs')) {
    return {
      title: 'JavaScript runtime needed for YouTube extraction',
      summary: 'Modern yt-dlp requires a JavaScript runtime (Node.js or Deno) to unlock all YouTube video formats.',
      fixHint: 'Go to Settings → Media Binaries to verify Node.js or click "Install Deno", then click Retry.',
      rawDetail: cleaned,
    };
  }

  // 3. YouTube Bot Check / Age Restriction
  if (lower.includes('confirm you') || lower.includes('not a bot') || lower.includes('confirm your age')) {
    return {
      title: 'YouTube requested sign-in verification',
      summary: 'YouTube asked to verify this session or flagged this video as age-restricted.',
      fixHint: 'Try another public video, wait a few minutes before retrying, or import a downloaded MP4 directly.',
      rawDetail: cleaned,
    };
  }

  // 4. Private / Unavailable / Members-Only Video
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

  // 5. Invalid / Unsupported URL
  if (lower.includes('is not a valid url') || lower.includes('unsupported url')) {
    return {
      title: 'Video link not recognized',
      summary: 'The link you pasted does not point to a supported public YouTube or Twitch video.',
      fixHint: 'Copy the full video URL (for example: https://www.youtube.com/watch?v=...) and try again.',
      rawDetail: cleaned,
    };
  }

  // 6. yt-dlp Not Installed
  if ((lower.includes('enoent') && lower.includes('yt-dlp')) || lower.includes('yt-dlp not found')) {
    return {
      title: 'yt-dlp downloader not installed yet',
      summary: 'Cliforge uses yt-dlp to download source videos from YouTube and Twitch.',
      fixHint: 'Click "Install yt-dlp" in Overview or Settings → Media Binaries.',
      rawDetail: cleaned,
    };
  }

  // 7. FFmpeg Render Error
  if (lower.includes('ffmpeg')) {
    return {
      title: 'Video rendering failed in FFmpeg',
      summary: 'FFmpeg could not encode this clip with the current trim or layout settings.',
      fixHint: 'Confirm Start time is before End time in Clip Studio and try rendering again.',
      rawDetail: cleaned,
    };
  }

  // 8. OAuth Client ID Not Configured
  if (lower.includes('client id not configured') || lower.includes('client key not configured')) {
    return {
      title: 'OAuth API credentials not configured yet',
      summary: 'Direct OAuth auto-upload requires developer app keys from the platform portal.',
      fixHint: 'Use the "Instant (No Keys)" tab to connect immediately with your @handle or Built-In Studio Sign-In.',
      rawDetail: cleaned,
    };
  }

  // 9. Network / Offline / DNS Errors
  if (
    lower.includes('fetch failed') ||
    lower.includes('enotfound') ||
    lower.includes('econnreset') ||
    lower.includes('etimedout') ||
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
