import type { CliforgeDatabase } from '../db/database';
import type { SocialPublisherService } from './publishers';
import type { AnalyticsMonitorService } from './analytics';
import type { YtDlpService } from './ytdlp';
import type { PipelineOrchestrator, EventEmitterFn } from './pipeline';
import type { AutopilotStatus, PublishOutcome } from '../../src/types/cliforge';

export class BackgroundScheduler {
  private postTimer: NodeJS.Timeout | null = null;
  private watchlistTimer: NodeJS.Timeout | null = null;
  private startupWatchlistTimer: NodeJS.Timeout | null = null;
  private analyticsTimer: NodeJS.Timeout | null = null;
  private busyPublishing = false;
  private busyWatchlist = false;
  private busyAnalytics = false;
  private lastAnalyticsRun = 0;
  private lastWatchlistCheckAt: string | null = null;

  constructor(
    private db: CliforgeDatabase,
    private publishers: SocialPublisherService,
    private analytics: AnalyticsMonitorService,
    private ytdlp: YtDlpService,
    private pipeline: PipelineOrchestrator,
    private defaultOutputDir: string,
    private emit: EventEmitterFn,
  ) {}

  start(): void {
    this.stop();
    // Check due scheduled posts every 25s
    this.postTimer = setInterval(() => void this.tickScheduledPosts(), 25_000);
    // Run an initial watchlist check 15s after launch, then evaluate per-channel intervals every 60s
    this.startupWatchlistTimer = setTimeout(() => void this.tickWatchlist(), 15_000);
    this.watchlistTimer = setInterval(() => void this.tickWatchlist(), 60_000);
    // Check analytics sync interval every 2 minutes
    this.analyticsTimer = setInterval(() => void this.tickAnalytics(), 2 * 60_000);
  }

  stop(): void {
    if (this.postTimer) clearInterval(this.postTimer);
    if (this.watchlistTimer) clearInterval(this.watchlistTimer);
    if (this.startupWatchlistTimer) clearTimeout(this.startupWatchlistTimer);
    if (this.analyticsTimer) clearInterval(this.analyticsTimer);
    this.postTimer = null;
    this.watchlistTimer = null;
    this.startupWatchlistTimer = null;
    this.analyticsTimer = null;
  }

  getAutopilotStatus(): AutopilotStatus {
    const settings = this.db.getSettings(this.defaultOutputDir);
    const channels = this.db.listWatchlist();
    const accounts = this.db.listAccounts();
    const posts = this.db.listScheduledPosts();
    const latestChannelCheck = channels
      .map((c) => c.lastCheckedAt)
      .filter((x): x is string => Boolean(x))
      .sort()
      .pop() ?? null;

    return {
      enabled: settings.autopilotEnabled,
      activeChannels: channels.filter((c) => c.enabled).length,
      totalChannels: channels.length,
      duePostsCount: posts.filter((p) => p.status === 'scheduled' || p.status === 'awaiting_upload').length,
      autoPostAccountsCount: accounts.filter(
        (a) => a.connectionType === 'oauth_direct' || a.connectionType === 'postiz_bridge',
      ).length,
      lastCheckAt: this.lastWatchlistCheckAt || latestChannelCheck,
      checkingNow: this.busyWatchlist,
    };
  }

  async publishPostNow(postId: string): Promise<PublishOutcome> {
    const post = this.db.getScheduledPost(postId);
    if (!post) throw new Error('Scheduled post not found');

    this.db.updateScheduledPost(post.id, { status: 'publishing', errorMessage: null });
    this.emit({ type: 'post_update', id: post.id, timestamp: new Date().toISOString() });

    try {
      const result = await this.publishers.publishScheduledPost(post);
      const isFullyPublished = result.status === 'published';
      const now = new Date().toISOString();

      this.db.updateScheduledPost(post.id, {
        status: result.status,
        publishedAt: isFullyPublished ? now : null,
        externalPostId: result.externalPostId,
        externalPostUrl: result.externalPostUrl,
        verifiedOnPlatform: isFullyPublished && result.mode === 'direct_api',
        verificationNote:
          isFullyPublished && result.mode === 'direct_api'
            ? `Uploaded directly via ${post.platform.toUpperCase()} API`
            : result.mode === 'studio_assisted'
              ? 'Waiting for Studio drop & publish confirmation'
              : 'Delivered to platform Drafts Inbox',
        lastVerifiedAt: isFullyPublished && result.mode === 'direct_api' ? now : null,
        errorMessage: null,
      });

      if (isFullyPublished) {
        this.db.updateClip(post.clipId, { status: 'published' });
        this.emit({
          type: 'log',
          level: 'success',
          message: `Published "${post.title}" to ${post.platform.toUpperCase()} (${result.accountHandle}).`,
          timestamp: now,
        });

        // Immediately schedule a non-blocking live sync so Analytics reflects the new upload & actual privacy state
        const acc = this.db.listAccounts().find((a) => a.id === post.accountId);
        if (acc && result.mode === 'direct_api') {
          setTimeout(() => {
            void this.analytics
              .syncAccount(acc)
              .then(() => {
                this.emit({ type: 'analytics_update', timestamp: new Date().toISOString() });
                this.emit({ type: 'post_update', id: post.id, timestamp: new Date().toISOString() });
              })
              .catch(() => {});
          }, 4_000);
        }
      } else {
        this.db.updateClip(post.clipId, { status: 'scheduled' });
        this.emit({
          type: 'log',
          level: 'info',
          message:
            result.mode === 'studio_assisted'
              ? `Opened ${post.platform.toUpperCase()} Studio Upload for "${post.title}" — drop the highlighted MP4 and click Mark Published once uploaded.`
              : `Uploaded "${post.title}" to ${post.platform.toUpperCase()} Drafts Inbox for review.`,
          timestamp: now,
        });
      }

      this.emit({ type: 'post_update', id: post.id, timestamp: now });
      this.emit({ type: 'clip_update', id: post.clipId, timestamp: now });
      this.emit({ type: 'analytics_update', timestamp: now });

      return {
        postId: post.id,
        clipId: post.clipId,
        mode: result.mode,
        status: result.status,
        externalPostUrl: result.externalPostUrl,
        videoPath: result.videoPath,
        title: post.title,
        description: post.description,
        hashtags: post.hashtags,
        platform: post.platform,
        accountHandle: result.accountHandle,
        accountDisplayName: result.accountDisplayName,
        message: result.message,
      };
    } catch (err: any) {
      const retries = post.retryCount + 1;
      const now = new Date().toISOString();
      this.db.updateScheduledPost(post.id, {
        status: 'failed',
        retryCount: retries,
        verifiedOnPlatform: false,
        errorMessage: err.message || 'Publish failed',
      });
      this.emit({
        type: 'log',
        level: 'error',
        message: `Failed publishing "${post.title}" to ${post.platform.toUpperCase()}: ${err.message}`,
        timestamp: now,
      });
      this.emit({ type: 'post_update', id: post.id, timestamp: now });
      throw err;
    }
  }

  markPostPublished(postId: string): void {
    const post = this.db.getScheduledPost(postId);
    if (!post) throw new Error('Post not found');
    const now = new Date().toISOString();
    this.db.updateScheduledPost(post.id, {
      status: 'published',
      publishedAt: now,
      verifiedOnPlatform: false,
      verificationNote: 'Manually confirmed — click Verify with Live Accounts to confirm on channel.',
      errorMessage: null,
    });
    this.db.updateClip(post.clipId, { status: 'published' });
    this.emit({
      type: 'log',
      level: 'success',
      message: `Marked "${post.title}" as published on ${post.platform.toUpperCase()}.`,
      timestamp: now,
    });
    this.emit({ type: 'post_update', id: post.id, timestamp: now });
    this.emit({ type: 'clip_update', id: post.clipId, timestamp: now });
  }

  private async tickScheduledPosts(): Promise<void> {
    if (this.busyPublishing) return;
    this.busyPublishing = true;
    try {
      const now = Date.now();
      const due = this.db
        .listScheduledPosts()
        .filter((p) => p.status === 'scheduled' && new Date(p.scheduledFor).getTime() <= now);

      for (const post of due) {
        const account = this.db.getAccountRaw(post.accountId);
        if (!account) {
          this.db.updateScheduledPost(post.id, {
            status: 'failed',
            errorMessage: 'Target social account was disconnected.',
          });
          this.emit({ type: 'post_update', id: post.id, timestamp: new Date().toISOString() });
          continue;
        }

        // Studio / Public accounts cannot auto-upload silently in the background — surface cleanly without popping surprise windows!
        if (account.connectionType === 'studio_session' || account.connectionType === 'public_channel') {
          const ts = new Date().toISOString();
          this.db.updateScheduledPost(post.id, {
            status: 'awaiting_upload',
            verificationNote: 'Scheduled slot reached — click Open Upload in Scheduler to drop MP4 into Studio.',
          });
          this.emit({
            type: 'log',
            level: 'info',
            message: `Scheduled clip "${post.title}" is due for ${account.handle} — open Scheduler & click Open Upload (or connect Free OAuth for hands-free background posting).`,
            timestamp: ts,
          });
          this.emit({ type: 'post_update', id: post.id, timestamp: ts });
          continue;
        }

        try {
          await this.publishPostNow(post.id);
        } catch (err: any) {
          // Transient network/timeout retry backoff (up to 2 automatic retries spaced 5m apart)
          const updated = this.db.getScheduledPost(post.id);
          const msg = String(err?.message || '');
          const isTransient = /timeout|network|econnreset|enotfound|502|503|504|429/i.test(msg);
          if (updated && isTransient && updated.retryCount < 3) {
            const nextTry = new Date(Date.now() + 5 * 60_000).toISOString();
            this.db.updateScheduledPost(post.id, {
              status: 'scheduled',
              scheduledFor: nextTry,
              errorMessage: `Temporary network issue — auto-retrying in 5m (attempt ${updated.retryCount}/3): ${msg}`,
            });
            this.emit({ type: 'post_update', id: post.id, timestamp: new Date().toISOString() });
          }
        }
      }
    } finally {
      this.busyPublishing = false;
    }
  }

  async checkWatchlistChannelNow(channelId: string): Promise<{ foundNew: boolean; videoTitle?: string }> {
    const channel = this.db.listWatchlist().find((w) => w.id === channelId);
    if (!channel) throw new Error('Watchlist channel not found');
    const nowIso = new Date().toISOString();
    this.lastWatchlistCheckAt = nowIso;

    try {
      const latest = await this.ytdlp.fetchChannelLatestVideos(channel.channelUrl, 5);
      if (latest.length === 0) {
        this.db.updateWatchlist(channel.id, { lastCheckedAt: nowIso, lastError: null });
        return { foundNew: false };
      }

      const newest = latest[0];
      if (channel.lastVideoId === newest.id) {
        this.db.updateWatchlist(channel.id, {
          lastCheckedAt: nowIso,
          lastVideoTitle: newest.title,
          lastError: null,
        });
        return { foundNew: false };
      }

      // Deduplicate against already-ingested sources so the same video is never re-downloaded twice
      const alreadyExists = this.db
        .listSources()
        .some((s) => s.url === newest.url || (newest.id.length >= 6 && s.url.includes(newest.id)));
      if (alreadyExists) {
        this.db.updateWatchlist(channel.id, {
          lastCheckedAt: nowIso,
          lastVideoId: newest.id,
          lastVideoTitle: newest.title,
          lastError: null,
        });
        return { foundNew: false };
      }

      await this.pipeline.ingestUrl({
        url: newest.url,
        autoMode: channel.autoSchedule,
        framingMode: channel.defaultFraming,
        captionStyle: channel.defaultCaptionStyle,
        minViralScore: channel.minViralScore,
        maxClips: channel.maxClipsPerVideo,
        targetAccountIds: channel.targetAccountIds,
        fromWatchlist: true,
      });

      this.db.updateWatchlist(channel.id, {
        lastCheckedAt: nowIso,
        lastVideoId: newest.id,
        lastVideoTitle: newest.title,
        lastError: null,
      });

      return { foundNew: true, videoTitle: newest.title };
    } catch (err: any) {
      const errMsg = String(err?.message || 'Watchlist check failed');
      this.db.updateWatchlist(channel.id, {
        lastCheckedAt: nowIso,
        lastError: errMsg,
      });
      throw err;
    }
  }

  async checkAllWatchlistsNow(): Promise<{ checked: number; foundNew: number; errors: string[] }> {
    const channels = this.db.listWatchlist().filter((c) => c.enabled);
    if (this.busyWatchlist) return { checked: 0, foundNew: 0, errors: ['Watchlist check is already running.'] };

    this.busyWatchlist = true;
    let checked = 0;
    let foundNew = 0;
    const errors: string[] = [];

    try {
      for (const ch of channels) {
        try {
          const res = await this.checkWatchlistChannelNow(ch.id);
          checked++;
          if (res.foundNew) {
            foundNew++;
            this.emit({
              type: 'log',
              level: 'success',
              message: `Autopilot detected new upload on ${ch.name}: "${res.videoTitle}"`,
              timestamp: new Date().toISOString(),
            });
          }
        } catch (err: any) {
          errors.push(`${ch.name}: ${err?.message || 'Check failed'}`);
        }
      }
      return { checked, foundNew, errors };
    } finally {
      this.busyWatchlist = false;
    }
  }

  private async tickWatchlist(): Promise<void> {
    if (this.busyWatchlist) return;
    const settings = this.db.getSettings(this.defaultOutputDir);
    if (!settings.autopilotEnabled) return;

    const channels = this.db.listWatchlist().filter((c) => c.enabled);
    if (channels.length === 0) return;

    this.busyWatchlist = true;
    try {
      const now = Date.now();
      for (const ch of channels) {
        const lastMs = ch.lastCheckedAt ? new Date(ch.lastCheckedAt).getTime() : 0;
        if (now - lastMs < ch.pollIntervalMin * 60_000) continue;
        try {
          const res = await this.checkWatchlistChannelNow(ch.id);
          if (res.foundNew) {
            this.emit({
              type: 'log',
              level: 'success',
              message: `Watchlist autopilot detected new upload on ${ch.name}: "${res.videoTitle}"`,
              timestamp: new Date().toISOString(),
            });
          }
        } catch (err: any) {
          this.emit({
            type: 'log',
            level: 'warn',
            message: `Watchlist check skipped for ${ch.name}: ${err.message}`,
            timestamp: new Date().toISOString(),
          });
        }
      }
    } finally {
      this.busyWatchlist = false;
    }
  }

  private async tickAnalytics(): Promise<void> {
    if (this.busyAnalytics) return;
    const settings = this.db.getSettings(this.defaultOutputDir);
    const intervalMs = Math.max(5, settings.analyticsPollIntervalMin) * 60_000;
    if (Date.now() - this.lastAnalyticsRun < intervalMs) return;

    const accounts = this.db.listAccounts();
    if (accounts.length === 0) return;

    this.busyAnalytics = true;
    this.lastAnalyticsRun = Date.now();
    try {
      await this.analytics.syncAllAccounts();
      this.emit({ type: 'analytics_update', timestamp: new Date().toISOString() });
      this.emit({ type: 'post_update', timestamp: new Date().toISOString() });
    } catch {
      /* non-fatal periodic sync failure; will retry next cycle */
    } finally {
      this.busyAnalytics = false;
    }
  }
}
