import fs from 'node:fs';
import path from 'node:path';
import type { CliforgeDatabase } from '../db/database';
import type { YtDlpService } from './ytdlp';
import type { ClipDetectorService } from './clipDetector';
import type { VideoRendererService } from './renderer';
import type { SecretVault } from './vault';
import type { ClipItem, FramingMode, CaptionStyle, PipelineEvent, SourceVideo } from '../../src/types/cliforge';

export type EventEmitterFn = (event: PipelineEvent) => void;

export class PipelineOrchestrator {
  constructor(
    private db: CliforgeDatabase,
    private ytdlp: YtDlpService,
    private detector: ClipDetectorService,
    private renderer: VideoRendererService,
    private vault: SecretVault,
    private defaultOutputDir: string,
    private emit: EventEmitterFn,
  ) {}

  private log(message: string, level: PipelineEvent['level'] = 'info', id?: string): void {
    this.emit({ type: 'log', id, message, level, timestamp: new Date().toISOString() });
  }

  private getOutputRoot(): string {
    const dir = this.db.getSettings(this.defaultOutputDir).outputDirectory || this.defaultOutputDir;
    fs.mkdirSync(dir, { recursive: true });
    return dir;
  }

  async ingestUrl(params: {
    url: string;
    autoMode?: boolean;
    framingMode?: FramingMode;
    captionStyle?: CaptionStyle;
    minViralScore?: number;
    maxClips?: number;
    targetAccountIds?: string[];
  }): Promise<SourceVideo> {
    const settings = this.db.getSettings(this.defaultOutputDir);
    const cleanUrl = params.url.trim();
    if (!cleanUrl) throw new Error('Please paste a valid YouTube or Twitch URL.');

    const initial = this.db.createSource({
      url: cleanUrl,
      platform: this.ytdlp.detectPlatform(cleanUrl),
      title: 'Fetching video metadata...',
      channelName: '',
      channelUrl: '',
      durationSec: 0,
      thumbnailUrl: '',
      localVideoPath: null,
      transcriptPath: null,
      status: 'downloading',
      progress: 3,
      errorMessage: null,
      autoMode: Boolean(params.autoMode),
    });

    this.emit({ type: 'source_update', id: initial.id, progress: 3, timestamp: new Date().toISOString() });

    // Run async pipeline so UI immediately shows the active download card
    void this.runUrlPipeline(initial.id, params, settings.defaultFraming, settings.defaultCaptionStyle);
    return initial;
  }

  private async runUrlPipeline(
    sourceId: string,
    params: {
      url: string;
      autoMode?: boolean;
      framingMode?: FramingMode;
      captionStyle?: CaptionStyle;
      minViralScore?: number;
      maxClips?: number;
      targetAccountIds?: string[];
    },
    fallbackFraming: FramingMode,
    fallbackCaption: CaptionStyle,
  ): Promise<void> {
    try {
      this.log(`Probing source metadata via yt-dlp: ${params.url}`, 'info', sourceId);
      const meta = await this.ytdlp.probeUrl(params.url);

      this.db.updateSource(sourceId, {
        platform: meta.platform,
        title: meta.title,
        channelName: meta.channelName,
        channelUrl: meta.channelUrl,
        durationSec: meta.durationSec,
        thumbnailUrl: meta.thumbnailUrl,
        status: 'downloading',
        progress: 10,
      });
      this.emit({ type: 'source_update', id: sourceId, progress: 10, timestamp: new Date().toISOString() });

      const rootDir = this.getOutputRoot();
      this.log(`Downloading "${meta.title}"...`, 'info', sourceId);
      const downloaded = await this.ytdlp.downloadSource(
        params.url,
        sourceId,
        rootDir,
        (pct) => {
          const mapped = Math.round(10 + pct * 0.55);
          this.db.updateSource(sourceId, { progress: mapped });
          this.emit({ type: 'source_update', id: sourceId, progress: mapped, timestamp: new Date().toISOString() });
        },
        (msg, lvl) => this.log(msg, lvl ?? 'info', sourceId),
      );

      this.db.updateSource(sourceId, {
        localVideoPath: downloaded.videoPath,
        transcriptPath: downloaded.transcriptPath,
        status: 'analyzing',
        progress: 70,
      });
      this.emit({ type: 'source_update', id: sourceId, progress: 70, timestamp: new Date().toISOString() });

      await this.analyzeAndSaveClips(sourceId, {
        autoMode: Boolean(params.autoMode),
        framingMode: params.framingMode ?? fallbackFraming,
        captionStyle: params.captionStyle ?? fallbackCaption,
        minViralScore: params.minViralScore ?? 70,
        maxClips: params.maxClips,
        targetAccountIds: params.targetAccountIds,
      });
    } catch (err: any) {
      const rawMsg = String(err?.message || 'Failed to ingest video');
      const shortLog = rawMsg.length > 220 ? `${rawMsg.slice(0, 217)}...` : rawMsg;
      this.db.updateSource(sourceId, {
        status: 'error',
        errorMessage: rawMsg,
      });
      this.log(`Ingest failed: ${shortLog}`, 'error', sourceId);
      this.emit({ type: 'source_update', id: sourceId, timestamp: new Date().toISOString() });
    }
  }

  async retrySource(sourceId: string): Promise<SourceVideo> {
    const source = this.db.getSource(sourceId);
    if (!source) throw new Error('Source video not found.');
    const settings = this.db.getSettings(this.defaultOutputDir);

    if (source.platform === 'local' && source.localVideoPath) {
      await this.reanalyzeSource(sourceId);
      return this.db.getSource(sourceId)!;
    }

    const reset = this.db.updateSource(sourceId, {
      status: 'downloading',
      progress: 3,
      errorMessage: null,
    })!;
    this.emit({ type: 'source_update', id: sourceId, progress: 3, timestamp: new Date().toISOString() });

    void this.runUrlPipeline(
      sourceId,
      {
        url: source.url,
        autoMode: source.autoMode,
        framingMode: settings.defaultFraming,
        captionStyle: settings.defaultCaptionStyle,
      },
      settings.defaultFraming,
      settings.defaultCaptionStyle,
    );
    return reset;
  }

  async ingestLocalFile(filePath: string, autoMode = false): Promise<SourceVideo> {
    if (!fs.existsSync(filePath)) throw new Error('Selected video file does not exist.');
    const meta = await this.ytdlp.probeLocalFile(filePath);
    const rootDir = this.getOutputRoot();

    const source = this.db.createSource({
      url: filePath,
      platform: 'local',
      title: meta.title,
      channelName: 'Local Video',
      channelUrl: '',
      durationSec: meta.durationSec,
      thumbnailUrl: '',
      localVideoPath: filePath,
      transcriptPath: null,
      status: 'analyzing',
      progress: 50,
      errorMessage: null,
      autoMode,
    });

    const thumbDest = path.join(rootDir, 'sources', source.id, 'thumb.jpg');
    const thumbPath = await this.renderer.extractSourceThumbnail(filePath, thumbDest);
    if (thumbPath) {
      this.db.updateSource(source.id, { thumbnailUrl: `cliforge-media://local?path=${encodeURIComponent(thumbPath)}` });
    }

    const settings = this.db.getSettings(this.defaultOutputDir);
    void this.analyzeAndSaveClips(source.id, {
      autoMode,
      framingMode: settings.defaultFraming,
      captionStyle: settings.defaultCaptionStyle,
      minViralScore: 70,
    });

    return this.db.getSource(source.id)!;
  }

  async reanalyzeSource(sourceId: string): Promise<ClipItem[]> {
    const source = this.db.getSource(sourceId);
    if (!source || !source.localVideoPath) {
      throw new Error('Source video file not found locally.');
    }
    // Remove previous unrendered clips for fresh detection
    for (const old of this.db.listClips(sourceId)) {
      if (old.status === 'detected' || old.status === 'error') {
        this.db.deleteClip(old.id);
      }
    }
    this.db.updateSource(sourceId, { status: 'analyzing', progress: 65, errorMessage: null });
    this.emit({ type: 'source_update', id: sourceId, progress: 65, timestamp: new Date().toISOString() });

    const settings = this.db.getSettings(this.defaultOutputDir);
    return this.analyzeAndSaveClips(sourceId, {
      autoMode: false,
      framingMode: settings.defaultFraming,
      captionStyle: settings.defaultCaptionStyle,
      minViralScore: 0,
    });
  }

  private async analyzeAndSaveClips(
    sourceId: string,
    opts: {
      autoMode: boolean;
      framingMode: FramingMode;
      captionStyle: CaptionStyle;
      minViralScore: number;
      maxClips?: number;
      targetAccountIds?: string[];
    },
  ): Promise<ClipItem[]> {
    const source = this.db.getSource(sourceId);
    if (!source || !source.localVideoPath) return [];

    const settings = this.db.getSettings(this.defaultOutputDir);
    const effectiveSettings = {
      ...settings,
      maxClipsPerVideo: opts.maxClips ?? settings.maxClipsPerVideo,
    };
    const cloudApiKey = this.vault.decrypt(this.db.getKv('secret_cloud_api_key'));

    const detected = await this.detector.detectClips({
      videoPath: source.localVideoPath,
      transcriptPath: source.transcriptPath,
      sourceTitle: source.title,
      durationSec: source.durationSec,
      settings: effectiveSettings,
      cloudApiKey,
      onLog: (m) => this.log(m, 'info', sourceId),
    });

    const rootDir = this.getOutputRoot();
    const createdClips: ClipItem[] = [];
    for (let idx = 0; idx < detected.length; idx++) {
      const cand = detected[idx];
      // Extract a real frame thumbnail at ~35% into each clip so Clip Library shows real video previews immediately!
      const thumbAt = cand.startSec + Math.max(0.5, (cand.endSec - cand.startSec) * 0.35);
      const draftThumbPath = path.join(rootDir, 'clips', `draft-${sourceId.slice(0, 8)}-${idx + 1}-${Date.now().toString(36)}.jpg`);
      const extractedThumb = await this.renderer.extractSourceThumbnail(source.localVideoPath, draftThumbPath, thumbAt);

      const clip = this.db.createClip({
        sourceId,
        title: cand.title,
        captionText: cand.captionText,
        hashtags: cand.hashtags,
        startSec: cand.startSec,
        endSec: cand.endSec,
        durationSec: Math.max(1, Number((cand.endSec - cand.startSec).toFixed(2))),
        viralScore: cand.viralScore,
        scoreBreakdown: cand.scoreBreakdown,
        reason: cand.reason,
        engineUsed: cand.engineUsed,
        framingMode: opts.framingMode,
        cropOffsetX: 0,
        captionStyle: opts.captionStyle,
        transcriptExcerpt: cand.transcriptExcerpt,
        cues: cand.cues,
        outputPath: null,
        thumbnailPath: extractedThumb,
        status: 'detected',
        renderProgress: 0,
        errorMessage: null,
      });
      createdClips.push(clip);
    }

    this.db.updateSource(sourceId, { status: 'ready', progress: 100 });
    this.log(`Found ${createdClips.length} viral clip candidates for "${source.title}".`, 'success', sourceId);
    this.emit({ type: 'source_update', id: sourceId, progress: 100, timestamp: new Date().toISOString() });
    this.emit({ type: 'clip_update', id: sourceId, timestamp: new Date().toISOString() });

    // Full Autopilot Mode: render qualifying clips and auto-queue across connected accounts!
    if (opts.autoMode) {
      const qualifying = createdClips.filter((c) => c.viralScore >= opts.minViralScore);
      const targets =
        opts.targetAccountIds && opts.targetAccountIds.length > 0
          ? opts.targetAccountIds
          : this.db.listAccounts().map((a) => a.id);

      for (const clip of qualifying) {
        try {
          const rendered = await this.renderClip(clip.id);
          if (targets.length > 0) {
            for (const accountId of targets) {
              const acc = this.db.getAccountRaw(accountId);
              if (!acc) continue;
              const slot = this.computeNextScheduleSlot(accountId, settings.autoScheduleSlots);
              this.db.createScheduledPost({
                clipId: rendered.id,
                accountId,
                platform: acc.platform,
                title: rendered.title,
                description: rendered.captionText,
                hashtags: rendered.hashtags,
                privacyLevel: 'PUBLIC',
                scheduledFor: slot,
              });
              this.db.updateClip(rendered.id, { status: 'scheduled' });
            }
            this.emit({ type: 'post_update', id: rendered.id, timestamp: new Date().toISOString() });
          }
        } catch (err: any) {
          this.log(`Autopilot render failed for "${clip.title}": ${err.message}`, 'error', clip.id);
        }
      }
      if (qualifying.length > 0) {
        this.log(`Autopilot rendered & queued ${qualifying.length} clips automatically.`, 'success', sourceId);
      }
    }

    return createdClips;
  }

  async renderClip(clipId: string): Promise<ClipItem> {
    const clip = this.db.getClip(clipId);
    if (!clip) throw new Error('Clip not found.');
    const source = this.db.getSource(clip.sourceId);
    if (!source || !source.localVideoPath || !fs.existsSync(source.localVideoPath)) {
      throw new Error('Original source video file is missing.');
    }

    this.db.updateClip(clipId, { status: 'rendering', renderProgress: 5, errorMessage: null });
    this.emit({ type: 'clip_update', id: clipId, progress: 5, timestamp: new Date().toISOString() });

    try {
      const rootDir = this.getOutputRoot();
      const result = await this.renderer.renderClip(source.localVideoPath, clip, rootDir, (pct) => {
        this.db.updateClip(clipId, { renderProgress: pct });
        this.emit({ type: 'clip_update', id: clipId, progress: pct, timestamp: new Date().toISOString() });
      });

      const updated = this.db.updateClip(clipId, {
        outputPath: result.outputPath,
        thumbnailPath: result.thumbnailPath,
        status: 'rendered',
        renderProgress: 100,
        errorMessage: null,
      })!;
      this.log(`Rendered "${clip.title}" (${clip.framingMode}).`, 'success', clipId);
      this.emit({ type: 'clip_update', id: clipId, progress: 100, timestamp: new Date().toISOString() });
      return updated;
    } catch (err: any) {
      this.db.updateClip(clipId, { status: 'error', errorMessage: err.message || 'FFmpeg render failed' });
      this.emit({ type: 'clip_update', id: clipId, timestamp: new Date().toISOString() });
      throw err;
    }
  }

  computeNextScheduleSlot(accountId: string, slots: string[]): string {
    const existingTimes = new Set(
      this.db
        .listScheduledPosts()
        .filter((p) => p.accountId === accountId && p.status === 'scheduled')
        .map((p) => p.scheduledFor.slice(0, 16)),
    );

    const parsedSlots = (slots.length > 0 ? slots : ['09:00', '14:00', '19:30'])
      .map((s) => {
        const [h, m] = s.split(':').map(Number);
        return { h: Number.isFinite(h) ? h : 14, m: Number.isFinite(m) ? m : 0 };
      })
      .sort((a, b) => a.h * 60 + a.m - (b.h * 60 + b.m));

    const now = new Date();
    for (let dayOffset = 0; dayOffset < 30; dayOffset++) {
      for (const slot of parsedSlots) {
        const candidate = new Date(now);
        candidate.setDate(now.getDate() + dayOffset);
        candidate.setHours(slot.h, slot.m, 0, 0);
        if (candidate.getTime() <= Date.now() + 5 * 60 * 1000) continue;
        const iso = candidate.toISOString();
        if (!existingTimes.has(iso.slice(0, 16))) {
          return iso;
        }
      }
    }

    return new Date(Date.now() + 3600 * 1000).toISOString();
  }
}
