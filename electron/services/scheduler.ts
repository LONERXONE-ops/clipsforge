import type { CliforgeDatabase } from '../db/database';
import type { SocialPublisherService } from './publishers';
import type { AnalyticsMonitorService } from './analytics';
import type { YtDlpService } from './ytdlp';
import type { PipelineOrchestrator, EventEmitterFn } from './pipeline';
import type { PublishOutcome } from '../../src/types/cliforge';

export class BackgroundScheduler {
  private postTimer: NodeJS.Timeout | null = null;
  private watchlistTimer: NodeJS.Timeout | null = null;
  private analyticsTimer: NodeJS.Timeout | null = null;
  private busyPublishing = false;
  private busyWatchlist = false;
  private busyAnalytics = false;
  private lastAnalyticsRun = 0;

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
    // Check scheduled posts every 25s
    this.postTimer = setInterval(() => void this.tickScheduledPosts(), 25_000);
    // Check watchlist channels every 3 minutes
    this.watchlistTimer = setInterval(() => void this.tickWatchlist(), 3 * 60_000);
    // Check analytics sync interval every 2 minutes
    this.analyticsTimer = setInterval(() => void this.tickAnalytics(), 2 * 60_000);
  }

  stop(): void {
    if (this.postTimer) clearInterval(this.postTimer);
    if (this.watchlistTimer) clearInterval(this.watchlistTimer);
    if (this.analyticsTimer) clearInterval(this.analyticsTimer);
    this.postTimer = null;
    this.watchlistTimer = null;
    this.analyticsTimer = null;
  }

  async publishPostNow(postId: string): Promise<PublishOutcome> {
    const post = this.db.getScheduledPost(postId);
    if (!post) throw new Error('Scheduled post not found');

    this.db.updateScheduledPost(post.id, { status: 'publishing', errorMessage: null });
    this.emit({ type: 'post_update', id: post.id, timestamp: new Date().toISOString() });

    try {
      const result = await this.publishers.publishScheduledPost(post);
      const isFullyPublished = result.status === 'published';

      this.db.updateScheduledPost(post.id, {
        status: result.status,
        publishedAt: isFullyPublished ? new Date().toISOString() : null,
        externalPostId: result.externalPostId,
        externalPostUrl: result.externalPostUrl,
        errorMessage: null,
      });

      if (isFullyPublished) {
        this.db.updateClip(post.clipId, { status: 'published' });
        this.emit({
          type: 'log',
          level: 'success',
          message: `Published "${post.title}" to ${post.platform.toUpperCase()} (${result.accountHandle}).`,
          timestamp: new Date().toISOString(),
        });
      } else {
        this.db.updateClip(post.clipId, { status: 'scheduled' });
        this.emit({
          type: 'log',
          level: 'info',
          message:
            result.mode === 'studio_assisted'
              ? `Opened ${post.platform.toUpperCase()} Studio Upload for "${post.title}" — drop the highlighted MP4 and click Mark Published once uploaded.`
              : `Uploaded "${post.title}" to ${post.platform.toUpperCase()} Drafts Inbox for review.`,
          timestamp: new Date().toISOString(),
        });
      }

      this.emit({ type: 'post_update', id: post.id, timestamp: new Date().toISOString() });
      this.emit({ type: 'clip_update', id: post.clipId, timestamp: new Date().toISOString() });
      this.emit({ type: 'analytics_update', timestamp: new Date().toISOString() });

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
      this.db.updateScheduledPost(post.id, {
        status: 'failed',
        retryCount: retries,
        errorMessage: err.message || 'Publish failed',
      });
      this.emit({
        type: 'log',
        level: 'error',
        message: `Failed publishing "${post.title}" to ${post.platform.toUpperCase()}: ${err.message}`,
        timestamp: new Date().toISOString(),
      });
      this.emit({ type: 'post_update', id: post.id, timestamp: new Date().toISOString() });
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
        try {
          await this.publishPostNow(post.id);
        } catch {
          /* already recorded in db */
        }
      }
    } finally {
      this.busyPublishing = false;
    }
  }

  async checkWatchlistChannelNow(channelId: string): Promise<{ foundNew: boolean; videoTitle?: string }> {
    const channel = this.db.listWatchlist().find((w) => w.id === channelId);
    if (!channel) throw new Error('Watchlist channel not found');

    const latest = await this.ytdlp.fetchChannelLatestVideos(channel.channelUrl, 2);
    const nowIso = new Date().toISOString();

    if (latest.length === 0) {
      this.db.updateWatchlist(channel.id, { lastCheckedAt: nowIso });
      return { foundNew: false };
    }

    const newest = latest[0];
    if (channel.lastVideoId === newest.id) {
      this.db.updateWatchlist(channel.id, { lastCheckedAt: nowIso });
      return { foundNew: false };
    }

    // Trigger automated ingest pipeline BEFORE persisting lastVideoId so failed ingests retry on the next poll
    await this.pipeline.ingestUrl({
      url: newest.url,
      autoMode: channel.autoSchedule,
      framingMode: channel.defaultFraming,
      captionStyle: channel.defaultCaptionStyle,
      minViralScore: channel.minViralScore,
      maxClips: channel.maxClipsPerVideo,
      targetAccountIds: channel.targetAccountIds,
    });

    this.db.updateWatchlist(channel.id, {
      lastCheckedAt: nowIso,
      lastVideoId: newest.id,
    });

    return { foundNew: true, videoTitle: newest.title };
  }

  private async tickWatchlist(): Promise<void> {
    if (this.busyWatchlist) return;
    const settings = this.db.getSettings(this.defaultOutputDir);
    if (!settings.autopilotEnabled) return;

    this.busyWatchlist = true;
    try {
      const channels = this.db.listWatchlist().filter((c) => c.enabled);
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
    } catch {
      /* non-fatal periodic sync failure; will retry next cycle */
    } finally {
      this.busyAnalytics = false;
    }
  }
}
