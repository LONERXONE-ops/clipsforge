import fs from 'node:fs';
import path from 'node:path';
import { spawn, execFile, type ChildProcess } from 'node:child_process';
import { promisify } from 'node:util';
import type { BinaryManager } from './binaries';
import { fetchPublicChannelProfile, type ConnectablePlatform } from './profileFetcher';
import type { SourcePhase, SourcePlatform } from '../../src/types/cliforge';

const execFileAsync = promisify(execFile);

export interface ProbedVideoMeta {
  url: string;
  platform: SourcePlatform;
  title: string;
  channelName: string;
  channelUrl: string;
  durationSec: number;
  thumbnailUrl: string;
  videoId: string;
}

export interface ChannelFeedItem {
  id: string;
  title: string;
  url: string;
  durationSec: number;
}

export interface DownloadProgressInfo {
  pct: number;
  phase: SourcePhase;
  phaseLabel: string;
  downloadedBytes: number;
  totalBytes: number;
  speedBytesPerSec: number;
  etaSec: number | null;
}

export interface PublicChannelStatsResult {
  displayName: string;
  handle: string;
  avatarUrl: string;
  channelUrl: string;
  channelId: string | null;
  verified: boolean;
  profileStatsVerified: boolean;
  followers: number;
  totalViews: number;
  videoCount: number;
  recentVideos: Array<{
    id: string;
    title: string;
    thumbnailUrl: string;
    postUrl: string;
    contentType: 'short' | 'video' | 'post';
    durationSec: number;
    views: number;
    likes: number;
    publishedAt: string;
  }>;
}

function extractReadableYtDlpError(stderr: string, code: number | null): string {
  const lines = stderr
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const errorLines = lines.filter((l) => /^ERROR:/i.test(l));
  if (errorLines.length > 0) {
    return errorLines[errorLines.length - 1];
  }
  const nonWarning = lines.filter((l) => !/^WARNING:/i.test(l));
  if (nonWarning.length > 0) {
    return nonWarning[nonWarning.length - 1];
  }
  return `yt-dlp exited with code ${code ?? 1}: ${stderr.slice(-300).trim()}`;
}

function parseHumanSizeToBytes(raw: string | undefined): number {
  if (!raw) return 0;
  const m = raw.trim().match(/^~?\s*(\d+(?:\.\d+)?)\s*(B|KiB|MiB|GiB|KB|MB|GB)/i);
  if (!m) return 0;
  const val = Number(m[1]);
  if (!Number.isFinite(val)) return 0;
  const unit = m[2].toLowerCase();
  if (unit === 'b') return Math.round(val);
  if (unit === 'kib' || unit === 'kb') return Math.round(val * 1024);
  if (unit === 'mib' || unit === 'mb') return Math.round(val * 1024 * 1024);
  if (unit === 'gib' || unit === 'gb') return Math.round(val * 1024 * 1024 * 1024);
  return 0;
}

function parseNumOrZero(raw: string | undefined): number {
  if (!raw) return 0;
  const s = raw.trim();
  if (!s || s === 'NA' || s === 'None') return 0;
  const n = Number(s);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function killProcessTree(child: ChildProcess): void {
  try {
    if (process.platform === 'win32' && child.pid) {
      spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true });
    } else {
      child.kill('SIGTERM');
    }
  } catch {
    try {
      child.kill();
    } catch {
      /* ignore */
    }
  }
}

export class YtDlpService {
  private activeDownloads = new Map<string, ChildProcess>();
  private cancelledIds = new Set<string>();

  constructor(private binaries: BinaryManager) {}

  cancelDownload(sourceId: string): boolean {
    this.cancelledIds.add(sourceId);
    const child = this.activeDownloads.get(sourceId);
    if (!child) return false;
    killProcessTree(child);
    this.activeDownloads.delete(sourceId);
    return true;
  }

  isDownloading(sourceId: string): boolean {
    return this.activeDownloads.has(sourceId);
  }

  getActiveDownloadIds(): Set<string> {
    return new Set(this.activeDownloads.keys());
  }

  private async ensureBinary(): Promise<string> {
    const existing = await this.binaries.resolveYtDlpPath();
    if (existing) return existing;
    const res = await this.binaries.installOrUpdateYtDlp();
    return res.path;
  }

  private async getBaseArgs(): Promise<string[]> {
    const jsArgs = await this.binaries.resolveYtDlpJsRuntimeArgs();
    const ffmpegDir = path.dirname(this.binaries.getFfmpegPath());
    const args = ['--force-ipv4', '--socket-timeout', '20', ...jsArgs];
    if (ffmpegDir && fs.existsSync(ffmpegDir)) {
      args.push('--ffmpeg-location', ffmpegDir);
    }
    return args;
  }

  detectPlatform(url: string): SourcePlatform {
    const lower = url.toLowerCase();
    if (lower.includes('twitch.tv')) return 'twitch';
    if (lower.includes('youtube.com') || lower.includes('youtu.be')) return 'youtube';
    return 'local';
  }

  async probeUrl(url: string): Promise<ProbedVideoMeta> {
    const bin = await this.ensureBinary();
    const baseArgs = await this.getBaseArgs();
    try {
      const { stdout } = await execFileAsync(
        bin,
        [...baseArgs, '--dump-single-json', '--no-download', '--no-playlist', '--no-warnings', url],
        { timeout: 120_000, maxBuffer: 25 * 1024 * 1024, windowsHide: true },
      );

      const data = JSON.parse(stdout);
      return {
        url,
        platform: this.detectPlatform(url),
        title: data.title || 'Untitled Video',
        channelName: data.channel || data.uploader || 'Unknown Creator',
        channelUrl: data.channel_url || data.uploader_url || '',
        durationSec: Number(data.duration ?? 0),
        thumbnailUrl: data.thumbnail || '',
        videoId: data.id || String(Date.now()),
      };
    } catch (err: any) {
      if (err?.killed || err?.signal === 'SIGTERM' || /timed out/i.test(String(err?.message || ''))) {
        throw new Error('Video info request timed out after 120s. Check your internet connection and click Retry.');
      }
      const stderr = String(err?.stderr || '').trim();
      if (stderr) {
        throw new Error(extractReadableYtDlpError(stderr, err?.code ?? 1));
      }
      throw new Error(`yt-dlp could not fetch metadata for this URL (exit code ${err?.code ?? 1}).`);
    }
  }

  async probeLocalFile(filePath: string): Promise<ProbedVideoMeta & { fileSizeBytes: number }> {
    const ffprobe = this.binaries.getFfprobePath();
    let durationSec = 0;
    let fileSizeBytes = 0;
    try {
      fileSizeBytes = fs.statSync(filePath).size;
    } catch {
      fileSizeBytes = 0;
    }
    try {
      const { stdout } = await execFileAsync(
        ffprobe,
        ['-v', 'quiet', '-print_format', 'json', '-show_format', filePath],
        { timeout: 15_000, windowsHide: true },
      );
      const parsed = JSON.parse(stdout);
      durationSec = Number(parsed?.format?.duration ?? 0);
    } catch {
      durationSec = 0;
    }

    return {
      url: filePath,
      platform: 'local',
      title: path.basename(filePath, path.extname(filePath)),
      channelName: 'Local Import',
      channelUrl: '',
      durationSec,
      thumbnailUrl: '',
      videoId: path.basename(filePath),
      fileSizeBytes,
    };
  }

  /**
   * Downloads video + extracts metadata in ONE single yt-dlp launch with structured machine-readable
   * byte/speed/ETA/phase telemetry, then fetches English captions best-effort in Phase 2.
   */
  async downloadSource(
    url: string,
    sourceId: string,
    workspaceDir: string,
    onProgress?: (info: DownloadProgressInfo) => void,
    onLog?: (message: string, level?: 'info' | 'warn' | 'success') => void,
    onMeta?: (meta: ProbedVideoMeta) => void,
  ): Promise<{ videoPath: string; transcriptPath: string | null; meta: ProbedVideoMeta | null; fileSizeBytes: number }> {
    this.cancelledIds.delete(sourceId);
    const bin = await this.ensureBinary();
    const baseArgs = await this.getBaseArgs();
    const targetDir = path.join(workspaceDir, 'sources', sourceId);
    fs.mkdirSync(targetDir, { recursive: true });

    // Clean any stale partial/unmerged source fragments from an interrupted previous attempt
    try {
      for (const f of fs.readdirSync(targetDir)) {
        if (/^source\./i.test(f)) {
          fs.unlinkSync(path.join(targetDir, f));
        }
      }
    } catch {
      /* ignore cleanup errors */
    }

    onProgress?.({
      pct: 2,
      phase: 'finding_video',
      phaseLabel: 'Finding Video & Formats',
      downloadedBytes: 0,
      totalBytes: 0,
      speedBytesPerSec: 0,
      etaSec: null,
    });

    const outTemplate = path.join(targetDir, 'source.%(ext)s');
    const videoArgs = [
      ...baseArgs,
      '--no-playlist',
      '--no-simulate',
      '--write-info-json',
      '--print',
      'before_dl:CLIFORGE_META:%(id)s\t%(duration)s\t%(channel)s\t%(uploader)s\t%(channel_url)s\t%(thumbnail)s\t%(title)s',
      '--progress-template',
      'download:CLIFORGE_DL:%(progress.downloaded_bytes)s\t%(progress.total_bytes)s\t%(progress.total_bytes_estimate)s\t%(progress.speed)s\t%(progress.eta)s\t%(info.vcodec)s\t%(info.acodec)s',
      '--newline',
      '--progress',
      '--retries',
      '3',
      '--fragment-retries',
      '3',
      '-f',
      'bestvideo[ext=mp4][height<=1080]+bestaudio[ext=m4a]/bestvideo[height<=1080]+bestaudio/best[ext=mp4][height<=1080]/best',
      '--merge-output-format',
      'mp4',
      '-o',
      outTemplate,
      url,
    ];

    const metaState: { value: ProbedVideoMeta | null } = { value: null };
    const platform = this.detectPlatform(url);
    const cleanField = (val: string | undefined): string => {
      const s = (val ?? '').trim();
      return !s || s === 'NA' || s === 'None' ? '' : s;
    };

    let lastDownloadedBytes = 0;
    let lastTotalBytes = 0;
    let lastPct = 2;
    let streamCount = 0;
    let currentPhase: SourcePhase = 'finding_video';

    // Phase 1: Single-pass metadata + video/audio download + muxing
    await new Promise<void>((resolve, reject) => {
      const child = spawn(bin, videoArgs, { windowsHide: true });
      this.activeDownloads.set(sourceId, child);
      let stderr = '';
      let stdoutBuf = '';

      const handleLine = (rawLine: string) => {
        const line = rawLine.trim();
        if (!line) return;

        if (line.startsWith('CLIFORGE_META:')) {
          const parts = line.slice('CLIFORGE_META:'.length).split('\t');
          const vidId = cleanField(parts[0]) || String(Date.now());
          const durNum = Number(cleanField(parts[1])) || 0;
          const channel = cleanField(parts[2]) || cleanField(parts[3]) || 'Unknown Creator';
          const channelUrl = cleanField(parts[4]);
          const thumb = cleanField(parts[5]);
          const title = cleanField(parts.slice(6).join(' ')) || 'Untitled Video';
          metaState.value = {
            url,
            platform,
            title,
            channelName: channel,
            channelUrl,
            durationSec: durNum,
            thumbnailUrl: thumb,
            videoId: vidId,
          };
          onMeta?.(metaState.value);
          onProgress?.({
            pct: Math.max(lastPct, 5),
            phase: 'finding_video',
            phaseLabel: 'Video Found • Preparing Download',
            downloadedBytes: 0,
            totalBytes: 0,
            speedBytesPerSec: 0,
            etaSec: null,
          });
          return;
        }

        if (line.startsWith('CLIFORGE_DL:')) {
          const parts = line.slice('CLIFORGE_DL:'.length).split('\t');
          const dlBytes = parseNumOrZero(parts[0]);
          const exactTotal = parseNumOrZero(parts[1]);
          const estTotal = parseNumOrZero(parts[2]);
          const totalBytes = exactTotal || estTotal;
          const speed = parseNumOrZero(parts[3]);
          const etaRaw = parseNumOrZero(parts[4]);
          const vcodec = cleanField(parts[5]).toLowerCase();
          const acodec = cleanField(parts[6]).toLowerCase();

          const isAudioOnly = (!vcodec || vcodec === 'none') && Boolean(acodec && acodec !== 'none');
          const phase: SourcePhase = isAudioOnly ? 'downloading_audio' : 'downloading_video';
          const phaseLabel = isAudioOnly ? 'Downloading Audio Track' : 'Downloading Video';
          currentPhase = phase;

          const streamPct = totalBytes > 0 ? Math.min(100, (dlBytes / totalBytes) * 100) : lastPct;
          // Video stream spans 5..82%, Audio stream spans 82..92%
          const mappedPct = isAudioOnly
            ? Math.min(92, Math.max(lastPct, 82 + streamPct * 0.1))
            : Math.min(82, Math.max(5, 5 + streamPct * 0.77));

          lastDownloadedBytes = dlBytes;
          lastTotalBytes = totalBytes;
          lastPct = mappedPct;

          onProgress?.({
            pct: Math.round(mappedPct),
            phase,
            phaseLabel,
            downloadedBytes: Math.round(dlBytes),
            totalBytes: Math.round(totalBytes),
            speedBytesPerSec: Math.round(speed),
            etaSec: etaRaw > 0 ? Math.round(etaRaw) : null,
          });
          return;
        }

        if (/^\[(?:youtube|twitch|generic|info)\]/i.test(line) && currentPhase === 'finding_video') {
          const isFormats = /Downloading (?:webpage|tv|ios|android|m3u8|player|API)/i.test(line);
          onProgress?.({
            pct: Math.max(lastPct, isFormats ? 4 : 3),
            phase: 'finding_video',
            phaseLabel: isFormats ? 'Resolving Video Streams' : 'Finding Video',
            downloadedBytes: 0,
            totalBytes: 0,
            speedBytesPerSec: 0,
            etaSec: null,
          });
          return;
        }

        if (/^\[download\]\s+Destination:/i.test(line)) {
          streamCount++;
          const isAudioDest = /\.m4a$|\.webm$|\.opus$|\.f140\./i.test(line) && streamCount > 1;
          currentPhase = isAudioDest ? 'downloading_audio' : 'downloading_video';
          onProgress?.({
            pct: Math.max(lastPct, isAudioDest ? 82 : 6),
            phase: currentPhase,
            phaseLabel: isAudioDest ? 'Downloading Audio Track' : 'Downloading Video',
            downloadedBytes: 0,
            totalBytes: 0,
            speedBytesPerSec: 0,
            etaSec: null,
          });
          return;
        }

        // Fallback parser for standard [download] progress lines if template didn't fire
        const dlMatch = line.match(
          /\[download\]\s+(\d+(?:\.\d+)?)%\s+of\s+(~?\s*\d+(?:\.\d+)?\s*(?:B|KiB|MiB|GiB|KB|MB|GB))(?:\s+at\s+(\d+(?:\.\d+)?\s*(?:B|KiB|MiB|GiB|KB|MB|GB))\/s)?/i,
        );
        if (dlMatch) {
          const rawPct = Number(dlMatch[1]);
          const totalBytes = parseHumanSizeToBytes(dlMatch[2]);
          const dlBytes = totalBytes > 0 ? Math.round((rawPct / 100) * totalBytes) : lastDownloadedBytes;
          const speed = parseHumanSizeToBytes(dlMatch[3]);
          const isAudio = currentPhase === 'downloading_audio';
          const mappedPct = isAudio ? Math.min(92, 82 + rawPct * 0.1) : Math.min(82, 5 + rawPct * 0.77);
          lastDownloadedBytes = dlBytes;
          lastTotalBytes = totalBytes;
          lastPct = mappedPct;
          onProgress?.({
            pct: Math.round(mappedPct),
            phase: isAudio ? 'downloading_audio' : 'downloading_video',
            phaseLabel: isAudio ? 'Downloading Audio Track' : 'Downloading Video',
            downloadedBytes: dlBytes,
            totalBytes,
            speedBytesPerSec: speed,
            etaSec: speed > 0 && totalBytes > dlBytes ? Math.round((totalBytes - dlBytes) / speed) : null,
          });
          return;
        }

        if (/\[Merger\]|Merging formats into|\[Fixup/i.test(line)) {
          currentPhase = 'merging';
          onProgress?.({
            pct: 94,
            phase: 'merging',
            phaseLabel: 'Merging Video & Audio',
            downloadedBytes: lastTotalBytes || lastDownloadedBytes,
            totalBytes: lastTotalBytes || lastDownloadedBytes,
            speedBytesPerSec: 0,
            etaSec: null,
          });
        }
      };

      child.stdout.on('data', (chunk: Buffer) => {
        stdoutBuf += chunk.toString('utf8');
        const lines = stdoutBuf.split(/\r?\n/);
        stdoutBuf = lines.pop() ?? '';
        lines.forEach(handleLine);
      });
      child.stderr.on('data', (chunk: Buffer) => {
        const text = chunk.toString('utf8');
        stderr += text;
        text.split(/\r?\n/).forEach(handleLine);
      });

      child.on('error', (err) => {
        this.activeDownloads.delete(sourceId);
        reject(err);
      });
      child.on('close', (code) => {
        this.activeDownloads.delete(sourceId);
        if (stdoutBuf.trim()) handleLine(stdoutBuf);
        if (this.cancelledIds.has(sourceId)) {
          this.cancelledIds.delete(sourceId);
          reject(new Error('Download cancelled by user.'));
          return;
        }
        if (code === 0) resolve();
        else reject(new Error(extractReadableYtDlpError(stderr, code)));
      });
    });

    const filesAfterVideo = fs.readdirSync(targetDir);

    // Enrich metadata from source.info.json if written, then clean up the temp json file
    const infoJsonFile = filesAfterVideo.find((f) => /\.info\.json$/i.test(f));
    if (infoJsonFile) {
      const infoPath = path.join(targetDir, infoJsonFile);
      try {
        const data = JSON.parse(fs.readFileSync(infoPath, 'utf8'));
        const prev = metaState.value;
        const enriched: ProbedVideoMeta = {
          url,
          platform,
          title: data.title || prev?.title || 'Untitled Video',
          channelName: data.channel || data.uploader || prev?.channelName || 'Unknown Creator',
          channelUrl: data.channel_url || data.uploader_url || prev?.channelUrl || '',
          durationSec: Number(data.duration ?? prev?.durationSec ?? 0),
          thumbnailUrl: data.thumbnail || prev?.thumbnailUrl || '',
          videoId: data.id || prev?.videoId || String(Date.now()),
        };
        metaState.value = enriched;
        onMeta?.(enriched);
      } catch {
        /* non-fatal */
      } finally {
        try {
          fs.unlinkSync(infoPath);
        } catch {
          /* ignore */
        }
      }
    }

    const videoFile =
      filesAfterVideo.find((f) => /^source\.(mp4|mkv|webm|mov)$/i.test(f)) ??
      filesAfterVideo.find((f) => /\.(mp4|mkv|webm|mov)$/i.test(f) && !/\.f\d+\./i.test(f)) ??
      filesAfterVideo.find((f) => /\.(mp4|mkv|webm|mov)$/i.test(f));
    if (!videoFile) {
      throw new Error('yt-dlp finished downloading, but no video file was saved to the workspace folder.');
    }

    const videoPath = path.join(targetDir, videoFile);
    let fileSizeBytes = 0;
    try {
      fileSizeBytes = fs.statSync(videoPath).size;
    } catch {
      fileSizeBytes = lastTotalBytes || lastDownloadedBytes;
    }

    // Ensure accurate duration from local ffprobe if metadata didn't include it
    if (!metaState.value || !metaState.value.durationSec) {
      const probedLocal = await this.probeLocalFile(videoPath);
      if (metaState.value) {
        metaState.value = { ...metaState.value, durationSec: probedLocal.durationSec };
      } else {
        metaState.value = {
          ...probedLocal,
          url,
          platform,
        };
      }
      onMeta?.(metaState.value);
    }

    // Phase 2: Best-effort English captions (non-fatal if YouTube returns HTTP 429 or no subs exist)
    onProgress?.({
      pct: 96,
      phase: 'fetching_captions',
      phaseLabel: 'Fetching Captions',
      downloadedBytes: fileSizeBytes,
      totalBytes: fileSizeBytes,
      speedBytesPerSec: 0,
      etaSec: null,
    });
    let subtitleFile: string | null = null;
    try {
      const captionTemplate = path.join(targetDir, 'captions.%(ext)s');
      await execFileAsync(
        bin,
        [
          ...baseArgs,
          '--skip-download',
          '--no-playlist',
          '--ignore-errors',
          '--no-warnings',
          '--write-subs',
          '--write-auto-subs',
          '--sub-langs',
          'en-orig,en',
          '--sub-format',
          'vtt/srt/best',
          '--sleep-requests',
          '1',
          '-o',
          captionTemplate,
          url,
        ],
        { timeout: 45_000, maxBuffer: 10 * 1024 * 1024, windowsHide: true },
      );

      const filesAfterSubs = fs.readdirSync(targetDir);
      subtitleFile =
        filesAfterSubs.find((f) => /\.en-orig\.(vtt|srt|json3)$/i.test(f)) ??
        filesAfterSubs.find((f) => /\.en\.(vtt|srt|json3)$/i.test(f)) ??
        filesAfterSubs.find((f) => /\.(vtt|srt|json3)$/i.test(f)) ??
        null;
    } catch (subErr: any) {
      const subMsg = String(subErr?.stderr || subErr?.message || '');
      if (subMsg.includes('429')) {
        onLog?.(
          'YouTube temporarily rate-limited subtitle downloads (HTTP 429) — video downloaded cleanly; using local audio-energy viral detection.',
          'warn',
        );
      } else {
        onLog?.(
          'No English caption track available — video downloaded cleanly; using local audio-energy viral detection.',
          'info',
        );
      }
      const filesAfterSubs = fs.readdirSync(targetDir);
      subtitleFile = filesAfterSubs.find((f) => /\.(vtt|srt|json3)$/i.test(f)) ?? null;
    }

    onProgress?.({
      pct: 100,
      phase: 'analyzing',
      phaseLabel: 'Download Complete • Detecting Viral Moments',
      downloadedBytes: fileSizeBytes,
      totalBytes: fileSizeBytes,
      speedBytesPerSec: 0,
      etaSec: null,
    });

    return {
      videoPath,
      transcriptPath: subtitleFile ? path.join(targetDir, subtitleFile) : null,
      meta: metaState.value,
      fileSizeBytes,
    };
  }

  async fetchChannelLatestVideos(channelUrl: string, limit = 5): Promise<ChannelFeedItem[]> {
    const bin = await this.ensureBinary();
    const baseArgs = await this.getBaseArgs();
    let normalizedUrl = channelUrl.trim();
    try {
      const parsedUrl = new URL(/^https?:\/\//i.test(normalizedUrl) ? normalizedUrl : `https://${normalizedUrl}`);
      const host = parsedUrl.hostname.toLowerCase();
      if ((host.includes('youtube.com') || host.includes('youtu.be')) && !parsedUrl.pathname.includes('/watch')) {
        const cleanPath = parsedUrl.pathname.replace(/\/+$/, '');
        if (!/\/(videos|shorts|streams|playlists)$/i.test(cleanPath)) {
          parsedUrl.pathname = `${cleanPath}/videos`;
        }
        parsedUrl.search = '';
        normalizedUrl = parsedUrl.toString();
      }
    } catch {
      /* keep original string if URL parsing fails */
    }

    const { stdout } = await execFileAsync(
      bin,
      [...baseArgs, '--flat-playlist', '--dump-single-json', '--playlist-end', String(limit), '--no-warnings', normalizedUrl],
      { timeout: 60_000, maxBuffer: 15 * 1024 * 1024, windowsHide: true },
    );

    const parsed = JSON.parse(stdout);
    const entries: any[] = Array.isArray(parsed.entries) ? parsed.entries : [];
    return entries
      .filter((e) => {
        if (!e || !(e.id || e.url)) return false;
        // Skip upcoming premieres or active livestreams that cannot be clipped yet
        const liveStatus = String(e.live_status || '').toLowerCase();
        if (liveStatus === 'is_upcoming' || liveStatus === 'is_live') return false;
        return true;
      })
      .map((e) => ({
        id: String(e.id || e.url),
        title: String(e.title || 'New Video'),
        url:
          e.webpage_url ||
          e.url ||
          (normalizedUrl.includes('youtube.com') ? `https://www.youtube.com/watch?v=${e.id}` : ''),
        durationSec: Number(e.duration ?? 0),
      }))
      .filter((e) => Boolean(e.url));
  }

  /**
   * Fetches real public channel identity (Name, PFP avatar, canonical @handle, subscribers, total views)
   * PLUS recent uploaded videos/Shorts via yt-dlp — with zero API keys required.
   */
  async fetchPublicChannelStats(platform: ConnectablePlatform, handleOrUrl: string): Promise<PublicChannelStatsResult> {
    const profile = await fetchPublicChannelProfile(platform, handleOrUrl);

    let recentVideos: PublicChannelStatsResult['recentVideos'] = [];
    let ytDlpFollowers = 0;
    let ytDlpDisplayName = '';

    if (platform === 'youtube' || platform === 'tiktok') {
      try {
        const bin = await this.ensureBinary();
        const baseArgs = await this.getBaseArgs();

        const targetUrls =
          platform === 'youtube'
            ? [`${profile.channelUrl.replace(/\/$/, '')}/videos`, `${profile.channelUrl.replace(/\/$/, '')}/shorts`]
            : [profile.channelUrl];

        const seenIds = new Set<string>();
        for (const listUrl of targetUrls) {
          try {
            const { stdout } = await execFileAsync(
              bin,
              [...baseArgs, '--flat-playlist', '--dump-single-json', '--playlist-end', '15', '--no-warnings', listUrl],
              { timeout: 45_000, maxBuffer: 15 * 1024 * 1024, windowsHide: true },
            );
            const parsed = JSON.parse(stdout);
            if (!ytDlpDisplayName && (parsed.channel || parsed.uploader)) {
              ytDlpDisplayName = String(parsed.channel || parsed.uploader).replace(/ - (Videos|Shorts)$/i, '');
            }
            if (parsed.channel_follower_count) {
              ytDlpFollowers = Math.max(ytDlpFollowers, Number(parsed.channel_follower_count));
            }
            const entries: any[] = Array.isArray(parsed.entries) ? parsed.entries : [];
            for (const e of entries) {
              if (!e || !e.id || seenIds.has(String(e.id))) continue;
              seenIds.add(String(e.id));
              const vidId = String(e.id);
              const thumbs: any[] = Array.isArray(e.thumbnails) ? e.thumbnails : [];
              const thumbUrl =
                (thumbs.length > 0 ? String(thumbs[thumbs.length - 1]?.url || '') : '') ||
                (platform === 'youtube' ? `https://i.ytimg.com/vi/${vidId}/hqdefault.jpg` : '');
              const postUrl =
                String(e.webpage_url || e.url || '') ||
                (platform === 'youtube' ? `https://www.youtube.com/watch?v=${vidId}` : profile.channelUrl);

              const durationSec = Number(e.duration ?? 0);
              const isShortTab = listUrl.endsWith('/shorts');
              const isShortUrl = /\/shorts\//i.test(postUrl);
              const contentType: 'short' | 'video' | 'post' =
                platform === 'tiktok'
                  ? 'short'
                  : isShortTab || isShortUrl || (durationSec > 0 && durationSec <= 65)
                    ? 'short'
                    : 'video';

              recentVideos.push({
                id: vidId,
                title: String(e.title || 'Clip'),
                thumbnailUrl: thumbUrl,
                postUrl,
                contentType,
                durationSec,
                views: Number(e.view_count ?? 0),
                likes: Number(e.like_count ?? 0),
                publishedAt: e.upload_date
                  ? `${String(e.upload_date).slice(0, 4)}-${String(e.upload_date).slice(4, 6)}-${String(e.upload_date).slice(6, 8)}T12:00:00Z`
                  : new Date().toISOString(),
              });
            }
          } catch {
            // Channel may have no Shorts or no Videos tab yet — ignore and try next tab cleanly
          }
        }
      } catch {
        // Profile HTML data still stands on its own even if yt-dlp isn't installed yet!
      }
    }

    const recentViewsSum = recentVideos.reduce((s, v) => s + v.views, 0);
    return {
      displayName: profile.displayName || ytDlpDisplayName || profile.handle.replace(/^@/, ''),
      handle: profile.handle,
      avatarUrl: profile.avatarUrl,
      channelUrl: profile.channelUrl,
      channelId: profile.channelId,
      verified: profile.verified || recentVideos.length > 0,
      profileStatsVerified: profile.verified,
      followers: Math.max(profile.followers, ytDlpFollowers),
      totalViews: Math.max(profile.totalViews, recentViewsSum),
      videoCount: Math.max(profile.videoCount, recentVideos.length),
      recentVideos,
    };
  }
}
