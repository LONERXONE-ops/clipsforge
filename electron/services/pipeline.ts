import fs from 'node:fs';
import path from 'node:path';
import type { CliforgeDatabase } from '../db/database';
import type { YtDlpService } from './ytdlp';
import { parseSubtitleFile, type ClipDetectorService } from './clipDetector';
import type { VideoRendererService } from './renderer';
import type { SecretVault } from './vault';
import type {
  ClipItem,
  FramingMode,
  CaptionStyle,
  PipelineEvent,
  SourcePhase,
  SourceVideo,
} from '../../src/types/cliforge';

export type EventEmitterFn = (event: PipelineEvent) => void;

interface LiveSourceTelemetry {
  phase: SourcePhase;
  phaseLabel: string;
  progress: number;
  downloadedBytes: number;
  totalBytes: number;
  speedBytesPerSec: number;
  etaSec: number | null;
}

export class PipelineOrchestrator {
  private renderingClips = new Set<string>();
  private liveTelemetry = new Map<string, LiveSourceTelemetry>();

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

  getActiveSourceIds(): Set<string> {
    const ids = new Set<string>(this.liveTelemetry.keys());
    for (const id of this.ytdlp.getActiveDownloadIds()) ids.add(id);
    return ids;
  }

  /**
   * Merges high-frequency live download telemetry (downloaded MB, total MB, speed, ETA, exact phase)
   * onto SQLite source rows without hammering disk writes on every chunk.
   */
  enrichSourcesWithTelemetry(sources: SourceVideo[]): SourceVideo[] {
    return sources.map((src) => {
      const live = this.liveTelemetry.get(src.id);
      let fileSizeBytes = src.fileSizeBytes ?? 0;
      if (!fileSizeBytes && src.localVideoPath && src.status === 'ready') {
        try {
          if (fs.existsSync(src.localVideoPath)) fileSizeBytes = fs.statSync(src.localVideoPath).size;
        } catch {
          /* ignore */
        }
      }
      if (!live) return { ...src, fileSizeBytes };
      return {
        ...src,
        phase: live.phase,
        phaseLabel: live.phaseLabel,
        progress: live.progress,
        downloadedBytes: live.downloadedBytes,
        totalBytes: live.totalBytes,
        speedBytesPerSec: live.speedBytesPerSec,
        etaSec: live.etaSec,
        fileSizeBytes: fileSizeBytes || live.totalBytes,
      };
    });
  }

  cancelSource(sourceId: string): boolean {
    const killed = this.ytdlp.cancelDownload(sourceId);
    this.liveTelemetry.delete(sourceId);
    const existing = this.db.getSource(sourceId);
    if (existing && (existing.status === 'downloading' || existing.status === 'analyzing' || existing.status === 'queued')) {
      this.db.updateSource(sourceId, {
        status: 'error',
        phase: 'error',
        phaseLabel: 'Cancelled',
        errorMessage: 'Download cancelled by user. Click Retry to download again.',
      });
      this.emit({ type: 'source_update', id: sourceId, timestamp: new Date().toISOString() });
    }
    return killed;
  }

  async ingestUrl(params: {
    url: string;
    autoMode?: boolean;
    framingMode?: FramingMode;
    captionStyle?: CaptionStyle;
    minViralScore?: number;
    maxClips?: number;
    targetAccountIds?: string[];
    fromWatchlist?: boolean;
  }): Promise<SourceVideo> {
    const settings = this.db.getSettings(this.defaultOutputDir);
    const cleanUrl = params.url.trim();
    if (!cleanUrl) throw new Error('Please paste a valid YouTube or Twitch URL.');

    const initial = this.db.createSource({
      url: cleanUrl,
      platform: this.ytdlp.detectPlatform(cleanUrl),
      title: 'Finding video...',
      channelName: '',
      channelUrl: '',
      durationSec: 0,
      thumbnailUrl: '',
      localVideoPath: null,
      transcriptPath: null,
      status: 'downloading',
      phase: 'finding_video',
      phaseLabel: 'Finding Video & Formats',
      progress: 2,
      fileSizeBytes: 0,
      errorMessage: null,
      autoMode: Boolean(params.autoMode),
    });

    this.liveTelemetry.set(initial.id, {
      phase: 'finding_video',
      phaseLabel: 'Finding Video & Formats',
      progress: 2,
      downloadedBytes: 0,
      totalBytes: 0,
      speedBytesPerSec: 0,
      etaSec: null,
    });

    this.emit({ type: 'source_update', id: initial.id, progress: 2, timestamp: new Date().toISOString() });

    void this.runUrlPipeline(initial.id, params, settings.defaultFraming, settings.defaultCaptionStyle);
    return this.enrichSourcesWithTelemetry([initial])[0];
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
      fromWatchlist?: boolean;
    },
    fallbackFraming: FramingMode,
    fallbackCaption: CaptionStyle,
  ): Promise<void> {
    try {
      const rootDir = this.getOutputRoot();
      const settings = this.db.getSettings(this.defaultOutputDir);
      this.log(`Finding video via yt-dlp: ${params.url}`, 'info', sourceId);
      let lastEmitTs = 0;
      let lastDbPhase: SourcePhase = 'finding_video';

      const downloaded = await this.ytdlp.downloadSource(
        params.url,
        sourceId,
        rootDir,
        (info) => {
          const mappedPct = Math.round(2 + info.pct * 0.66); // 2%..68% covers download+merge+captions
          const now = Date.now();
          this.liveTelemetry.set(sourceId, {
            phase: info.phase,
            phaseLabel: info.phaseLabel,
            progress: mappedPct,
            downloadedBytes: info.downloadedBytes,
            totalBytes: info.totalBytes,
            speedBytesPerSec: info.speedBytesPerSec,
            etaSec: info.etaSec,
          });

          const phaseChanged = info.phase !== lastDbPhase;
          if (phaseChanged || now - lastEmitTs >= 350 || mappedPct >= 68) {
            lastEmitTs = now;
            if (phaseChanged) {
              lastDbPhase = info.phase;
              this.db.updateSource(sourceId, {
                phase: info.phase,
                phaseLabel: info.phaseLabel,
                progress: mappedPct,
              });
            }
            this.emit({ type: 'source_update', id: sourceId, progress: mappedPct, timestamp: new Date().toISOString() });
          }
        },
        (msg, lvl) => this.log(msg, lvl ?? 'info', sourceId),
        (meta) => {
          const prev = this.liveTelemetry.get(sourceId);
          this.db.updateSource(sourceId, {
            platform: meta.platform,
            title: meta.title,
            channelName: meta.channelName,
            channelUrl: meta.channelUrl,
            durationSec: meta.durationSec,
            thumbnailUrl: meta.thumbnailUrl,
            status: 'downloading',
            phase: prev?.phase ?? 'finding_video',
            phaseLabel: prev?.phaseLabel ?? 'Starting Download',
            progress: Math.max(5, prev?.progress ?? 5),
          });
          this.emit({ type: 'source_update', id: sourceId, progress: Math.max(5, prev?.progress ?? 5), timestamp: new Date().toISOString() });
          this.log(`Found "${meta.title}" — starting download...`, 'info', sourceId);
        },
      );

      // Source may have been deleted while downloading
      if (!this.db.getSource(sourceId)) {
        this.liveTelemetry.delete(sourceId);
        return;
      }

      this.liveTelemetry.set(sourceId, {
        phase: 'analyzing',
        phaseLabel: 'Detecting Viral Moments',
        progress: 72,
        downloadedBytes: downloaded.fileSizeBytes,
        totalBytes: downloaded.fileSizeBytes,
        speedBytesPerSec: 0,
        etaSec: null,
      });

      this.db.updateSource(sourceId, {
        ...(downloaded.meta
          ? {
              platform: downloaded.meta.platform,
              title: downloaded.meta.title,
              channelName: downloaded.meta.channelName,
              channelUrl: downloaded.meta.channelUrl,
              durationSec: downloaded.meta.durationSec,
              thumbnailUrl: downloaded.meta.thumbnailUrl,
            }
          : {}),
        localVideoPath: downloaded.videoPath,
        transcriptPath: downloaded.transcriptPath,
        fileSizeBytes: downloaded.fileSizeBytes,
        status: 'analyzing',
        phase: 'analyzing',
        phaseLabel: 'Detecting Viral Moments',
        progress: 72,
      });
      this.emit({ type: 'source_update', id: sourceId, progress: 72, timestamp: new Date().toISOString() });

      await this.analyzeAndSaveClips(sourceId, {
        autoMode: Boolean(params.autoMode),
        framingMode: params.framingMode ?? fallbackFraming,
        captionStyle: params.captionStyle ?? fallbackCaption,
        minViralScore: params.minViralScore ?? settings.autopilotMinViralScore ?? 65,
        maxClips: params.maxClips,
        targetAccountIds: params.targetAccountIds,
        fallbackToTopClipIfNoneQualify: !params.fromWatchlist,
      });
    } catch (err: any) {
      this.liveTelemetry.delete(sourceId);
      if (!this.db.getSource(sourceId)) return;
      const rawMsg = String(err?.message || 'Failed to ingest video');
      const shortLog = rawMsg.length > 220 ? `${rawMsg.slice(0, 217)}...` : rawMsg;
      this.db.updateSource(sourceId, {
        status: 'error',
        phase: 'error',
        phaseLabel: /cancelled by user/i.test(rawMsg) ? 'Cancelled' : 'Failed',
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

    this.liveTelemetry.set(sourceId, {
      phase: 'finding_video',
      phaseLabel: 'Finding Video & Formats',
      progress: 2,
      downloadedBytes: 0,
      totalBytes: 0,
      speedBytesPerSec: 0,
      etaSec: null,
    });

    const reset = this.db.updateSource(sourceId, {
      status: 'downloading',
      phase: 'finding_video',
      phaseLabel: 'Finding Video & Formats',
      progress: 2,
      errorMessage: null,
    })!;
    this.emit({ type: 'source_update', id: sourceId, progress: 2, timestamp: new Date().toISOString() });

    void this.runUrlPipeline(
      sourceId,
      {
        url: source.url,
        autoMode: source.autoMode,
        framingMode: settings.defaultFraming,
        captionStyle: settings.defaultCaptionStyle,
        minViralScore: settings.autopilotMinViralScore ?? 65,
      },
      settings.defaultFraming,
      settings.defaultCaptionStyle,
    );
    return this.enrichSourcesWithTelemetry([reset])[0];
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
      phase: 'analyzing',
      phaseLabel: 'Detecting Viral Moments',
      progress: 50,
      fileSizeBytes: meta.fileSizeBytes,
      errorMessage: null,
      autoMode,
    });

    this.liveTelemetry.set(source.id, {
      phase: 'analyzing',
      phaseLabel: 'Detecting Viral Moments',
      progress: 50,
      downloadedBytes: meta.fileSizeBytes,
      totalBytes: meta.fileSizeBytes,
      speedBytesPerSec: 0,
      etaSec: null,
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
      minViralScore: settings.autopilotMinViralScore ?? 65,
      fallbackToTopClipIfNoneQualify: true,
    });

    return this.enrichSourcesWithTelemetry([this.db.getSource(source.id)!])[0];
  }

  async reanalyzeSource(sourceId: string): Promise<ClipItem[]> {
    const source = this.db.getSource(sourceId);
    if (!source || !source.localVideoPath) {
      throw new Error('Source video file not found locally.');
    }
    for (const old of this.db.listClips(sourceId)) {
      if (old.status === 'detected' || old.status === 'error') {
        this.db.deleteClip(old.id);
      }
    }
    this.liveTelemetry.set(sourceId, {
      phase: 'analyzing',
      phaseLabel: 'Re-Detecting Viral Moments',
      progress: 65,
      downloadedBytes: source.fileSizeBytes ?? 0,
      totalBytes: source.fileSizeBytes ?? 0,
      speedBytesPerSec: 0,
      etaSec: null,
    });
    this.db.updateSource(sourceId, {
      status: 'analyzing',
      phase: 'analyzing',
      phaseLabel: 'Re-Detecting Viral Moments',
      progress: 65,
      errorMessage: null,
    });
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
      fallbackToTopClipIfNoneQualify?: boolean;
    },
  ): Promise<ClipItem[]> {
    const source = this.db.getSource(sourceId);
    if (!source || !source.localVideoPath) {
      this.liveTelemetry.delete(sourceId);
      return [];
    }

    try {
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

      this.log(`Found ${createdClips.length} viral clip candidates for "${source.title}".`, 'success', sourceId);
      this.emit({ type: 'clip_update', id: sourceId, timestamp: new Date().toISOString() });

      // Full Autopilot Mode: keep active progress visible while rendering & scheduling qualifying clips!
      if (opts.autoMode && createdClips.length > 0) {
        const sortedByScore = [...createdClips].sort((a, b) => b.viralScore - a.viralScore);
        let qualifying = sortedByScore.filter((c) => c.viralScore >= opts.minViralScore);

        if (qualifying.length === 0 && opts.fallbackToTopClipIfNoneQualify) {
          qualifying = sortedByScore.slice(0, Math.min(2, sortedByScore.length));
          this.log(
            `No clip hit score ${opts.minViralScore} (highest was ${sortedByScore[0].viralScore}) — Autopilot auto-selected top ${qualifying.length} clip(s).`,
            'info',
            sourceId,
          );
        } else if (qualifying.length === 0) {
          this.log(
            `Autopilot kept ${createdClips.length} draft clip(s) in Clip Studio (none met Watchlist min score ${opts.minViralScore}; highest was ${sortedByScore[0].viralScore}).`,
            'warn',
            sourceId,
          );
        }

        // Resolve target accounts: explicit targets first, else auto-publishable OAuth/Postiz accounts, else all connected accounts
        const allAccounts = this.db.listAccounts();
        const autoCapable = allAccounts.filter(
          (a) => a.connectionType === 'oauth_direct' || a.connectionType === 'postiz_bridge',
        );
        const targets =
          opts.targetAccountIds && opts.targetAccountIds.length > 0
            ? opts.targetAccountIds.filter((id) => allAccounts.some((a) => a.id === id))
            : (autoCapable.length > 0 ? autoCapable : allAccounts).map((a) => a.id);

        let renderedOk = 0;
        let scheduledOk = 0;
        for (let i = 0; i < qualifying.length; i++) {
          const clip = qualifying[i];
          const phaseLabel = `Auto-Rendering Clip ${i + 1}/${qualifying.length}`;
          const pct = Math.min(98, Math.round(78 + (i / Math.max(1, qualifying.length)) * 20));
          this.liveTelemetry.set(sourceId, {
            phase: 'auto_rendering',
            phaseLabel,
            progress: pct,
            downloadedBytes: source.fileSizeBytes ?? 0,
            totalBytes: source.fileSizeBytes ?? 0,
            speedBytesPerSec: 0,
            etaSec: null,
          });
          this.db.updateSource(sourceId, {
            status: 'analyzing',
            phase: 'auto_rendering',
            phaseLabel,
            progress: pct,
          });
          this.emit({ type: 'source_update', id: sourceId, progress: pct, timestamp: new Date().toISOString() });

          try {
            const rendered = await this.renderClip(clip.id);
            renderedOk++;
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
                scheduledOk++;
              }
              this.emit({ type: 'post_update', id: rendered.id, timestamp: new Date().toISOString() });
            }
          } catch (err: any) {
            this.log(`Autopilot render failed for "${clip.title}": ${err.message}`, 'error', clip.id);
          }
        }

        if (renderedOk > 0) {
          this.log(
            scheduledOk > 0
              ? `Autopilot rendered ${renderedOk} clip(s) and queued ${scheduledOk} scheduled post(s).`
              : `Autopilot rendered ${renderedOk} clip(s) ready in Clip Studio (connect an account to auto-schedule).`,
            'success',
            sourceId,
          );
        }
      }

      this.liveTelemetry.delete(sourceId);
      this.db.updateSource(sourceId, {
        status: 'ready',
        phase: 'ready',
        phaseLabel: 'Ready',
        progress: 100,
        errorMessage: null,
      });
      this.emit({ type: 'source_update', id: sourceId, progress: 100, timestamp: new Date().toISOString() });
      this.emit({ type: 'clip_update', id: sourceId, timestamp: new Date().toISOString() });

      return createdClips;
    } catch (err: any) {
      this.liveTelemetry.delete(sourceId);
      const msg = String(err?.message || 'Clip analysis failed');
      this.db.updateSource(sourceId, {
        status: 'error',
        phase: 'error',
        phaseLabel: 'Detection Failed',
        errorMessage: msg,
      });
      this.log(`Clip detection failed for "${source.title}": ${msg}`, 'error', sourceId);
      this.emit({ type: 'source_update', id: sourceId, timestamp: new Date().toISOString() });
      return [];
    }
  }

  async createManualClip(input: {
    sourceId: string;
    startSec: number;
    endSec: number;
    title?: string;
    framingMode?: FramingMode;
    captionStyle?: CaptionStyle;
  }): Promise<ClipItem> {
    const source = this.db.getSource(input.sourceId);
    if (!source || !source.localVideoPath || !fs.existsSync(source.localVideoPath)) {
      throw new Error('Selected source video file could not be found on disk.');
    }

    const settings = this.db.getSettings(this.defaultOutputDir);
    const maxDur = source.durationSec > 0 ? source.durationSec : Math.max(input.endSec, 60);
    const startSec = Number(Math.max(0, Math.min(maxDur - 2, Number(input.startSec) || 0)).toFixed(2));
    const endSec = Number(Math.max(startSec + 2, Math.min(maxDur, Number(input.endSec) || startSec + 30)).toFixed(2));
    const durationSec = Math.max(2, Number((endSec - startSec).toFixed(2)));

    const allCues = source.transcriptPath ? parseSubtitleFile(source.transcriptPath) : [];
    const sliceCues = allCues.filter((c) => c.end > startSec && c.start < endSec);
    const excerpt = sliceCues.map((c) => c.text).join(' ').replace(/\s+/g, ' ').trim();

    const cleanTitle = (input.title || '').trim() || `${source.title.slice(0, 52)} (${Math.round(startSec)}s–${Math.round(endSec)}s)`;
    const captionText = excerpt
      ? `${cleanTitle}\n\n"${excerpt.slice(0, 150)}${excerpt.length > 150 ? '...' : ''}"`
      : `${cleanTitle}\n\nCustom cut from "${source.title}".`;

    const rootDir = this.getOutputRoot();
    const thumbAt = startSec + Math.max(0.4, durationSec * 0.35);
    const thumbDest = path.join(rootDir, 'clips', `manual-${source.id.slice(0, 8)}-${Date.now().toString(36)}.jpg`);
    const extractedThumb = await this.renderer.extractSourceThumbnail(source.localVideoPath, thumbDest, thumbAt);

    const clip = this.db.createClip({
      sourceId: source.id,
      title: cleanTitle,
      captionText,
      hashtags: '#shorts #clips #viral #fyp',
      startSec,
      endSec,
      durationSec,
      viralScore: 86,
      scoreBreakdown: { hook: 86, energy: 85, pacing: 87, quotability: 85 },
      reason: 'Custom manual cut created in Clip Studio',
      engineUsed: 'manual_cut',
      framingMode: input.framingMode ?? settings.defaultFraming,
      cropOffsetX: 0,
      captionStyle: input.captionStyle ?? settings.defaultCaptionStyle,
      transcriptExcerpt: excerpt || `Manual cut from ${Math.round(startSec)}s to ${Math.round(endSec)}s.`,
      cues: sliceCues,
      outputPath: null,
      thumbnailPath: extractedThumb,
      status: 'detected',
      renderProgress: 0,
      errorMessage: null,
    });

    this.log(`Created manual cut "${clip.title}" (${Math.round(durationSec)}s).`, 'success', clip.id);
    this.emit({ type: 'clip_update', id: clip.id, timestamp: new Date().toISOString() });
    return clip;
  }

  duplicateClip(clipId: string): ClipItem {
    const orig = this.db.getClip(clipId);
    if (!orig) throw new Error('Clip not found.');
    const baseTitle = orig.title.replace(/\s*\(Variant [A-Z0-9]+\)$/i, '').trim();
    const copy = this.db.createClip({
      sourceId: orig.sourceId,
      title: `${baseTitle} (Variant B)`.slice(0, 96),
      captionText: orig.captionText,
      hashtags: orig.hashtags,
      startSec: orig.startSec,
      endSec: orig.endSec,
      durationSec: orig.durationSec,
      viralScore: orig.viralScore,
      scoreBreakdown: { ...orig.scoreBreakdown },
      reason: `A/B Variant duplicated from "${orig.title}"`,
      engineUsed: orig.engineUsed,
      framingMode: orig.framingMode,
      cropOffsetX: orig.cropOffsetX,
      captionStyle: orig.captionStyle,
      transcriptExcerpt: orig.transcriptExcerpt,
      cues: [...orig.cues],
      outputPath: null,
      thumbnailPath: orig.thumbnailPath,
      status: 'detected',
      renderProgress: 0,
      errorMessage: null,
    });
    this.log(`Duplicated "${orig.title}" as A/B variant.`, 'info', copy.id);
    this.emit({ type: 'clip_update', id: copy.id, timestamp: new Date().toISOString() });
    return copy;
  }

  async captureClipThumbnail(clipId: string, atSec: number): Promise<ClipItem> {
    const clip = this.db.getClip(clipId);
    if (!clip) throw new Error('Clip not found.');
    const source = this.db.getSource(clip.sourceId);

    const hasRendered = Boolean(clip.outputPath && fs.existsSync(clip.outputPath));
    const videoFile = hasRendered ? clip.outputPath! : source?.localVideoPath;
    if (!videoFile || !fs.existsSync(videoFile)) {
      throw new Error('No local video file available to capture a frame from.');
    }

    const rootDir = this.getOutputRoot();
    const thumbPath = path.join(rootDir, 'clips', `frame-${clip.id.slice(0, 6)}-${Date.now().toString(36)}.jpg`);
    const safeAt = Math.max(0.1, Number.isFinite(atSec) ? atSec : 0.5);
    const extracted = await this.renderer.extractSourceThumbnail(videoFile, thumbPath, safeAt);
    if (!extracted) {
      throw new Error('Could not extract a frame thumbnail at that timestamp.');
    }

    const updated = this.db.updateClip(clipId, { thumbnailPath: extracted })!;
    this.log(`Captured custom cover frame for "${clip.title}" at ${safeAt.toFixed(1)}s.`, 'success', clipId);
    this.emit({ type: 'clip_update', id: clipId, timestamp: new Date().toISOString() });
    return updated;
  }

  async renderClip(clipId: string): Promise<ClipItem> {
    if (this.renderingClips.has(clipId)) {
      throw new Error('This clip is already rendering.');
    }
    const clip = this.db.getClip(clipId);
    if (!clip) throw new Error('Clip not found.');
    const source = this.db.getSource(clip.sourceId);
    if (!source || !source.localVideoPath || !fs.existsSync(source.localVideoPath)) {
      throw new Error('Original source video file is missing.');
    }

    this.renderingClips.add(clipId);
    this.db.updateClip(clipId, { status: 'rendering', renderProgress: 5, errorMessage: null });
    this.emit({ type: 'clip_update', id: clipId, progress: 5, timestamp: new Date().toISOString() });

    try {
      const rootDir = this.getOutputRoot();
      let lastPct = 5;
      let lastEmitTs = 0;
      const result = await this.renderer.renderClip(source.localVideoPath, clip, rootDir, (pct) => {
        const now = Date.now();
        if (pct !== lastPct && (now - lastEmitTs >= 200 || pct >= 99)) {
          lastPct = pct;
          lastEmitTs = now;
          this.db.updateClip(clipId, { renderProgress: pct });
          this.emit({ type: 'clip_update', id: clipId, progress: pct, timestamp: new Date().toISOString() });
        }
      });

      const updated = this.db.updateClip(clipId, {
        outputPath: result.outputPath,
        thumbnailPath: result.thumbnailPath ?? clip.thumbnailPath,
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
    } finally {
      this.renderingClips.delete(clipId);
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
