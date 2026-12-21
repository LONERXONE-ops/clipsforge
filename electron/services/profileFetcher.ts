export type ConnectablePlatform = 'youtube' | 'tiktok' | 'x';

export interface NormalizedSocialTarget {
  platform: ConnectablePlatform;
  handle: string;
  channelUrl: string;
  channelId: string | null;
}

export interface ResolvedChannelProfile {
  platform: ConnectablePlatform;
  displayName: string;
  handle: string;
  avatarUrl: string;
  channelUrl: string;
  channelId: string | null;
  followers: number;
  totalViews: number;
  videoCount: number;
  verified: boolean;
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/\\u([0-9a-fA-F]{4})/g, (_m, hex: string) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/\\\//g, '/')
    .replace(/\\"/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .trim();
}

export function parseCompactCount(raw: string | null | undefined): number {
  if (!raw) return 0;
  const cleaned = raw.replace(/,/g, '').trim();
  const match = cleaned.match(/(\d+(?:\.\d+)?)\s*([KMB])?(?![a-zA-Z])/i);
  if (!match) return 0;
  const num = Number(match[1]);
  if (!Number.isFinite(num)) return 0;
  const suffix = (match[2] || '').toUpperCase();
  if (suffix === 'B') return Math.round(num * 1_000_000_000);
  if (suffix === 'M') return Math.round(num * 1_000_000);
  if (suffix === 'K') return Math.round(num * 1_000);
  return Math.round(num);
}

/**
 * Cleanly extracts a valid @handle, canonical channelUrl, and optional YouTube channel ID
 * from any user input — handles, bare usernames, full share URLs with `?si=...`,
 * YouTube Studio URLs, or previously mangled strings like `@https://youtube.com/@menzinc1?si=...`.
 */
export function normalizeSocialInput(platform: ConnectablePlatform, rawInput: string): NormalizedSocialTarget {
  let text = (rawInput || '').trim();

  // Fix previously mangled values like "@https://youtube.com/@menzinc1?si=..." or "@www.youtube.com/..."
  if (/^@(https?:\/\/|www\.|m\.|youtube\.com|youtu\.be|studio\.youtube\.com|tiktok\.com|x\.com|twitter\.com)/i.test(text)) {
    text = text.slice(1).trim();
  }

  // Strip surrounding angle brackets or quotes
  text = text.replace(/^["'<]+|["'>]+$/g, '').trim();

  // If it looks like a URL (with or without protocol)
  const looksLikeUrl =
    /^https?:\/\//i.test(text) ||
    /^(?:www\.|m\.|studio\.)?(?:youtube\.com|youtu\.be|tiktok\.com|x\.com|twitter\.com)\//i.test(text);

  if (looksLikeUrl) {
    const withProto = /^https?:\/\//i.test(text) ? text : `https://${text}`;
    try {
      const parsed = new URL(withProto);
      const segments = parsed.pathname.split('/').filter(Boolean);

      if (platform === 'youtube') {
        // /@handle or /@handle/shorts
        const handleSeg = segments.find((s) => s.startsWith('@'));
        if (handleSeg) {
          const cleanHandle = `@${handleSeg.slice(1).replace(/[^a-zA-Z0-9._-]/g, '')}`;
          return {
            platform,
            handle: cleanHandle,
            channelUrl: `https://www.youtube.com/${cleanHandle}`,
            channelId: null,
          };
        }
        // /channel/UC... (works for both youtube.com and studio.youtube.com!)
        const chanIdx = segments.findIndex((s) => s.toLowerCase() === 'channel');
        if (chanIdx >= 0 && segments[chanIdx + 1]) {
          const cid = segments[chanIdx + 1].replace(/[^a-zA-Z0-9_-]/g, '');
          return {
            platform,
            handle: `@${cid}`,
            channelUrl: `https://www.youtube.com/channel/${cid}`,
            channelId: cid,
          };
        }
        // /c/Name or /user/Name
        if ((segments[0] === 'c' || segments[0] === 'user') && segments[1]) {
          const cleanSeg = segments[1].replace(/[^a-zA-Z0-9._-]/g, '');
          return {
            platform,
            handle: `@${cleanSeg}`,
            channelUrl: `https://www.youtube.com/${segments[0]}/${cleanSeg}`,
            channelId: null,
          };
        }
        // Fallback single path segment e.g. youtube.com/MrBeast
        if (segments[0] && !['watch', 'shorts', 'feed', 'results', 'playlist'].includes(segments[0].toLowerCase())) {
          const cleanSeg = segments[0].replace(/^@/, '').replace(/[^a-zA-Z0-9._-]/g, '');
          return {
            platform,
            handle: `@${cleanSeg}`,
            channelUrl: `https://www.youtube.com/@${cleanSeg}`,
            channelId: null,
          };
        }
      }

      if (platform === 'tiktok') {
        const handleSeg = segments.find((s) => s.startsWith('@')) || segments[0];
        if (handleSeg) {
          const cleanUser = handleSeg.replace(/^@/, '').replace(/[^a-zA-Z0-9._-]/g, '');
          return {
            platform,
            handle: `@${cleanUser}`,
            channelUrl: `https://www.tiktok.com/@${cleanUser}`,
            channelId: null,
          };
        }
      }

      if (platform === 'x') {
        const first = segments[0];
        if (first && !['home', 'explore', 'compose', 'i', 'intent', 'search'].includes(first.toLowerCase())) {
          const cleanUser = first.replace(/^@/, '').replace(/[^a-zA-Z0-9_]/g, '');
          return {
            platform,
            handle: `@${cleanUser}`,
            channelUrl: `https://x.com/${cleanUser}`,
            channelId: null,
          };
        }
      }
    } catch {
      /* fall through to plain handle normalization */
    }
  }

  // Raw YouTube channel ID pasted directly (e.g., UCtnyagGGrE9N5EC3AX2e4zg)
  if (platform === 'youtube' && /^UC[a-zA-Z0-9_-]{20,}$/.test(text.replace(/^@/, ''))) {
    const cid = text.replace(/^@/, '');
    return {
      platform,
      handle: `@${cid}`,
      channelUrl: `https://www.youtube.com/channel/${cid}`,
      channelId: cid,
    };
  }

  // Plain handle or username (strip any leftover URL scheme/domain so invalid URLs never become "@https")
  const withoutScheme = text.replace(/^https?:\/\/[^/]*\/?/i, '');
  const stripped = withoutScheme
    .split(/[/?#\s]/)[0]
    .replace(/^@+/, '')
    .replace(/[^a-zA-Z0-9._-]/g, '');

  const safeName =
    stripped && !['http', 'https', 'www'].includes(stripped.toLowerCase()) ? stripped : `${platform}_account`;
  const handle = `@${safeName}`;
  const channelUrl =
    platform === 'youtube'
      ? `https://www.youtube.com/${handle}`
      : platform === 'tiktok'
        ? `https://www.tiktok.com/${handle}`
        : `https://x.com/${safeName}`;

  return {
    platform,
    handle,
    channelUrl,
    channelId: null,
  };
}

/**
 * Fetches real public profile details (Channel Name, Profile Picture URL, canonical @handle,
 * Subscribers, and Channel Total Views) without requiring any API keys.
 */
export async function fetchPublicChannelProfile(
  platform: ConnectablePlatform,
  handleOrUrl: string,
): Promise<ResolvedChannelProfile> {
  const normalized = normalizeSocialInput(platform, handleOrUrl);

  const fallback: ResolvedChannelProfile = {
    platform,
    displayName: normalized.handle.replace(/^@/, ''),
    handle: normalized.handle,
    avatarUrl: '',
    channelUrl: normalized.channelUrl,
    channelId: normalized.channelId,
    followers: 0,
    totalViews: 0,
    videoCount: 0,
    verified: false,
  };

  if (platform === 'youtube') {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12_000);
    try {
      const targetAboutUrl = `${normalized.channelUrl.replace(/\/$/, '')}/about`;
      const res = await fetch(targetAboutUrl, {
        signal: controller.signal,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          'Accept-Language': 'en-US,en;q=0.9',
          Cookie: 'CONSENT=YES+cb.20210328-17-p0.en+FX+667',
        },
      });

      if (!res.ok) return fallback;
      const html = await res.text();

      const rawTitle =
        html.match(/"channelMetadataRenderer":\{"title":"((?:[^"\\]|\\.)+)"/)?.[1] ||
        html.match(/<meta\s+property="og:title"\s+content="([^"]+)"/i)?.[1] ||
        '';
      const rawAvatar =
        html.match(/"channelMetadataRenderer":\{.*?"avatar":\{"thumbnails":\[\{"url":"([^"]+)"/)?.[1] ||
        html.match(/<meta\s+property="og:image"\s+content="([^"]+)"/i)?.[1] ||
        '';
      const vanity = html.match(/"vanityChannelUrl":"([^"]+)"/)?.[1] || '';
      const extId = html.match(/"externalId":"(UC[a-zA-Z0-9_-]+)"/)?.[1] || normalized.channelId;
      const subsRaw =
        html.match(/"subscriberCountText":"([^"]+)"/)?.[1] ||
        html.match(/"subscriberCountText":\{[^}]*"simpleText":"([^"]+)"/)?.[1] ||
        html.match(/"content":"([^"]*\bsubscribers?\b[^"]*)"/i)?.[1] ||
        '';
      const viewsRaw = html.match(/"viewCountText":"([^"]+)"/)?.[1] || '';
      const videosRaw = html.match(/"videoCountText":"([^"]+)"/)?.[1] || '';

      const displayName = decodeHtmlEntities(rawTitle) || fallback.displayName;
      const avatarUrl = decodeHtmlEntities(rawAvatar);

      let canonicalHandle = normalized.handle;
      const vanityHandle = vanity.match(/\/(@[a-zA-Z0-9._-]+)/)?.[1];
      if (vanityHandle) {
        canonicalHandle = vanityHandle;
      } else {
        const metaHandle = html.match(/"content":"(@[a-zA-Z0-9._-]+)"/)?.[1];
        if (metaHandle) canonicalHandle = metaHandle;
      }

      const canonicalUrl = vanityHandle
        ? `https://www.youtube.com/${vanityHandle}`
        : extId
          ? `https://www.youtube.com/channel/${extId}`
          : normalized.channelUrl;

      const isRealChannel = Boolean(
        extId ||
          (displayName && displayName.toLowerCase() !== 'youtube' && avatarUrl.includes('googleusercontent.com')),
      );

      return {
        platform: 'youtube',
        displayName,
        handle: canonicalHandle,
        avatarUrl,
        channelUrl: canonicalUrl,
        channelId: extId || null,
        followers: parseCompactCount(subsRaw),
        totalViews: parseCompactCount(viewsRaw),
        videoCount: parseCompactCount(videosRaw),
        verified: isRealChannel,
      };
    } catch {
      return fallback;
    } finally {
      clearTimeout(timer);
    }
  }

  if (platform === 'tiktok') {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);
    try {
      const res = await fetch(normalized.channelUrl, {
        signal: controller.signal,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          'Accept-Language': 'en-US,en;q=0.9',
        },
      });
      if (!res.ok) return fallback;
      const html = await res.text();

      const nickname = html.match(/"nickname":"((?:[^"\\]|\\.)+)"/)?.[1] || '';
      const uniqueId = html.match(/"uniqueId":"([^"]+)"/)?.[1] || '';
      const avatar =
        html.match(/"avatarMedium":"([^"]+)"/)?.[1] ||
        html.match(/"avatarLarger":"([^"]+)"/)?.[1] ||
        html.match(/<meta\s+property="og:image"\s+content="([^"]+)"/i)?.[1] ||
        '';
      const followerCount = Number(html.match(/"followerCount":(\d+)/)?.[1] ?? 0);

      const displayName = decodeHtmlEntities(nickname) || fallback.displayName;
      const handle = uniqueId ? `@${uniqueId}` : normalized.handle;

      return {
        platform: 'tiktok',
        displayName,
        handle,
        avatarUrl: decodeHtmlEntities(avatar),
        channelUrl: `https://www.tiktok.com/${handle}`,
        channelId: null,
        followers: Number.isFinite(followerCount) ? followerCount : 0,
        totalViews: 0,
        videoCount: 0,
        verified: Boolean(nickname || uniqueId),
      };
    } catch {
      return fallback;
    } finally {
      clearTimeout(timer);
    }
  }

  // X public pages require JS auth; clean handle & URL are returned reliably
  return fallback;
}

/**
 * Helper to check if an existing saved account has a mangled handle/name (e.g. pasted URL with `?si=`)
 * or is missing its real channel avatar/name.
 */
export function accountNeedsRepairOrHydration(acc: {
  platform: string;
  displayName: string;
  handle: string;
  avatarUrl: string;
  connectionType: string;
}): boolean {
  if (acc.platform !== 'youtube' && acc.platform !== 'tiktok' && acc.platform !== 'x') return false;
  const h = acc.handle || '';
  const d = acc.displayName || '';
  if (/https?:\/\/|youtube\.com|tiktok\.com|x\.com|\?si=/i.test(h)) return true;
  if (/https?:\/\/|youtube\.com|\?si=/i.test(d)) return true;
  if (acc.platform === 'youtube' && (!acc.avatarUrl || /^YouTube Studio \(/i.test(d))) return true;
  return false;
}
