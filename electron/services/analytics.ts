import type { CliforgeDatabase } from '../db/database';
import type { SocialPublisherService } from './publishers';
import type { YtDlpService } from './ytdlp';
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

  async syncAccount(account: SocialAccount): Promise<void> {
    const now = new Date().toISOString();

    // Sandbox Demo Account: simulate realistic fresh growth tick so user can test live refresh
    if (account.connectionType === 'demo_sandbox') {
      const viewGain = 350 + Math.floor(Math.random() * 1400);
      const followerGain = 6 + Math.floor(Math.random() * 34);
      const likeGain = Math.round(viewGain * (0.06 + Math.random() * 0.04));
      const newViews = account.totalViews + viewGain;
      const newFollowers = account.followers + followerGain;
      const newLikes = account.totalLikes + likeGain;
      const eng = Number(((newLikes / Math.max(1, newViews)) * 100).toFixed(2));

      this.db.updateAccountMetrics(account.id, {
        followers: newFollowers,
        totalViews: newViews,
        totalLikes: newLikes,
        engagementRate: eng,
      });
      this.db.insertSnapshot({
        accountId: account.id,
        platform: account.platform,
        recordedAt: now,
        followers: newFollowers,
        views: newViews,
        likes: newLikes,
        comments: Math.round(newLikes * 0.07),
        shares: Math.round(newLikes * 0.14),
        impressions: Math.round(newViews * 1.45),
        engagementRate: eng,
      });
      return;
    }

    // Public Channel or Studio Session account with a channel URL — sync real views via yt-dlp (zero API keys!)
    if (account.connectionType === 'public_channel' || account.connectionType === 'studio_session') {
      const channelUrl = String(account.metadata?.channelUrl || account.handle || '').trim();
      if (this.ytdlp && channelUrl && (account.platform === 'youtube' || account.platform === 'tiktok')) {
        try {
          const stats = await this.ytdlp.fetchPublicChannelStats(account.platform, channelUrl);
          const likesSum = stats.recentVideos.reduce((s, v) => s + v.likes, 0);
          const eng = stats.totalViews > 0 ? Number(((likesSum / stats.totalViews) * 100).toFixed(2)) : account.engagementRate;
          this.db.updateAccountMetrics(account.id, {
            followers: stats.followers || account.followers,
            totalViews: stats.totalViews || account.totalViews,
            totalLikes: likesSum || account.totalLikes,
            engagementRate: eng,
            status: 'connected',
          });
          this.db.insertSnapshot({
            accountId: account.id,
            platform: account.platform,
            recordedAt: now,
            followers: stats.followers || account.followers,
            views: stats.totalViews || account.totalViews,
            likes: likesSum || account.totalLikes,
            comments: 0,
            shares: 0,
            impressions: stats.totalViews || account.totalViews,
            engagementRate: eng,
          });
          for (const v of stats.recentVideos) {
            this.db.upsertPostPerformance({
              scheduledPostId: null,
              accountId: account.id,
              platform: account.platform,
              externalPostId: v.id,
              title: v.title,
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
          return;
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
      return;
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
      return;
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
      const totalViews = Number(ch.statistics?.viewCount ?? 0);
      let recentLikes = 0;
      let recentComments = 0;
      let recentViews = 0;

      // Fetch latest 15 uploaded videos/Shorts stats via uploads playlist
      const uploadsPlaylistId = ch.contentDetails?.relatedPlaylists?.uploads;
      if (uploadsPlaylistId) {
        const plRes = await fetch(
          `https://www.googleapis.com/youtube/v3/playlistItems?part=contentDetails&maxResults=15&playlistId=${encodeURIComponent(uploadsPlaylistId)}`,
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
            const vViews = Number(v.statistics?.viewCount ?? 0);
            const vLikes = Number(v.statistics?.likeCount ?? 0);
            const vComments = Number(v.statistics?.commentCount ?? 0);
            recentViews += vViews;
            recentLikes += vLikes;
            recentComments += vComments;

            this.db.upsertPostPerformance({
              scheduledPostId: null,
              accountId: account.id,
              platform: 'youtube',
              externalPostId: v.id,
              title: v.snippet?.title || 'YouTube Short',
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

      const engRate = recentViews > 0 ? Number((((recentLikes + recentComments) / recentViews) * 100).toFixed(2)) : 0;
      this.db.updateAccountMetrics(account.id, {
        followers,
        totalViews,
        totalLikes: recentLikes,
        engagementRate: engRate,
        status: 'connected',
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
      return;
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
        'https://open.tiktokapis.com/v2/video/list/?fields=id,title,create_time,view_count,like_count,comment_count,share_count',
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

      this.db.updateAccountMetrics(account.id, {
        followers,
        totalViews: videoViews,
        totalLikes,
        engagementRate: engRate,
        status: 'connected',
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
      return;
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
      this.db.updateAccountMetrics(account.id, {
        followers,
        totalViews: impressions,
        totalLikes: likes,
        engagementRate: engRate,
        status: 'connected',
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
    }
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

  /**
   * Seeds realistic Sandbox Demo accounts + 14-day analytics history so the user can
   * preview the full Analytics Monitor & Multi-Account workflows immediately.
   */
  seedDemoSandbox(): SocialAccount[] {
    const existingDemo = this.db.listAccounts().filter((a) => a.connectionType === 'demo_sandbox');
    if (existingDemo.length > 0) return existingDemo;

    const yt = this.db.upsertAccount({
      platform: 'youtube',
      displayName: 'Cliforge Shorts Lab (Demo)',
      handle: '@cliforgeshorts',
      externalAccountId: 'demo_yt_01',
      connectionType: 'demo_sandbox',
      status: 'demo',
      followers: 18420,
      totalViews: 412800,
      totalLikes: 31450,
      engagementRate: 8.4,
    });

    const tt = this.db.upsertAccount({
      platform: 'tiktok',
      displayName: 'Cliforge Viral Clips (Demo)',
      handle: '@cliforge.clips',
      externalAccountId: 'demo_tt_01',
      connectionType: 'demo_sandbox',
      status: 'demo',
      followers: 34900,
      totalViews: 964200,
      totalLikes: 98200,
      engagementRate: 11.2,
    });

    const xAcc = this.db.upsertAccount({
      platform: 'x',
      displayName: 'Cliforge Daily (Demo)',
      handle: '@cliforge_hq',
      externalAccountId: 'demo_x_01',
      connectionType: 'demo_sandbox',
      status: 'demo',
      followers: 9640,
      totalViews: 248500,
      totalLikes: 14200,
      engagementRate: 6.7,
    });

    // Generate 14 days of clean growth snapshots
    const now = Date.now();
    for (let d = 13; d >= 0; d--) {
      const ts = new Date(now - d * 86400 * 1000).toISOString();
      const progress = (14 - d) / 14;
      this.db.insertSnapshot({
        accountId: yt.id,
        platform: 'youtube',
        recordedAt: ts,
        followers: Math.round(15100 + 3320 * progress),
        views: Math.round(285000 + 127800 * progress),
        likes: Math.round(21000 + 10450 * progress),
        comments: Math.round(980 + 490 * progress),
        shares: Math.round(1450 + 780 * progress),
        impressions: Math.round(390000 + 170000 * progress),
        engagementRate: 8.4,
      });
      this.db.insertSnapshot({
        accountId: tt.id,
        platform: 'tiktok',
        recordedAt: ts,
        followers: Math.round(26400 + 8500 * progress),
        views: Math.round(620000 + 344200 * progress),
        likes: Math.round(62000 + 36200 * progress),
        comments: Math.round(2800 + 1450 * progress),
        shares: Math.round(6900 + 4100 * progress),
        impressions: Math.round(700000 + 380000 * progress),
        engagementRate: 11.2,
      });
      this.db.insertSnapshot({
        accountId: xAcc.id,
        platform: 'x',
        recordedAt: ts,
        followers: Math.round(7800 + 1840 * progress),
        views: Math.round(168000 + 80500 * progress),
        likes: Math.round(9400 + 4800 * progress),
        comments: Math.round(620 + 390 * progress),
        shares: Math.round(1180 + 720 * progress),
        impressions: Math.round(168000 + 80500 * progress),
        engagementRate: 6.7,
      });
    }

    const demoPosts = [
      { acc: tt, ext: 'tt_v1', title: 'Why 99% of Clipping Channels Fail in Week 1', views: 284100, likes: 31200, comments: 842, shares: 4120, hr: 19, watch: 41 },
      { acc: yt, ext: 'yt_v1', title: 'The Exact 3-Tool Open Source Pipeline Explained', views: 162400, likes: 14100, comments: 419, shares: 1680, hr: 14, watch: 47 },
      { acc: tt, ext: 'tt_v2', title: 'This 12-Second Hook Tripled Retention Overnight', views: 198500, likes: 22400, comments: 530, shares: 2890, hr: 21, watch: 34 },
      { acc: xAcc, ext: 'x_v1', title: 'Zero-editing automated shorts workflow breakdown', views: 94200, likes: 5640, comments: 312, shares: 1490, hr: 12, watch: 29 },
      { acc: yt, ext: 'yt_v2', title: 'Twitch Stream Reaction — Insane Last-Second Clutch', views: 118900, likes: 9850, comments: 284, shares: 920, hr: 17, watch: 38 },
      { acc: xAcc, ext: 'x_v2', title: 'Built a full clipping studio in one desktop app', views: 71800, likes: 4320, comments: 198, shares: 870, hr: 9, watch: 31 },
    ];

    demoPosts.forEach((p, idx) => {
      const dt = new Date(now - (idx + 1) * 36 * 3600 * 1000);
      dt.setHours(p.hr, 15, 0, 0);
      this.db.upsertPostPerformance({
        scheduledPostId: null,
        accountId: p.acc.id,
        platform: p.acc.platform,
        externalPostId: p.ext,
        title: p.title,
        publishedAt: dt.toISOString(),
        views: p.views,
        likes: p.likes,
        comments: p.comments,
        shares: p.shares,
        avgWatchSec: p.watch,
        engagementRate: Number((((p.likes + p.comments + p.shares) / p.views) * 100).toFixed(2)),
        syncedAt: new Date().toISOString(),
      });
    });

    return [yt, tt, xAcc];
  }

  clearDemoSandbox(): void {
    const demos = this.db.listAccounts().filter((a) => a.connectionType === 'demo_sandbox');
    for (const acc of demos) {
      this.db.deleteAccount(acc.id);
    }
  }
}
