import fs from 'node:fs';
import path from 'node:path';
import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { BinaryManager } from './binaries';
import { fetchPublicChannelProfile, type ConnectablePlatform } from './profileFetcher';
import type { SourcePlatform } from '../../src/types/cliforge';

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

export class YtDlpService {
  constructor(private binaries: BinaryManager) {}

  private async ensureBinary(): Promise<string> {
    const existing = await this.binaries.resolveYtDlpPath();
    if (existing) return existing;
    return this.binaries.installOrUpdateYtDlp();
  }

  private async getBaseArgs(): Promise<string[]> {
    const jsArgs = await this.binaries.resolveYtDlpJsRuntimeArgs();
    const ffmpegDir = path.dirname(this.binaries.getFfmpegPath());
    const args = [...jsArgs];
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
        { timeout: 45_000, maxBuffer: 25 * 1024 * 1024 },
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
      const stderr = String(err?.stderr || err?.message || '');
      throw new Error(extractReadableYtDlpError(stderr, err?.code ?? 1));
    }
  }

  async probeLocalFile(filePath: string): Promise<ProbedVideoMeta> {
    const ffprobe = this.binaries.getFfprobePath();
    let durationSec = 0;
    try {
      const { stdout } = await execFileAsync(
        ffprobe,
        ['-v', 'quiet', '-print_format', 'json', '-show_format', filePath],
        { timeout: 15_000 },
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
    };
  }

  /**
   * Downloads video cleanly in Phase 1 (isolated from subtitle errors) and fetches English captions
   * best-effort in Phase 2 so YouTube subtitle HTTP 429 rate-limits never abort a video download.
   */
  async downloadSource(
    url: string,
    sourceId: string,
    workspaceDir: string,
    onProgress?: (pct: number, detail?: string) => void,
    onLog?: (message: string, level?: 'info' | 'warn' | 'success') => void,
  ): Promise<{ videoPath: string; transcriptPath: string | null }> {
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

    const outTemplate = path.join(targetDir, 'source.%(ext)s');
    const videoArgs = [
      ...baseArgs,
      '--no-playlist',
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

    // Phase 1: Video download (never crashes on subtitle rate limits)
    await new Promise<void>((resolve, reject) => {
      const child = spawn(bin, videoArgs, { windowsHide: true });
      let stderr = '';

      const parseLine = (line: string) => {
        const match = line.match(/\[download\]\s+(\d+(?:\.\d+)?)%/);
        if (match && onProgress) {
          onProgress(Math.min(92, Number(match[1]) * 0.92), line.trim());
        } else if (line.includes('[Merger]') && onProgress) {
          onProgress(94, 'Merging audio & video streams...');
        }
      };

      child.stdout.on('data', (chunk: Buffer) => {
        chunk
          .toString('utf8')
          .split(/\r?\n/)
          .forEach((l) => l && parseLine(l));
      });
      child.stderr.on('data', (chunk: Buffer) => {
        const text = chunk.toString('utf8');
        stderr += text;
        text
          .split(/\r?\n/)
          .forEach((l) => l && parseLine(l));
      });

      child.on('error', reject);
      child.on('close', (code) => {
        if (code === 0) resolve();
        else reject(new Error(extractReadableYtDlpError(stderr, code)));
      });
    });

    const filesAfterVideo = fs.readdirSync(targetDir);
    const videoFile =
      filesAfterVideo.find((f) => /^source\.(mp4|mkv|webm|mov)$/i.test(f)) ??
      filesAfterVideo.find((f) => /\.(mp4|mkv|webm|mov)$/i.test(f) && !/\.f\d+\./i.test(f)) ??
      filesAfterVideo.find((f) => /\.(mp4|mkv|webm|mov)$/i.test(f));
    if (!videoFile) {
      throw new Error('yt-dlp finished downloading, but no video file was saved to the workspace folder.');
    }

    // Phase 2: Best-effort single-track English captions (non-fatal if YouTube returns HTTP 429 or no subs exist)
    if (onProgress) onProgress(96, 'Fetching English captions (optional)...');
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
        { timeout: 30_000, maxBuffer: 10 * 1024 * 1024 },
      );

      const filesAfterSubs = fs.readdirSync(targetDir);
      // Prefer en-orig or en VTT/SRT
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
      // Check if a partial/valid subtitle file was still written before exit
      const filesAfterSubs = fs.readdirSync(targetDir);
      subtitleFile = filesAfterSubs.find((f) => /\.(vtt|srt|json3)$/i.test(f)) ?? null;
    }

    if (onProgress) onProgress(100, 'Download complete');

    return {
      videoPath: path.join(targetDir, videoFile),
      transcriptPath: subtitleFile ? path.join(targetDir, subtitleFile) : null,
    };
  }

  async fetchChannelLatestVideos(channelUrl: string, limit = 3): Promise<ChannelFeedItem[]> {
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
      { timeout: 35_000, maxBuffer: 15 * 1024 * 1024 },
    );

    const parsed = JSON.parse(stdout);
    const entries: any[] = Array.isArray(parsed.entries) ? parsed.entries : [];
    return entries
      .filter((e) => e && (e.id || e.url))
      .map((e) => ({
        id: String(e.id || e.url),
        title: String(e.title || 'New Video'),
        url: e.webpage_url || e.url || (normalizedUrl.includes('youtube.com') ? `https://www.youtube.com/watch?v=${e.id}` : ''),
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
              [...baseArgs, '--flat-playlist', '--dump-single-json', '--playlist-end', '10', '--no-warnings', listUrl],
              { timeout: 25_000, maxBuffer: 15 * 1024 * 1024 },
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
