import type { CliforgeDatabase } from '../db/database';
import type { SocialPublisherService } from './publishers';
import type { YtDlpService } from './ytdlp';
import { accountNeedsRepairOrHydration, normalizeSocialInput, type ConnectablePlatform } from './profileFetcher';
import type {
  AnalyticsOverview,
  PostPerformance,
  ScheduledPost,
  SocialAccount,
  SocialPlatform,
  SyncAllResult,
} from '../../src/types/cliforge';

function parseIsoDurationSec(iso: string | null | undefined): number {
  if (!iso) return 0;
  const match = String(iso).match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i);
  if (!match) return 0;
  const h = Number(match[1] ?? 0);
  const m = Number(match[2] ?? 0);
  const s = Number(match[3] ?? 0);
  return h * 3600 + m * 60 + s;
}

function calcMedian(nums: number[]): number {
  if (nums.length === 0) return 0;
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

function normalizeTitleForMatch(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .replace(/#[\w-]+/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function titlesMatchFactual(a: string, b: string): boolean {
  const na = normalizeTitleForMatch(a);
  const nb = normalizeTitleForMatch(b);
  if (!na || !nb || na.length < 6 || nb.length < 6) return false;
  return na === nb || na.startsWith(nb) || nb.startsWith(na);
}

function calcWeightedEngagement(accounts: SocialAccount[]): number {
  if (accounts.length === 0) return 0;
  const totalViews = accounts.reduce((s, a) => s + Math.max(0, a.totalViews), 0);
  if (totalViews > 0) {
    const weighted = accounts.reduce((s, a) => s + Math.max(0, a.totalViews) * a.engagementRate, 0) / totalViews;
    return Number(weighted.toFixed(2));
  }
  const active = accounts.filter((a) => a.engagementRate > 0);
  if (active.length === 0) return 0;
  return Number((active.reduce((s, a) => s + a.engagementRate, 0) / active.length).toFixed(2));
}

function mapPrivacyToLevel(
  privacy: 'public' | 'private' | 'unlisted' | 'unknown' | undefined,
  fallback: ScheduledPost['privacyLevel'],
): ScheduledPost['privacyLevel'] {
  if (privacy === 'public') return 'PUBLIC';
  if (privacy === 'unlisted') return 'UNLISTED';
  if (privacy === 'private') return 'PRIVATE';
  return fallback;
}

interface LivePlatformVideo {
  externalPostId: string;
  title: string;
  postUrl: string;
  thumbnailUrl: string;
  contentType: 'short' | 'video' | 'post';
  durationSec: number;
  privacyStatus: 'public' | 'private' | 'unlisted' | 'unknown';
  uploadStatus: string;
  rejectionReason?: string;
  publishedAt: string;
  views: number;
  likes: number;
  comments: number;
  shares: number;
}

export interface AccountSyncStats {
  account: SocialAccount;
  prunedStaleVideos: number;
  reconciledPosts: number;
  verifiedPosts: number;
}

export class AnalyticsMonitorService {
  constructor(
    private db: CliforgeDatabase,
    private publishers: SocialPublisherService,
    private ytdlp?: YtDlpService,
  ) {}

  async syncAllAccounts(): Promise<SyncAllResult> {
    const accounts = this.db.listAccounts();
    let synced = 0;
    let prunedStaleVideos = 0;
    let reconciledPosts = 0;
    let verifiedPosts = 0;
    const errors: string[] = [];

    for (const acc of accounts) {
      try {
        const res = await this.syncAccountDetailed(acc);
        synced++;
        prunedStaleVideos += res.prunedStaleVideos;
        reconciledPosts += res.reconciledPosts;
        verifiedPosts += res.verifiedPosts;
      } catch (err: any) {
        errors.push(`${acc.handle} (${acc.platform}): ${err.message}`);
      }
    }

    return { synced, errors, prunedStaleVideos, reconciledPosts, verifiedPosts };
  }

  async repairAndHydrateAccounts(): Promise<number> {
    let updated = this.db.deduplicateAccounts();
    const accounts = this.db.listAccounts();

    for (const acc of accounts) {
      const needsSync = accountNeedsRepairOrHydration(acc) || acc.connectionType === 'oauth_direct';
      if (!needsSync) continue;
      try {
        await this.syncAccount(acc);
        updated++;
      } catch {
        if (
          accountNeedsRepairOrHydration(acc) &&
          (acc.platform === 'youtube' || acc.platform === 'tiktok' || acc.platform === 'x')
        ) {
          const rawInput = String(acc.metadata?.channelUrl || acc.handle || '');
          const norm = normalizeSocialInput(acc.platform as ConnectablePlatform, rawInput);
          this.db.updateAccountProfile(acc.id, {
            displayName: norm.handle.replace(/^@/, ''),
            handle: norm.handle,
            metadata: { channelUrl: norm.channelUrl, channelId: norm.channelId },
          });
          updated++;
        }
      }
    }

    return updated;
  }

  async syncAccount(account: SocialAccount): Promise<SocialAccount> {
    const res = await this.syncAccountDetailed(account);
    return res.account;
  }

  /**
   * Reconciles Cliforge's local publishing history (scheduled_posts + clips) factually against
   * the live videos currently confirmed on the user's social account.
   * - Real verified uploads are marked verifiedOnPlatform=true with accurate live privacy status.
   * - Legacy phantom "published" records (no real external ID / studio_*) or deleted/rejected
   *   uploads not present on the live channel are downgraded to `not_found` (or `failed`), and
   *   their parent clip status is cleanly reverted out of `published`.
   */
  private reconcileAccountPosts(
    account: SocialAccount,
    liveVideos: Map<string, LivePlatformVideo>,
    opts: {
      authoritativeIdsChecked?: Set<string>;
      authoritativeFullRoster: boolean;
      now: string;
    },
  ): { reconciledPosts: number; verifiedPosts: number } {
    const accountPosts = this.db
      .listScheduledPosts()
      .filter(
        (p) =>
          p.accountId === account.id &&
          (p.status === 'published' ||
            p.status === 'draft_inbox' ||
            p.status === 'awaiting_upload' ||
            p.status === 'not_found'),
      );

    let reconciledPosts = 0;
    let verifiedPosts = 0;
    const liveList = Array.from(liveVideos.values());

    for (const post of accountPosts) {
      const extId = (post.externalPostId || '').trim();
      const isPlaceholderId = !extId || extId.startsWith('studio_') || extId.startsWith('demo_');

      // 1. Direct externalPostId lookup
      if (!isPlaceholderId) {
        const live = liveVideos.get(extId);
        if (live) {
          if (live.uploadStatus === 'rejected' || live.uploadStatus === 'failed') {
            this.db.updateScheduledPost(post.id, {
              status: 'failed',
              verifiedOnPlatform: false,
              verificationNote: live.rejectionReason
                ? `Rejected by ${account.platform.toUpperCase()}: ${live.rejectionReason}`
                : `Upload failed processing on ${account.platform.toUpperCase()}.`,
              errorMessage: live.rejectionReason || `Upload ${live.uploadStatus} on ${account.platform.toUpperCase()}.`,
              lastVerifiedAt: opts.now,
            });
            reconciledPosts++;
            continue;
          }

          const privacyNote =
            live.privacyStatus === 'private'
              ? 'Verified live on channel (Private — flip to Public in Studio)'
              : live.privacyStatus === 'unlisted'
                ? 'Verified live on channel (Unlisted)'
                : live.privacyStatus === 'public'
                  ? 'Verified live & public on channel'
                  : 'Verified live on channel';

          this.db.updateScheduledPost(post.id, {
            status: 'published',
            publishedAt: post.publishedAt || live.publishedAt || opts.now,
            externalPostId: live.externalPostId,
            externalPostUrl: live.postUrl || post.externalPostUrl,
            privacyLevel: mapPrivacyToLevel(live.privacyStatus, post.privacyLevel),
            verifiedOnPlatform: true,
            verificationNote: privacyNote,
            lastVerifiedAt: opts.now,
            errorMessage: null,
          });
          this.db.upsertPostPerformance({
            scheduledPostId: post.id,
            accountId: account.id,
            platform: account.platform,
            externalPostId: live.externalPostId,
            title: live.title,
            thumbnailUrl: live.thumbnailUrl,
            postUrl: live.postUrl,
            contentType: live.contentType,
            durationSec: live.durationSec,
            privacyStatus: live.privacyStatus,
            uploadStatus: live.uploadStatus,
            publishedAt: live.publishedAt,
            views: live.views,
            likes: live.likes,
            comments: live.comments,
            shares: live.shares,
            avgWatchSec: 0,
            engagementRate:
              live.views > 0
                ? Number((((live.likes + live.comments + live.shares) / live.views) * 100).toFixed(2))
                : 0,
            syncedAt: opts.now,
          });
          verifiedPosts++;
          continue;
        }

        // Not in live map — only downgrade when we checked authoritatively
        const wasExplicitlyChecked = Boolean(opts.authoritativeIdsChecked?.has(extId));
        if ((wasExplicitlyChecked || opts.authoritativeFullRoster) && post.status === 'published') {
          this.db.updateScheduledPost(post.id, {
            status: 'not_found',
            verifiedOnPlatform: false,
            verificationNote: `Not found on ${account.handle} — this upload never finished or was deleted on ${account.platform.toUpperCase()}.`,
            errorMessage: `Video ID ${extId} was not found on your live ${account.platform.toUpperCase()} account during sync.`,
            lastVerifiedAt: opts.now,
          });
          reconciledPosts++;
        }
        continue;
      }

      // 2. Legacy/Studio post without a real platform video ID: check title match against live channel
      const matched = liveList.find((v) => titlesMatchFactual(v.title, post.title));
      if (matched) {
        const privacyNote =
          matched.privacyStatus === 'private'
            ? 'Matched live on channel (Private — flip to Public in Studio)'
            : 'Matched & verified live on channel';
        this.db.updateScheduledPost(post.id, {
          status: 'published',
          publishedAt: post.publishedAt || matched.publishedAt || opts.now,
          externalPostId: matched.externalPostId,
          externalPostUrl: matched.postUrl || post.externalPostUrl,
          privacyLevel: mapPrivacyToLevel(matched.privacyStatus, post.privacyLevel),
          verifiedOnPlatform: true,
          verificationNote: privacyNote,
          lastVerifiedAt: opts.now,
          errorMessage: null,
        });
        verifiedPosts++;
      } else if (post.status === 'published' && opts.authoritativeFullRoster) {
        // Legacy phantom "published" record that never actually went up on the live channel
        this.db.updateScheduledPost(post.id, {
          status: 'not_found',
          verifiedOnPlatform: false,
          verificationNote: `Not found on ${account.handle} — earlier publish attempt did not go through on ${account.platform.toUpperCase()}.`,
          errorMessage: `No matching video found on your live account (${account.handle}). You can retry uploading or remove this stale history entry.`,
          lastVerifiedAt: opts.now,
        });
        reconciledPosts++;
      }
    }

    return { reconciledPosts, verifiedPosts };
  }

  async syncAccountDetailed(account: SocialAccount): Promise<AccountSyncStats> {
    const now = new Date().toISOString();

    // 1. Public Channel or Studio Session account (zero API keys)
    if (account.connectionType === 'public_channel' || account.connectionType === 'studio_session') {
      const rawTarget = String(account.metadata?.channelUrl || account.handle || '').trim();
      if (this.ytdlp && rawTarget && (account.platform === 'youtube' || account.platform === 'tiktok' || account.platform === 'x')) {
        try {
          const stats = await this.ytdlp.fetchPublicChannelStats(account.platform as ConnectablePlatform, rawTarget);
          const likesSum = stats.recentVideos.reduce((s, v) => s + v.likes, 0);
          const recentViewsSum = stats.recentVideos.reduce((s, v) => s + v.views, 0);
          const followers = stats.profileStatsVerified ? stats.followers : stats.followers > 0 ? stats.followers : account.followers;
          const totalViews = stats.profileStatsVerified
            ? Math.max(stats.totalViews, recentViewsSum)
            : stats.totalViews > 0
              ? stats.totalViews
              : account.totalViews;
          const totalLikes = likesSum;
          const engDenom = recentViewsSum > 0 ? recentViewsSum : totalViews;
          const eng = engDenom > 0 && totalLikes > 0 ? Number(((totalLikes / engDenom) * 100).toFixed(2)) : 0;

          const updated = this.db.updateAccountProfile(account.id, {
            displayName: stats.displayName || account.displayName,
            handle: stats.handle || account.handle,
            avatarUrl: stats.avatarUrl || account.avatarUrl,
            followers,
            totalViews,
            totalLikes,
            engagementRate: eng,
            status: 'connected',
            metadata: {
              channelUrl: stats.channelUrl,
              channelId: stats.channelId,
              videoCount: stats.profileStatsVerified ? stats.videoCount : Math.max(stats.videoCount, stats.recentVideos.length),
              profileVerified: stats.verified || Boolean(account.metadata?.profileVerified),
            },
          });

          this.db.insertSnapshot({
            accountId: account.id,
            platform: account.platform,
            recordedAt: now,
            followers,
            views: totalViews,
            likes: totalLikes,
            comments: 0,
            shares: 0,
            impressions: totalViews,
            engagementRate: eng,
          });

          const liveMap = new Map<string, LivePlatformVideo>();
          const liveIds = new Set<string>();
          for (const v of stats.recentVideos) {
            liveIds.add(v.id);
            liveMap.set(v.id, {
              externalPostId: v.id,
              title: v.title,
              postUrl: v.postUrl,
              thumbnailUrl: v.thumbnailUrl,
              contentType: v.contentType,
              durationSec: v.durationSec,
              privacyStatus: 'public',
              uploadStatus: 'processed',
              publishedAt: v.publishedAt,
              views: v.views,
              likes: v.likes,
              comments: 0,
              shares: 0,
            });
            this.db.upsertPostPerformance({
              scheduledPostId: null,
              accountId: account.id,
              platform: account.platform,
              externalPostId: v.id,
              title: v.title,
              thumbnailUrl: v.thumbnailUrl,
              postUrl: v.postUrl,
              contentType: v.contentType,
              durationSec: v.durationSec,
              privacyStatus: 'public',
              uploadStatus: 'processed',
              publishedAt: v.publishedAt,
              views: v.views,
              likes: v.likes,
              comments: 0,
              shares: 0,
              avgWatchSec: 0,
              engagementRate: v.views > 0 ? Number(((v.likes / v.views) * 100).toFixed(2)) : 0,
              syncedAt: now,
            });
          }

          // Prune stale videos only when we got a verified public scrape (even if videoCount === 0!)
          let prunedStaleVideos = 0;
          if (stats.verified && (liveIds.size > 0 || stats.videoCount === 0)) {
            prunedStaleVideos = this.db.pruneAccountPostPerformance(account.id, liveIds);
          }

          const { reconciledPosts, verifiedPosts } = this.reconcileAccountPosts(updated ?? account, liveMap, {
            authoritativeFullRoster: stats.verified && (liveIds.size > 0 || stats.videoCount === 0),
            now,
          });

          return { account: updated ?? account, prunedStaleVideos, reconciledPosts, verifiedPosts };
        } catch {
          // Keep existing snapshot cleanly if temporarily offline
        }
      }
      this.db.insertSnapshot({
        accountId: account.id,
        platform: account.platform,
        recordedAt: now,
        followers: account.followers,
        views: account.totalViews,
        likes: account.totalLikes,
        comments: 0,
        shares: 0,
        impressions: account.totalViews,
        engagementRate: account.engagementRate,
      });
      return { account, prunedStaleVideos: 0, reconciledPosts: 0, verifiedPosts: 0 };
    }

    // 2. Postiz Bridge accounts
    if (account.connectionType === 'postiz_bridge') {
      this.db.insertSnapshot({
        accountId: account.id,
        platform: account.platform,
        recordedAt: now,
        followers: account.followers,
        views: account.totalViews,
        likes: account.totalLikes,
        comments: 0,
        shares: 0,
        impressions: account.totalViews,
        engagementRate: account.engagementRate,
      });
      return { account, prunedStaleVideos: 0, reconciledPosts: 0, verifiedPosts: 0 };
    }

    // 3. Direct Native OAuth API Analytics + Factual History Verification
    const token = await this.publishers.getValidAccessToken(account.id);

    if (account.platform === 'youtube') {
      const chanRes = await fetch(
        'https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics,contentDetails&mine=true',
        { headers: { Authorization: `Bearer ${token}` } },
      );
      if (chanRes.status === 401) {
        this.db.updateAccountProfile(account.id, { status: 'expired' });
        throw new Error('YouTube session expired (401): Token has been expired or revoked.');
      }
      const chanJson: any = await chanRes.json();
      const ch = chanJson?.items?.[0];
      if (!ch) throw new Error('Unable to fetch YouTube channel statistics');

      const followers = Number(ch.statistics?.subscriberCount ?? 0);
      const channelViews = Number(ch.statistics?.viewCount ?? 0);
      const liveMap = new Map<string, LivePlatformVideo>();
      const liveIds = new Set<string>();
      const explicitlyCheckedIds = new Set<string>();

      // Collect video IDs from uploads playlist (up to 50) + every local scheduled_post externalPostId
      const orderedIds = new Set<string>();
      const uploadsPlaylistId = ch.contentDetails?.relatedPlaylists?.uploads;
      if (uploadsPlaylistId) {
        const plRes = await fetch(
          `https://www.googleapis.com/youtube/v3/playlistItems?part=contentDetails&maxResults=50&playlistId=${encodeURIComponent(uploadsPlaylistId)}`,
          { headers: { Authorization: `Bearer ${token}` } },
        );
        const plJson: any = await plRes.json();
        for (const it of plJson?.items ?? []) {
          const id = it?.contentDetails?.videoId;
          if (id) orderedIds.add(String(id));
        }
      }

      const trackedPosts = this.db.listScheduledPosts().filter((p) => p.accountId === account.id);
      for (const p of trackedPosts) {
        const ext = (p.externalPostId || '').trim();
        if (ext && !ext.startsWith('studio_') && !ext.startsWith('demo_')) {
          orderedIds.add(ext);
          explicitlyCheckedIds.add(ext);
        }
      }

      // Fetch full snippet, statistics, contentDetails, AND status in batches of 50
      const allIdList = Array.from(orderedIds);
      let recentLikes = 0;
      let recentComments = 0;
      let recentViews = 0;
      let privateCount = 0;

      for (let i = 0; i < allIdList.length; i += 50) {
        const batch = allIdList.slice(i, i + 50);
        const vidRes = await fetch(
          `https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics,contentDetails,status&id=${batch.join(',')}`,
          { headers: { Authorization: `Bearer ${token}` } },
        );
        const vidJson: any = await vidRes.json();
        for (const v of vidJson?.items ?? []) {
          // Verify video belongs to this channel when channelId is returned
          if (v.snippet?.channelId && ch.id && v.snippet.channelId !== ch.id) continue;

          const vidId = String(v.id);
          const vViews = Number(v.statistics?.viewCount ?? 0);
          const vLikes = Number(v.statistics?.likeCount ?? 0);
          const vComments = Number(v.statistics?.commentCount ?? 0);
          const durationSec = parseIsoDurationSec(v.contentDetails?.duration);
          const isShort =
            durationSec > 0
              ? durationSec <= 65
              : /#shorts\b/i.test(`${v.snippet?.title || ''} ${v.snippet?.description || ''}`);
          const rawPrivacy = String(v.status?.privacyStatus || '').toLowerCase();
          const privacyStatus: LivePlatformVideo['privacyStatus'] =
            rawPrivacy === 'public' || rawPrivacy === 'private' || rawPrivacy === 'unlisted'
              ? rawPrivacy
              : 'unknown';
          const uploadStatus = String(v.status?.uploadStatus || 'processed').toLowerCase();
          const rejectionReason = v.status?.rejectionReason || v.status?.failureReason || undefined;
          const vThumb =
            v.snippet?.thumbnails?.medium?.url ||
            v.snippet?.thumbnails?.high?.url ||
            v.snippet?.thumbnails?.default?.url ||
            `https://i.ytimg.com/vi/${vidId}/hqdefault.jpg`;
          const postUrl = isShort
            ? `https://www.youtube.com/shorts/${vidId}`
            : `https://www.youtube.com/watch?v=${vidId}`;

          if (privacyStatus === 'private') privateCount++;
          liveIds.add(vidId);
          liveMap.set(vidId, {
            externalPostId: vidId,
            title: v.snippet?.title || 'YouTube Short',
            postUrl,
            thumbnailUrl: vThumb,
            contentType: isShort ? 'short' : 'video',
            durationSec,
            privacyStatus,
            uploadStatus,
            rejectionReason,
            publishedAt: v.snippet?.publishedAt || now,
            views: vViews,
            likes: vLikes,
            comments: vComments,
            shares: 0,
          });

          if (uploadStatus !== 'rejected' && uploadStatus !== 'failed') {
            recentViews += vViews;
            recentLikes += vLikes;
            recentComments += vComments;

            this.db.upsertPostPerformance({
              scheduledPostId: null,
              accountId: account.id,
              platform: 'youtube',
              externalPostId: vidId,
              title: v.snippet?.title || 'YouTube Short',
              thumbnailUrl: vThumb,
              postUrl,
              contentType: isShort ? 'short' : 'video',
              durationSec,
              privacyStatus,
              uploadStatus,
              publishedAt: v.snippet?.publishedAt || now,
              views: vViews,
              likes: vLikes,
              comments: vComments,
              shares: 0,
              avgWatchSec: 0,
              engagementRate: vViews > 0 ? Number((((vLikes + vComments) / vViews) * 100).toFixed(2)) : 0,
              syncedAt: now,
            });
          }
        }
      }

      // Prune any videos that were deleted from YouTube so Analytics matches the real account 100%
      const prunedStaleVideos = this.db.pruneAccountPostPerformance(account.id, liveIds);

      const totalViews = Math.max(channelViews, recentViews);
      const videoCount = Math.max(Number(ch.statistics?.videoCount ?? 0), liveIds.size);
      const customHandle = ch.snippet?.customUrl
        ? String(ch.snippet.customUrl).startsWith('@')
          ? String(ch.snippet.customUrl)
          : `@${ch.snippet.customUrl}`
        : account.handle;
      const engRate = recentViews > 0 ? Number((((recentLikes + recentComments) / recentViews) * 100).toFixed(2)) : 0;

      const updated = this.db.updateAccountProfile(account.id, {
        displayName: ch.snippet?.title || account.displayName,
        handle: customHandle,
        avatarUrl:
          ch.snippet?.thumbnails?.medium?.url ||
          ch.snippet?.thumbnails?.high?.url ||
          ch.snippet?.thumbnails?.default?.url ||
          account.avatarUrl,
        followers,
        totalViews,
        totalLikes: recentLikes,
        engagementRate: engRate,
        status: 'connected',
        metadata: {
          channelId: ch.id,
          channelUrl: customHandle.startsWith('@')
            ? `https://www.youtube.com/${customHandle}`
            : `https://www.youtube.com/channel/${ch.id}`,
          videoCount,
          privateVideoCount: privateCount,
          profileVerified: true,
        },
      });

      this.db.insertSnapshot({
        accountId: account.id,
        platform: 'youtube',
        recordedAt: now,
        followers,
        views: totalViews,
        likes: recentLikes,
        comments: recentComments,
        shares: 0,
        impressions: totalViews,
        engagementRate: engRate,
      });

      const { reconciledPosts, verifiedPosts } = this.reconcileAccountPosts(updated ?? account, liveMap, {
        authoritativeIdsChecked: explicitlyCheckedIds,
        authoritativeFullRoster: true,
        now,
      });

      return { account: updated ?? account, prunedStaleVideos, reconciledPosts, verifiedPosts };
    }

    if (account.platform === 'tiktok') {
      const userRes = await fetch(
        'https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name,username,avatar_url,follower_count,likes_count,video_count',
        { headers: { Authorization: `Bearer ${token}` } },
      );
      if (userRes.status === 401) {
        this.db.updateAccountProfile(account.id, { status: 'expired' });
        throw new Error('TikTok session expired (401): Token has been expired or revoked.');
      }
      const userJson: any = await userRes.json();
      const user = userJson?.data?.user;
      if (!user) throw new Error('Unable to fetch TikTok profile metrics');

      let videoViews = 0;
      let videoLikes = 0;
      let videoComments = 0;
      let videoShares = 0;
      const liveMap = new Map<string, LivePlatformVideo>();
      const liveIds = new Set<string>();
      let listSucceeded = false;

      const listRes = await fetch(
        'https://open.tiktokapis.com/v2/video/list/?fields=id,title,duration,create_time,cover_image_url,share_url,view_count,like_count,comment_count,share_count',
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ max_count: 20 }),
        },
      );
      if (listRes.ok) {
        listSucceeded = true;
        const listJson: any = await listRes.json();
        for (const v of listJson?.data?.videos ?? []) {
          const vidId = String(v.id);
          const views = Number(v.view_count ?? 0);
          const likes = Number(v.like_count ?? 0);
          const comments = Number(v.comment_count ?? 0);
          const shares = Number(v.share_count ?? 0);
          const pubAt = v.create_time ? new Date(Number(v.create_time) * 1000).toISOString() : now;
          videoViews += views;
          videoLikes += likes;
          videoComments += comments;
          videoShares += shares;

          liveIds.add(vidId);
          liveMap.set(vidId, {
            externalPostId: vidId,
            title: v.title || 'TikTok Clip',
            postUrl: v.share_url || '',
            thumbnailUrl: v.cover_image_url || '',
            contentType: 'short',
            durationSec: Number(v.duration ?? 0),
            privacyStatus: 'public',
            uploadStatus: 'processed',
            publishedAt: pubAt,
            views,
            likes,
            comments,
            shares,
          });

          this.db.upsertPostPerformance({
            scheduledPostId: null,
            accountId: account.id,
            platform: 'tiktok',
            externalPostId: vidId,
            title: v.title || 'TikTok Clip',
            thumbnailUrl: v.cover_image_url || '',
            postUrl: v.share_url || '',
            contentType: 'short',
            durationSec: Number(v.duration ?? 0),
            privacyStatus: 'public',
            uploadStatus: 'processed',
            publishedAt: pubAt,
            views,
            likes,
            comments,
            shares,
            avgWatchSec: 0,
            engagementRate: views > 0 ? Number((((likes + comments + shares) / views) * 100).toFixed(2)) : 0,
            syncedAt: now,
          });
        }
      }

      const prunedStaleVideos = listSucceeded ? this.db.pruneAccountPostPerformance(account.id, liveIds) : 0;
      const followers = Number(user.follower_count ?? 0);
      const totalLikes = Math.max(Number(user.likes_count ?? 0), videoLikes);
      const engRate =
        videoViews > 0 ? Number((((videoLikes + videoComments + videoShares) / videoViews) * 100).toFixed(2)) : 0;

      const updated = this.db.updateAccountProfile(account.id, {
        displayName: user.display_name || account.displayName,
        handle: user.username ? `@${user.username}` : account.handle,
        avatarUrl: user.avatar_url || account.avatarUrl,
        followers,
        totalViews: videoViews,
        totalLikes,
        engagementRate: engRate,
        status: 'connected',
        metadata: {
          profileVerified: true,
          videoCount: Number(user.video_count ?? 0),
        },
      });
      this.db.insertSnapshot({
        accountId: account.id,
        platform: 'tiktok',
        recordedAt: now,
        followers,
        views: videoViews,
        likes: totalLikes,
        comments: videoComments,
        shares: videoShares,
        impressions: videoViews,
        engagementRate: engRate,
      });

      const { reconciledPosts, verifiedPosts } = this.reconcileAccountPosts(updated ?? account, liveMap, {
        authoritativeFullRoster: listSucceeded,
        now,
      });
      return { account: updated ?? account, prunedStaleVideos, reconciledPosts, verifiedPosts };
    }

    if (account.platform === 'x') {
      const meRes = await fetch('https://api.x.com/2/users/me?user.fields=public_metrics', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (meRes.status === 401) {
        this.db.updateAccountProfile(account.id, { status: 'expired' });
        throw new Error('X session expired (401): Token has been expired or revoked.');
      }
      const meJson: any = await meRes.json();
      const user = meJson?.data;
      if (!user) throw new Error('Unable to fetch X user metrics');

      const followers = Number(user.public_metrics?.followers_count ?? 0);
      let impressions = 0;
      let likes = 0;
      let replies = 0;
      let reposts = 0;
      const liveMap = new Map<string, LivePlatformVideo>();
      const liveIds = new Set<string>();
      let listSucceeded = false;

      const tweetsRes = await fetch(
        `https://api.x.com/2/users/${user.id}/tweets?max_results=20&tweet.fields=public_metrics,created_at`,
        { headers: { Authorization: `Bearer ${token}` } },
      );
      if (tweetsRes.ok) {
        listSucceeded = true;
        const tweetsJson: any = await tweetsRes.json();
        for (const t of tweetsJson?.data ?? []) {
          const tid = String(t.id);
          const pm = t.public_metrics ?? {};
          const imp = Number(pm.impression_count ?? 0);
          const lk = Number(pm.like_count ?? 0);
          const rep = Number(pm.reply_count ?? 0);
          const rt = Number(pm.retweet_count ?? 0) + Number(pm.quote_count ?? 0);
          impressions += imp;
          likes += lk;
          replies += rep;
          reposts += rt;

          liveIds.add(tid);
          liveMap.set(tid, {
            externalPostId: tid,
            title: String(t.text || 'X Video Post').slice(0, 80),
            postUrl: `https://x.com/i/status/${tid}`,
            thumbnailUrl: '',
            contentType: 'post',
            durationSec: 0,
            privacyStatus: 'public',
            uploadStatus: 'processed',
            publishedAt: t.created_at || now,
            views: imp,
            likes: lk,
            comments: rep,
            shares: rt,
          });

          this.db.upsertPostPerformance({
            scheduledPostId: null,
            accountId: account.id,
            platform: 'x',
            externalPostId: tid,
            title: String(t.text || 'X Video Post').slice(0, 80),
            postUrl: `https://x.com/i/status/${tid}`,
            contentType: 'post',
            durationSec: 0,
            privacyStatus: 'public',
            uploadStatus: 'processed',
            publishedAt: t.created_at || now,
            views: imp,
            likes: lk,
            comments: rep,
            shares: rt,
            avgWatchSec: 0,
            engagementRate: imp > 0 ? Number((((lk + rep + rt) / imp) * 100).toFixed(2)) : 0,
            syncedAt: now,
          });
        }
      }

      const prunedStaleVideos = listSucceeded ? this.db.pruneAccountPostPerformance(account.id, liveIds) : 0;
      const engRate = impressions > 0 ? Number((((likes + replies + reposts) / impressions) * 100).toFixed(2)) : 0;
      const updated = this.db.updateAccountProfile(account.id, {
        followers,
        totalViews: impressions,
        totalLikes: likes,
        engagementRate: engRate,
        status: 'connected',
        metadata: { profileVerified: true },
      });
      this.db.insertSnapshot({
        accountId: account.id,
        platform: 'x',
        recordedAt: now,
        followers,
        views: impressions,
        likes,
        comments: replies,
        shares: reposts,
        impressions,
        engagementRate: engRate,
      });

      const { reconciledPosts, verifiedPosts } = this.reconcileAccountPosts(updated ?? account, liveMap, {
        authoritativeFullRoster: listSucceeded,
        now,
      });
      return { account: updated ?? account, prunedStaleVideos, reconciledPosts, verifiedPosts };
    }

    return { account, prunedStaleVideos: 0, reconciledPosts: 0, verifiedPosts: 0 };
  }

  getOverview(accountId?: string, days = 14): AnalyticsOverview {
    const accounts = this.db.listAccounts().filter((a) => !accountId || a.id === accountId);
    const snapshots = this.db.listSnapshots(accountId, days);
    const posts = this.db.listPostPerformance(accountId);
    const schedPosts = this.db.listScheduledPosts().filter((p) => !accountId || p.accountId === accountId);

    const totalViews = accounts.reduce((s, a) => s + a.totalViews, 0);
    const totalFollowers = accounts.reduce((s, a) => s + a.followers, 0);
    const totalLikes = accounts.reduce((s, a) => s + a.totalLikes, 0);
    const totalComments = posts.reduce((s, p) => s + p.comments, 0);
    const totalShares = posts.reduce((s, p) => s + p.shares, 0);
    const avgEngagementRate = calcWeightedEngagement(accounts);

    const postViewsList = posts.map((p) => p.views);
    const avgViewsPerVideo =
      posts.length > 0 ? Math.round(postViewsList.reduce((s, v) => s + v, 0) / posts.length) : 0;
    const medianViewsPerVideo = calcMedian(postViewsList);

    const nowMs = Date.now();
    const uploadsLast7d = posts.filter((p) => nowMs - new Date(p.publishedAt).getTime() <= 7 * 86_400_000).length;
    const uploadsLast30d = posts.filter((p) => nowMs - new Date(p.publishedAt).getTime() <= 30 * 86_400_000).length;
    const privateVideosCount = posts.filter((p) => p.privacyStatus === 'private').length;
    const unverifiedPostsCount = schedPosts.filter((p) => p.status === 'not_found').length;
    const verifiedLivePostsCount = schedPosts.filter((p) => p.status === 'published' && p.verifiedOnPlatform).length;

    const avgViewsPerDay =
      posts.length > 0
        ? Math.round(
            posts.reduce((sum, p) => {
              const ageDays = Math.max(1, Math.round((nowMs - new Date(p.publishedAt).getTime()) / 86_400_000));
              return sum + p.views / ageDays;
            }, 0) / posts.length,
          )
        : 0;

    // Platform rollup (views-weighted engagement rate)
    const platforms: SocialPlatform[] = ['youtube', 'tiktok', 'x'];
    const byPlatform = platforms.map((platform) => {
      const list = accounts.filter((a) => a.platform === platform);
      return {
        platform,
        accounts: list.length,
        followers: list.reduce((s, a) => s + a.followers, 0),
        views: list.reduce((s, a) => s + a.totalViews, 0),
        likes: list.reduce((s, a) => s + a.totalLikes, 0),
        engagementRate: calcWeightedEngagement(list),
      };
    });

    // Time series grouped by day (YYYY-MM-DD)
    const dayMap = new Map<
      string,
      {
        date: string;
        viewsByAcc: Map<string, { platform: SocialPlatform; views: number }>;
        followersByAcc: Map<string, number>;
      }
    >();

    for (const snap of snapshots) {
      const dayKey = snap.recordedAt.slice(0, 10);
      if (!dayMap.has(dayKey)) {
        dayMap.set(dayKey, { date: dayKey, viewsByAcc: new Map(), followersByAcc: new Map() });
      }
      const bucket = dayMap.get(dayKey)!;
      bucket.viewsByAcc.set(snap.accountId, { platform: snap.platform, views: snap.views });
      bucket.followersByAcc.set(snap.accountId, snap.followers);
    }

    const sortedDays = Array.from(dayMap.values()).sort((a, b) => a.date.localeCompare(b.date));
    const timeSeries = sortedDays.map((d) => {
      let youtube = 0;
      let tiktok = 0;
      let x = 0;
      d.viewsByAcc.forEach(({ platform, views }) => {
        if (platform === 'youtube') youtube += views;
        else if (platform === 'tiktok') tiktok += views;
        else if (platform === 'x') x += views;
      });
      let fol = 0;
      d.followersByAcc.forEach((v) => {
        fol += v;
      });
      return {
        date: d.date.slice(5),
        youtube,
        tiktok,
        x,
        totalViews: youtube + tiktok + x,
        followers: fol,
      };
    });

    let viewsDeltaPct = 0;
    let followersDeltaPct = 0;
    if (timeSeries.length >= 2) {
      const first = timeSeries[0];
      const last = timeSeries[timeSeries.length - 1];
      if (first.totalViews > 0) {
        viewsDeltaPct = Number((((last.totalViews - first.totalViews) / first.totalViews) * 100).toFixed(1));
      }
      if (first.followers > 0) {
        followersDeltaPct = Number((((last.followers - first.followers) / first.followers) * 100).toFixed(1));
      }
    }

    const recentPostSeries = [...posts]
      .sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime())
      .slice(0, 12)
      .reverse()
      .map((p, idx) => {
        const cleanTitle = (p.title || `Upload #${idx + 1}`).trim();
        return {
          label: cleanTitle.length > 14 ? `${cleanTitle.slice(0, 13)}…` : cleanTitle,
          fullTitle: cleanTitle,
          views: p.views,
          likes: p.likes,
          platform: p.platform,
          publishedAt: p.publishedAt,
        };
      });

    const hasExactTimestamps = posts.some((p) => !/T12:00:00(?:\.000)?Z$/i.test(p.publishedAt));

    const dayLabels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const dowBuckets = new Map<number, { sumViews: number; count: number }>();
    for (const p of posts) {
      const dt = new Date(p.publishedAt);
      if (!Number.isFinite(dt.getTime())) continue;
      const idx = (dt.getDay() + 6) % 7;
      const cur = dowBuckets.get(idx) ?? { sumViews: 0, count: 0 };
      cur.sumViews += p.views;
      cur.count += 1;
      dowBuckets.set(idx, cur);
    }
    const dayOfWeekPerformance = dayLabels.map((day, idx) => {
      const b = dowBuckets.get(idx);
      return {
        day,
        avgViews: b ? Math.round(b.sumViews / b.count) : 0,
        posts: b ? b.count : 0,
      };
    });

    const blockDefs = [
      { block: '00–04', range: '12 AM – 4 AM', start: 0, end: 4 },
      { block: '04–08', range: '4 AM – 8 AM', start: 4, end: 8 },
      { block: '08–12', range: '8 AM – 12 PM', start: 8, end: 12 },
      { block: '12–16', range: '12 PM – 4 PM', start: 12, end: 16 },
      { block: '16–20', range: '4 PM – 8 PM', start: 16, end: 20 },
      { block: '20–24', range: '8 PM – 12 AM', start: 20, end: 24 },
    ];
    const blockBuckets = blockDefs.map(() => ({ sumViews: 0, count: 0 }));
    for (const p of posts) {
      const dt = new Date(p.publishedAt);
      if (!Number.isFinite(dt.getTime())) continue;
      const hr = dt.getHours();
      const bIdx = Math.min(5, Math.max(0, Math.floor(hr / 4)));
      blockBuckets[bIdx].sumViews += p.views;
      blockBuckets[bIdx].count += 1;
    }
    const timeBlockPerformance = blockDefs.map((def, i) => ({
      block: def.block,
      range: def.range,
      avgViews: blockBuckets[i].count > 0 ? Math.round(blockBuckets[i].sumViews / blockBuckets[i].count) : 0,
      posts: blockBuckets[i].count,
    }));

    const hourlyPerformance = timeBlockPerformance.map((tb) => ({
      hour: tb.block,
      avgViews: tb.avgViews,
      posts: tb.posts,
    }));

    const shortPosts = posts.filter((p) => p.contentType === 'short' || (p.durationSec && p.durationSec > 0 && p.durationSec <= 65));
    const longPosts = posts.filter((p) => !shortPosts.includes(p));
    const summarizeFormat = (list: PostPerformance[]) => {
      const views = list.reduce((s, p) => s + p.views, 0);
      const weightedEng =
        views > 0
          ? Number((list.reduce((s, p) => s + p.views * p.engagementRate, 0) / views).toFixed(2))
          : list.length > 0
            ? Number((list.reduce((s, p) => s + p.engagementRate, 0) / list.length).toFixed(2))
            : 0;
      return {
        count: list.length,
        views,
        avgViews: list.length > 0 ? Math.round(views / list.length) : 0,
        avgEngagement: weightedEng,
      };
    };

    const formatSplit = {
      shorts: summarizeFormat(shortPosts),
      videos: summarizeFormat(longPosts),
    };

    // Build factual creator insights computed strictly from live synced numbers
    const insights: AnalyticsOverview['insights'] = [];

    insights.push({
      id: 'cadence',
      label: 'Upload Velocity',
      value: `${uploadsLast7d} / 7D`,
      detail: `${uploadsLast30d} live uploads in 30D • ${avgViewsPerDay.toLocaleString()} avg views/day`,
      tone: uploadsLast7d >= 3 ? 'success' : uploadsLast7d > 0 ? 'royal' : 'neutral',
    });

    const topPost = posts[0];
    if (topPost && topPost.views > 0) {
      const mult = medianViewsPerVideo > 0 ? (topPost.views / medianViewsPerVideo).toFixed(1) : null;
      insights.push({
        id: 'outlier',
        label: 'Top Performing Upload',
        value: `${topPost.views.toLocaleString()} views`,
        detail: `${topPost.title.slice(0, 42)}${topPost.title.length > 42 ? '…' : ''}${mult && Number(mult) >= 1.5 ? ` (${mult}× median)` : ''}`,
        tone: 'royal',
      });
    } else {
      insights.push({
        id: 'outlier',
        label: 'Tracked Live Uploads',
        value: `${posts.length} videos`,
        detail: posts.length > 0 ? 'Synced live from connected channel(s)' : 'Sync an account with uploads to benchmark performance',
        tone: 'neutral',
      });
    }

    const bestDay = dayOfWeekPerformance.reduce((best, cur) => (cur.avgViews > best.avgViews ? cur : best), {
      day: '',
      avgViews: 0,
      posts: 0,
    });
    const bestBlock = timeBlockPerformance.reduce((best, cur) => (cur.avgViews > best.avgViews ? cur : best), {
      block: '',
      range: '',
      avgViews: 0,
      posts: 0,
    });

    if (privateVideosCount > 0) {
      insights.push({
        id: 'private_alert',
        label: 'Private Videos Detected',
        value: `${privateVideosCount} Private`,
        detail: 'Unverified YouTube API apps upload as Private — flip them Public in YouTube Studio to get views.',
        tone: 'warn',
      });
    } else if (bestDay.avgViews > 0) {
      insights.push({
        id: 'best_window',
        label: 'Best Posting Window',
        value: hasExactTimestamps && bestBlock.avgViews > 0 ? `${bestDay.day} • ${bestBlock.block}` : bestDay.day,
        detail: `${bestDay.avgViews.toLocaleString()} avg views across ${bestDay.posts} upload${bestDay.posts === 1 ? '' : 's'}`,
        tone: 'success',
      });
    } else {
      insights.push({
        id: 'best_window',
        label: 'Format Split',
        value: `${formatSplit.shorts.count} Shorts / ${formatSplit.videos.count} Long`,
        detail: 'Upload across multiple days to unlock peak window analytics',
        tone: 'neutral',
      });
    }

    if (unverifiedPostsCount > 0) {
      insights.push({
        id: 'reconciliation',
        label: 'History Mismatch Found',
        value: `${unverifiedPostsCount} Not on Channel`,
        detail: 'Older failed/unverified Cliforge records were flagged in Scheduler so your live stats stay accurate.',
        tone: 'warn',
      });
    } else {
      insights.push({
        id: 'reconciliation',
        label: 'Account Sync Integrity',
        value: verifiedLivePostsCount > 0 ? `${verifiedLivePostsCount} Verified` : '100% Live',
        detail: 'Analytics strictly tracks verified live uploads currently present on your connected channel(s).',
        tone: 'success',
      });
    }

    return {
      totalViews,
      totalFollowers,
      totalLikes,
      totalComments,
      totalShares,
      avgEngagementRate,
      viewsDeltaPct,
      followersDeltaPct,
      avgViewsPerVideo,
      medianViewsPerVideo,
      totalVideosTracked: posts.length,
      snapshotDaysCount: timeSeries.length,
      hasExactTimestamps,
      uploadsLast7d,
      uploadsLast30d,
      avgViewsPerDay,
      privateVideosCount,
      unverifiedPostsCount,
      verifiedLivePostsCount,
      insights,
      byPlatform,
      timeSeries,
      recentPostSeries,
      topPosts: posts,
      hourlyPerformance,
      dayOfWeekPerformance,
      timeBlockPerformance,
      formatSplit,
    };
  }
}
