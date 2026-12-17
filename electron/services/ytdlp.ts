import fs from 'node:fs';
import path from 'node:path';
import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { BinaryManager } from './binaries';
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

export class YtDlpService {
  constructor(private binaries: BinaryManager) {}

  private async ensureBinary(): Promise<string> {
    const existing = await this.binaries.resolveYtDlpPath();
    if (existing) return existing;
    return this.binaries.installOrUpdateYtDlp();
  }

  detectPlatform(url: string): SourcePlatform {
    const lower = url.toLowerCase();
    if (lower.includes('twitch.tv')) return 'twitch';
    if (lower.includes('youtube.com') || lower.includes('youtu.be')) return 'youtube';
    return 'local';
  }

  async probeUrl(url: string): Promise<ProbedVideoMeta> {
    const bin = await this.ensureBinary();
    const { stdout } = await execFileAsync(
      bin,
      ['--dump-single-json', '--no-download', '--no-playlist', '--no-warnings', url],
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

  async downloadSource(
    url: string,
    sourceId: string,
    workspaceDir: string,
    onProgress?: (pct: number, detail?: string) => void,
  ): Promise<{ videoPath: string; transcriptPath: string | null }> {
    const bin = await this.ensureBinary();
    const ffmpegPath = this.binaries.getFfmpegPath();
    const targetDir = path.join(workspaceDir, 'sources', sourceId);
    fs.mkdirSync(targetDir, { recursive: true });

    const outTemplate = path.join(targetDir, 'source.%(ext)s');
    const args = [
      '--no-playlist',
      '--newline',
      '--progress',
      '--ffmpeg-location',
      path.dirname(ffmpegPath),
      '-f',
      'bestvideo[ext=mp4][height<=1080]+bestaudio[ext=m4a]/best[ext=mp4][height<=1080]/best',
      '--merge-output-format',
      'mp4',
      '--write-auto-subs',
      '--write-subs',
      '--sub-langs',
      'en.*,en',
      '--sub-format',
      'vtt/srt/best',
      '-o',
      outTemplate,
      url,
    ];

    await new Promise<void>((resolve, reject) => {
      const child = spawn(bin, args, { windowsHide: true });
      let stderr = '';

      const parseLine = (line: string) => {
        const match = line.match(/\[download\]\s+(\d+(?:\.\d+)?)%/);
        if (match && onProgress) {
          onProgress(Math.min(99, Number(match[1])), line.trim());
        } else if (line.includes('[Merger]') && onProgress) {
          onProgress(98, 'Merging audio & video streams...');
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
        else reject(new Error(`yt-dlp exited with code ${code}: ${stderr.slice(-500)}`));
      });
    });

    const files = fs.readdirSync(targetDir);
    const videoFile = files.find((f) => /\.(mp4|mkv|webm|mov)$/i.test(f));
    if (!videoFile) {
      throw new Error('yt-dlp finished but no video file was found in output folder');
    }

    const subtitleFile = files.find((f) => /\.(vtt|srt|json3)$/i.test(f)) ?? null;
    if (onProgress) onProgress(100, 'Download complete');

    return {
      videoPath: path.join(targetDir, videoFile),
      transcriptPath: subtitleFile ? path.join(targetDir, subtitleFile) : null,
    };
  }

  async fetchChannelLatestVideos(channelUrl: string, limit = 3): Promise<ChannelFeedItem[]> {
    const bin = await this.ensureBinary();
    const normalizedUrl =
      channelUrl.includes('youtube.com') && !channelUrl.endsWith('/videos') && !channelUrl.includes('/watch')
        ? `${channelUrl.replace(/\/$/, '')}/videos`
        : channelUrl;

    const { stdout } = await execFileAsync(
      bin,
      ['--flat-playlist', '--dump-single-json', '--playlist-end', String(limit), '--no-warnings', normalizedUrl],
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
}
