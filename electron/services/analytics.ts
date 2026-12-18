import type { CliforgeDatabase } from '../db/database';
import type { SocialPublisherService } from './publishers';
import type { YtDlpService } from './ytdlp';
import { accountNeedsRepairOrHydration, normalizeSocialInput, type ConnectablePlatform } from './profileFetcher';
import type { AnalyticsOverview, SocialAccount, SocialPlatform } from '../../src/types/cliforge';

export class AnalyticsMonitorService {
  constructor(
    private db: CliforgeDatabase,
    private publishers: SocialPublisherService,
    private ytdlp?: YtDlpService,
  ) {}

  async syncAllAccounts(): Promise<{ synced: number; errors: string[] }> {
    const accounts = this.db.listAccounts();
    let synced = 0;
    const errors: string[] = [];

    for (const acc of accounts) {
      try {
        await this.syncAccount(acc);
        synced++;
      } catch (err: any) {
        errors.push(`${acc.handle} (${acc.platform}): ${err.message}`);
      }
    }

    return { synced, errors };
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
        // Fallback: at least strip mangled URL/query strings from handle & displayName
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
    const now = new Date().toISOString();

    // Public Channel or Studio Session account — fetch real channel name, PFP, handle, subs, and video views (zero API keys!)
    if (account.connectionType === 'public_channel' || account.connectionType === 'studio_session') {
      const rawTarget = String(account.metadata?.channelUrl || account.handle || '').trim();
      if (this.ytdlp && rawTarget && (account.platform === 'youtube' || account.platform === 'tiktok' || account.platform === 'x')) {
        try {
          const stats = await this.ytdlp.fetchPublicChannelStats(account.platform as ConnectablePlatform, rawTarget);
          const likesSum = stats.recentVideos.reduce((s, v) => s + v.likes, 0);
          const followers = stats.verified ? stats.followers : (stats.followers || account.followers);
          const totalViews = stats.verified ? stats.totalViews : Math.max(stats.totalViews, account.totalViews);
          const totalLikes = likesSum || account.totalLikes;
          const eng = totalViews > 0 ? Number(((totalLikes / totalViews) * 100).toFixed(2)) : 0;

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
              videoCount: stats.videoCount,
              profileVerified: stats.verified,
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

          for (const v of stats.recentVideos) {
            this.db.upsertPostPerformance({
              scheduledPostId: null,
              accountId: account.id,
              platform: account.platform,
              externalPostId: v.id,
              title: v.title,
              thumbnailUrl: v.thumbnailUrl,
              postUrl: v.postUrl,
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
          return updated ?? account;
        } catch {
          // Keep existing snapshot silently if channel is private or temporarily unavailable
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
      return account;
    }

    // Postiz Bridge accounts: fetch what's available or keep tracked metrics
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
      return account;
    }

    // Direct Native API Analytics Fetchers
    const token = await this.publishers.getValidAccessToken(account.id);

    if (account.platform === 'youtube') {
      const chanRes = await fetch(
        'https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics,contentDetails&mine=true',
        { headers: { Authorization: `Bearer ${token}` } },
      );
      const chanJson: any = await chanRes.json();
      const ch = chanJson?.items?.[0];
      if (!ch) throw new Error('Unable to fetch YouTube channel statistics');

      const followers = Number(ch.statistics?.subscriberCount ?? 0);
      const channelViews = Number(ch.statistics?.viewCount ?? 0);
      let recentLikes = 0;
      let recentComments = 0;
      let recentViews = 0;
      let fetchedCount = 0;

      // Fetch latest 30 uploaded videos/Shorts stats + real thumbnails via uploads playlist
      const uploadsPlaylistId = ch.contentDetails?.relatedPlaylists?.uploads;
      if (uploadsPlaylistId) {
        const plRes = await fetch(
          `https://www.googleapis.com/youtube/v3/playlistItems?part=contentDetails&maxResults=30&playlistId=${encodeURIComponent(uploadsPlaylistId)}`,
          { headers: { Authorization: `Bearer ${token}` } },
        );
        const plJson: any = await plRes.json();
        const videoIds = (plJson?.items ?? [])
          .map((it: any) => it.contentDetails?.videoId)
          .filter(Boolean);

        if (videoIds.length > 0) {
          const vidRes = await fetch(
            `https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics&id=${videoIds.join(',')}`,
            { headers: { Authorization: `Bearer ${token}` } },
          );
          const vidJson: any = await vidRes.json();
          for (const v of vidJson?.items ?? []) {
            fetchedCount++;
            const vViews = Number(v.statistics?.viewCount ?? 0);
            const vLikes = Number(v.statistics?.likeCount ?? 0);
            const vComments = Number(v.statistics?.commentCount ?? 0);
            const vThumb =
              v.snippet?.thumbnails?.medium?.url ||
              v.snippet?.thumbnails?.high?.url ||
              v.snippet?.thumbnails?.default?.url ||
              `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`;
            recentViews += vViews;
            recentLikes += vLikes;
            recentComments += vComments;

            this.db.upsertPostPerformance({
              scheduledPostId: null,
              accountId: account.id,
              platform: 'youtube',
              externalPostId: v.id,
              title: v.snippet?.title || 'YouTube Short',
              thumbnailUrl: vThumb,
              postUrl: `https://www.youtube.com/watch?v=${v.id}`,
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

      const totalViews = Math.max(channelViews, recentViews);
      const videoCount = Math.max(Number(ch.statistics?.videoCount ?? 0), fetchedCount);
      const customHandle = ch.snippet?.customUrl
        ? (String(ch.snippet.customUrl).startsWith('@') ? String(ch.snippet.customUrl) : `@${ch.snippet.customUrl}`)
        : account.handle;
      const engRate = recentViews > 0 ? Number((((recentLikes + recentComments) / recentViews) * 100).toFixed(2)) : 0;
      const updated = this.db.updateAccountProfile(account.id, {
        displayName: ch.snippet?.title || account.displayName,
        handle: customHandle,
        avatarUrl: ch.snippet?.thumbnails?.medium?.url || ch.snippet?.thumbnails?.high?.url || ch.snippet?.thumbnails?.default?.url || account.avatarUrl,
        followers,
        totalViews,
        totalLikes: recentLikes,
        engagementRate: engRate,
        status: 'connected',
        metadata: {
          channelId: ch.id,
          channelUrl: customHandle.startsWith('@') ? `https://www.youtube.com/${customHandle}` : `https://www.youtube.com/channel/${ch.id}`,
          videoCount,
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
        impressions: Math.round(totalViews * 1.3),
        engagementRate: engRate,
      });
      return updated ?? account;
    }

    if (account.platform === 'tiktok') {
      const userRes = await fetch(
        'https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name,username,follower_count,likes_count,video_count',
        { headers: { Authorization: `Bearer ${token}` } },
      );
      const userJson: any = await userRes.json();
      const user = userJson?.data?.user;
      if (!user) throw new Error('Unable to fetch TikTok profile metrics');

      let videoViews = 0;
      let videoLikes = 0;
      let videoComments = 0;
      let videoShares = 0;

      const listRes = await fetch(
        'https://open.tiktokapis.com/v2/video/list/?fields=id,title,create_time,cover_image_url,share_url,view_count,like_count,comment_count,share_count',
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
        const listJson: any = await listRes.json();
        for (const v of listJson?.data?.videos ?? []) {
          const views = Number(v.view_count ?? 0);
          const likes = Number(v.like_count ?? 0);
          const comments = Number(v.comment_count ?? 0);
          const shares = Number(v.share_count ?? 0);
          videoViews += views;
          videoLikes += likes;
          videoComments += comments;
          videoShares += shares;

          this.db.upsertPostPerformance({
            scheduledPostId: null,
            accountId: account.id,
            platform: 'tiktok',
            externalPostId: String(v.id),
            title: v.title || 'TikTok Clip',
            thumbnailUrl: v.cover_image_url || '',
            postUrl: v.share_url || '',
            publishedAt: v.create_time ? new Date(Number(v.create_time) * 1000).toISOString() : now,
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

      const followers = Number(user.follower_count ?? 0);
      const totalLikes = Math.max(Number(user.likes_count ?? 0), videoLikes);
      const engRate =
        videoViews > 0 ? Number((((videoLikes + videoComments + videoShares) / videoViews) * 100).toFixed(2)) : 0;

      const updated = this.db.updateAccountProfile(account.id, {
        displayName: user.display_name || account.displayName,
        handle: user.username ? `@${user.username}` : account.handle,
        followers,
        totalViews: videoViews,
        totalLikes,
        engagementRate: engRate,
        status: 'connected',
        metadata: { profileVerified: true },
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
      return updated ?? account;
    }

    if (account.platform === 'x') {
      const meRes = await fetch('https://api.x.com/2/users/me?user.fields=public_metrics', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const meJson: any = await meRes.json();
      const user = meJson?.data;
      if (!user) throw new Error('Unable to fetch X user metrics');

      const followers = Number(user.public_metrics?.followers_count ?? 0);
      let impressions = 0;
      let likes = 0;
      let replies = 0;
      let reposts = 0;

      const tweetsRes = await fetch(
        `https://api.x.com/2/users/${user.id}/tweets?max_results=20&tweet.fields=public_metrics,created_at`,
        { headers: { Authorization: `Bearer ${token}` } },
      );
      if (tweetsRes.ok) {
        const tweetsJson: any = await tweetsRes.json();
        for (const t of tweetsJson?.data ?? []) {
          const pm = t.public_metrics ?? {};
          const imp = Number(pm.impression_count ?? 0);
          const lk = Number(pm.like_count ?? 0);
          const rep = Number(pm.reply_count ?? 0);
          const rt = Number(pm.retweet_count ?? 0) + Number(pm.quote_count ?? 0);
          impressions += imp;
          likes += lk;
          replies += rep;
          reposts += rt;

          this.db.upsertPostPerformance({
            scheduledPostId: null,
            accountId: account.id,
            platform: 'x',
            externalPostId: String(t.id),
            title: String(t.text || 'X Video Post').slice(0, 80),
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
      return updated ?? account;
    }

    return account;
  }

  getOverview(accountId?: string, days = 14): AnalyticsOverview {
    const accounts = this.db.listAccounts().filter((a) => !accountId || a.id === accountId);
    const snapshots = this.db.listSnapshots(accountId, days);
    const posts = this.db.listPostPerformance(accountId);

    const totalViews = accounts.reduce((s, a) => s + a.totalViews, 0);
    const totalFollowers = accounts.reduce((s, a) => s + a.followers, 0);
    const totalLikes = accounts.reduce((s, a) => s + a.totalLikes, 0);
    const totalComments = posts.reduce((s, p) => s + p.comments, 0);
    const totalShares = posts.reduce((s, p) => s + p.shares, 0);
    const avgEngagementRate =
      accounts.length > 0
        ? Number((accounts.reduce((s, a) => s + a.engagementRate, 0) / accounts.length).toFixed(2))
        : 0;

    // Platform rollup
    const platforms: SocialPlatform[] = ['youtube', 'tiktok', 'x'];
    const byPlatform = platforms.map((platform) => {
      const list = accounts.filter((a) => a.platform === platform);
      return {
        platform,
        accounts: list.length,
        followers: list.reduce((s, a) => s + a.followers, 0),
        views: list.reduce((s, a) => s + a.totalViews, 0),
        likes: list.reduce((s, a) => s + a.totalLikes, 0),
        engagementRate:
          list.length > 0
            ? Number((list.reduce((s, a) => s + a.engagementRate, 0) / list.length).toFixed(2))
            : 0,
      };
    });

    // Time series grouped by day (YYYY-MM-DD)
    const dayMap = new Map<
      string,
      { date: string; youtube: number; tiktok: number; x: number; followersByAcc: Map<string, number> }
    >();

    for (const snap of snapshots) {
      const dayKey = snap.recordedAt.slice(0, 10);
      if (!dayMap.has(dayKey)) {
        dayMap.set(dayKey, { date: dayKey, youtube: 0, tiktok: 0, x: 0, followersByAcc: new Map() });
      }
      const bucket = dayMap.get(dayKey)!;
      if (snap.platform === 'youtube') bucket.youtube = Math.max(bucket.youtube, snap.views);
      if (snap.platform === 'tiktok') bucket.tiktok = Math.max(bucket.tiktok, snap.views);
      if (snap.platform === 'x') bucket.x = Math.max(bucket.x, snap.views);
      bucket.followersByAcc.set(snap.accountId, snap.followers);
    }

    const sortedDays = Array.from(dayMap.values()).sort((a, b) => a.date.localeCompare(b.date));
    const timeSeries = sortedDays.map((d) => {
      let fol = 0;
      d.followersByAcc.forEach((v) => {
        fol += v;
      });
      return {
        date: d.date.slice(5), // MM-DD
        youtube: d.youtube,
        tiktok: d.tiktok,
        x: d.x,
        totalViews: d.youtube + d.tiktok + d.x,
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

    // Best posting hours rollup
    const hourBuckets = new Map<number, { sumViews: number; count: number }>();
    for (const p of posts) {
      const dt = new Date(p.publishedAt);
      const hr = Number.isFinite(dt.getHours()) ? dt.getHours() : 14;
      const cur = hourBuckets.get(hr) ?? { sumViews: 0, count: 0 };
      cur.sumViews += p.views;
      cur.count += 1;
      hourBuckets.set(hr, cur);
    }
    const hourlyPerformance = [9, 12, 14, 17, 19, 21].map((h) => {
      const b = hourBuckets.get(h);
      const label = h === 12 ? '12 PM' : h > 12 ? `${h - 12} PM` : `${h} AM`;
      return {
        hour: label,
        avgViews: b ? Math.round(b.sumViews / b.count) : 0,
        posts: b ? b.count : 0,
      };
    });

    return {
      totalViews,
      totalFollowers,
      totalLikes,
      totalComments,
      totalShares,
      avgEngagementRate,
      viewsDeltaPct,
      followersDeltaPct,
      byPlatform,
      timeSeries,
      topPosts: posts.slice(0, 12),
      hourlyPerformance,
    };
  }
}
