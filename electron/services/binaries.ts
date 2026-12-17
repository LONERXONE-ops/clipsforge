import fs from 'node:fs';
import path from 'node:path';
import https from 'node:https';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { BinaryStatus } from '../../src/types/cliforge';

const execFileAsync = promisify(execFile);

function fixAsarPath(binPath: string): string {
  return binPath.replace('app.asar', 'app.asar.unpacked');
}

export class BinaryManager {
  private binDir: string;

  constructor(userDataDir: string) {
    this.binDir = path.join(userDataDir, 'bin');
    fs.mkdirSync(this.binDir, { recursive: true });
  }

  getFfmpegPath(): string {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const ffmpegPath: string = require('ffmpeg-static');
      if (ffmpegPath) return fixAsarPath(ffmpegPath);
    } catch {
      /* fallback */
    }
    return process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg';
  }

  getFfprobePath(): string {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const ffprobeStatic: { path: string } = require('ffprobe-static');
      if (ffprobeStatic?.path) return fixAsarPath(ffprobeStatic.path);
    } catch {
      /* fallback */
    }
    return process.platform === 'win32' ? 'ffprobe.exe' : 'ffprobe';
  }

  getManagedYtDlpPath(): string {
    return path.join(this.binDir, process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp');
  }

  async resolveYtDlpPath(): Promise<string | null> {
    const managed = this.getManagedYtDlpPath();
    if (fs.existsSync(managed)) return managed;
    try {
      const cmd = process.platform === 'win32' ? 'where' : 'which';
      const { stdout } = await execFileAsync(cmd, ['yt-dlp'], { timeout: 3000 });
      const first = stdout.trim().split(/\r?\n/)[0]?.trim();
      if (first && fs.existsSync(first)) return first;
    } catch {
      /* not in PATH */
    }
    return null;
  }

  async detectPython(): Promise<{ path: string | null; version: string | null; hasClipsAi: boolean }> {
    const candidates: Array<[string, string[]]> =
      process.platform === 'win32'
        ? [
            ['py', ['-3']],
            ['python', []],
          ]
        : [
            ['python3', []],
            ['python', []],
          ];

    for (const [cmd, prefixArgs] of candidates) {
      try {
        const { stdout } = await execFileAsync(cmd, [...prefixArgs, '-c', 'import sys; print(sys.executable); print(sys.version.split()[0])'], {
          timeout: 4000,
        });
        const lines = stdout.trim().split(/\r?\n/).map((s) => s.trim());
        const pyExe = lines[0] ?? '';
        const ver = lines[1] ?? null;
        if (!pyExe || pyExe.toLowerCase().includes('windowsapps')) continue;

        let hasClipsAi = false;
        try {
          await execFileAsync(pyExe, ['-c', 'import clipsai'], { timeout: 6000 });
          hasClipsAi = true;
        } catch {
          hasClipsAi = false;
        }
        return { path: pyExe, version: ver, hasClipsAi };
      } catch {
        /* try next */
      }
    }
    return { path: null, version: null, hasClipsAi: false };
  }

  async detectNvidiaGpu(): Promise<boolean> {
    try {
      await execFileAsync('nvidia-smi', ['--query-gpu=name', '--format=csv,noheader'], { timeout: 3000 });
      return true;
    } catch {
      return false;
    }
  }

  async getStatus(): Promise<BinaryStatus> {
    const ffmpegPath = this.getFfmpegPath();
    const ffprobePath = this.getFfprobePath();
    const ytDlpResolved = await this.resolveYtDlpPath();

    let ytDlpVersion: string | null = null;
    if (ytDlpResolved) {
      try {
        const { stdout } = await execFileAsync(ytDlpResolved, ['--version'], { timeout: 5000 });
        ytDlpVersion = stdout.trim();
      } catch {
        ytDlpVersion = null;
      }
    }

    const [py, hasNvidiaGpu] = await Promise.all([this.detectPython(), this.detectNvidiaGpu()]);

    return {
      ytDlpInstalled: Boolean(ytDlpResolved && ytDlpVersion),
      ytDlpVersion,
      ytDlpPath: ytDlpResolved ?? this.getManagedYtDlpPath(),
      ffmpegInstalled: fs.existsSync(ffmpegPath),
      ffmpegPath,
      ffprobeInstalled: fs.existsSync(ffprobePath),
      ffprobePath,
      pythonInstalled: Boolean(py.path),
      pythonVersion: py.version,
      clipsAiInstalled: py.hasClipsAi,
      hasNvidiaGpu,
    };
  }

  async installOrUpdateYtDlp(onProgress?: (pct: number) => void): Promise<string> {
    const targetPath = this.getManagedYtDlpPath();
    const tmpPath = `${targetPath}.download`;
    const url =
      process.platform === 'win32'
        ? 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe'
        : 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp';

    await this.downloadFile(url, tmpPath, onProgress);

    if (process.platform !== 'win32') {
      fs.chmodSync(tmpPath, 0o755);
    }
    if (fs.existsSync(targetPath)) {
      fs.unlinkSync(targetPath);
    }
    fs.renameSync(tmpPath, targetPath);
    return targetPath;
  }

  private downloadFile(url: string, dest: string, onProgress?: (pct: number) => void, redirects = 0): Promise<void> {
    if (redirects > 8) return Promise.reject(new Error('Too many redirects downloading binary'));
    return new Promise((resolve, reject) => {
      const req = https.get(url, { headers: { 'User-Agent': 'Cliforge/1.0' } }, (res) => {
        if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          this.downloadFile(res.headers.location, dest, onProgress, redirects + 1)
            .then(resolve)
            .catch(reject);
          return;
        }
        if (res.statusCode !== 200) {
          res.resume();
          reject(new Error(`Download failed with HTTP ${res.statusCode}`));
          return;
        }
        const total = Number(res.headers['content-length'] ?? 0);
        let received = 0;
        const file = fs.createWriteStream(dest);
        res.on('data', (chunk: Buffer) => {
          received += chunk.length;
          if (total > 0 && onProgress) {
            onProgress(Math.min(100, Math.round((received / total) * 100)));
          }
        });
        res.pipe(file);
        file.on('finish', () => {
          file.close(() => resolve());
        });
        file.on('error', (err) => {
          file.close();
          if (fs.existsSync(dest)) fs.unlinkSync(dest);
          reject(err);
        });
      });
      req.on('error', reject);
    });
  }
}
