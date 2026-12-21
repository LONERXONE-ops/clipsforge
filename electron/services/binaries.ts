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

export interface DetectedJsRuntime {
  name: 'deno' | 'node' | 'bun' | null;
  path: string | null;
  version: string | null;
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

  getManagedDenoPath(): string {
    return path.join(this.binDir, process.platform === 'win32' ? 'deno.exe' : 'deno');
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

  /**
   * Detects an installed JavaScript runtime (Deno, Node.js, or Bun) for yt-dlp's YouTube EJS solver.
   * Modern yt-dlp only enables Deno by default; passing `--js-runtimes node:<path>` removes JS runtime warnings
   * and restores full YouTube format extraction on machines with Node.js.
   */
  async detectJsRuntime(): Promise<DetectedJsRuntime> {
    const whichCmd = process.platform === 'win32' ? 'where' : 'which';

    const probeCandidate = async (
      name: 'deno' | 'node' | 'bun',
      exePath: string,
      versionArgs: string[],
    ): Promise<DetectedJsRuntime | null> => {
      if (!exePath || !fs.existsSync(exePath)) return null;
      try {
        const { stdout } = await execFileAsync(exePath, versionArgs, { timeout: 3500 });
        const firstLine = stdout.trim().split(/\r?\n/)[0]?.trim() || '';
        const verMatch = firstLine.match(/v?(\d+\.\d+\.\d+)/);
        return {
          name,
          path: exePath,
          version: verMatch ? verMatch[1] : firstLine.slice(0, 24) || 'ready',
        };
      } catch {
        return null;
      }
    };

    // 1. Cliforge-managed Deno binary
    const managedDeno = this.getManagedDenoPath();
    const managedResult = await probeCandidate('deno', managedDeno, ['--version']);
    if (managedResult) return managedResult;

    // 2. System Deno, Node.js, or Bun in PATH
    const searchOrder: Array<{ name: 'deno' | 'node' | 'bun'; cmd: string; args: string[] }> = [
      { name: 'deno', cmd: 'deno', args: ['--version'] },
      { name: 'node', cmd: 'node', args: ['--version'] },
      { name: 'bun', cmd: 'bun', args: ['--version'] },
    ];

    for (const item of searchOrder) {
      try {
        const { stdout } = await execFileAsync(whichCmd, [item.cmd], { timeout: 3000 });
        const candidates = stdout
          .trim()
          .split(/\r?\n/)
          .map((s) => s.trim())
          .filter(Boolean);
        for (const candidate of candidates) {
          const res = await probeCandidate(item.name, candidate, item.args);
          if (res) return res;
        }
      } catch {
        /* not found in PATH */
      }
    }

    // 3. Common Windows Node.js / Deno installation folders (in case PATH wasn't refreshed)
    if (process.platform === 'win32') {
      const commonPaths: Array<{ name: 'deno' | 'node'; exe: string; args: string[] }> = [
        { name: 'deno', exe: path.join(process.env.USERPROFILE || '', '.deno', 'bin', 'deno.exe'), args: ['--version'] },
        { name: 'node', exe: 'C:\\Program Files\\nodejs\\node.exe', args: ['--version'] },
        { name: 'node', exe: 'C:\\Program Files (x86)\\nodejs\\node.exe', args: ['--version'] },
      ];
      for (const item of commonPaths) {
        const res = await probeCandidate(item.name, item.exe, item.args);
        if (res) return res;
      }
    }

    return { name: null, path: null, version: null };
  }

  async resolveYtDlpJsRuntimeArgs(): Promise<string[]> {
    const rt = await this.detectJsRuntime();
    if (rt.name && rt.path) {
      return ['--js-runtimes', `${rt.name}:${rt.path}`];
    }
    return [];
  }

  async installDenoRuntime(onProgress?: (pct: number) => void): Promise<string> {
    if (process.platform !== 'win32') {
      throw new Error('Automatic Deno installer currently targets Windows x64. Install Deno or Node.js from PATH.');
    }
    const zipPath = path.join(this.binDir, 'deno-win64.zip');
    const url = 'https://github.com/denoland/deno/releases/latest/download/deno-x86_64-pc-windows-msvc.zip';

    await this.downloadFile(url, zipPath, onProgress);

    try {
      await execFileAsync(
        'powershell.exe',
        [
          '-NoProfile',
          '-ExecutionPolicy',
          'Bypass',
          '-Command',
          `Expand-Archive -LiteralPath '${zipPath.replace(/'/g, "''")}' -DestinationPath '${this.binDir.replace(/'/g, "''")}' -Force`,
        ],
        { timeout: 60_000 },
      );
    } finally {
      if (fs.existsSync(zipPath)) fs.unlinkSync(zipPath);
    }

    const denoExe = this.getManagedDenoPath();
    if (!fs.existsSync(denoExe)) {
      throw new Error('Deno archive extracted, but deno.exe was not found.');
    }
    return denoExe;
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
        const { stdout } = await execFileAsync(
          cmd,
          [...prefixArgs, '-c', 'import sys; print(sys.executable); print(sys.version.split()[0])'],
          { timeout: 4000 },
        );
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

    const [jsRt, py, hasNvidiaGpu] = await Promise.all([
      this.detectJsRuntime(),
      this.detectPython(),
      this.detectNvidiaGpu(),
    ]);

    return {
      ytDlpInstalled: Boolean(ytDlpResolved && ytDlpVersion),
      ytDlpVersion,
      ytDlpPath: ytDlpResolved ?? this.getManagedYtDlpPath(),
      jsRuntimeInstalled: Boolean(jsRt.name && jsRt.path),
      jsRuntimeName: jsRt.name,
      jsRuntimeVersion: jsRt.version,
      jsRuntimePath: jsRt.path,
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
    if (!/^https:\/\//i.test(url)) return Promise.reject(new Error('Blocked non-HTTPS binary download URL'));
    return new Promise((resolve, reject) => {
      let settled = false;
      const fail = (err: Error, stream?: fs.WriteStream) => {
        if (settled) return;
        settled = true;
        if (stream) {
          stream.close(() => {
            try {
              if (fs.existsSync(dest)) fs.unlinkSync(dest);
            } catch {
              /* ignore */
            }
            reject(err);
          });
        } else {
          try {
            if (fs.existsSync(dest)) fs.unlinkSync(dest);
          } catch {
            /* ignore */
          }
          reject(err);
        }
      };

      const req = https.get(url, { headers: { 'User-Agent': 'Cliforge/2.6' } }, (res) => {
        if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          const nextUrl = new URL(res.headers.location, url).toString();
          settled = true;
          this.downloadFile(nextUrl, dest, onProgress, redirects + 1)
            .then(resolve)
            .catch(reject);
          return;
        }
        if (res.statusCode !== 200) {
          res.resume();
          fail(new Error(`Download failed with HTTP ${res.statusCode}`));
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
        res.on('error', (err) => fail(err, file));
        res.on('aborted', () => fail(new Error('Binary download was interrupted.'), file));
        res.pipe(file);
        file.on('finish', () => {
          file.close(() => {
            if (settled) return;
            if (total > 0 && received < total) {
              settled = true;
              try {
                if (fs.existsSync(dest)) fs.unlinkSync(dest);
              } catch {
                /* ignore */
              }
              reject(new Error(`Binary download incomplete (${received}/${total} bytes). Please retry.`));
              return;
            }
            settled = true;
            resolve();
          });
        });
        file.on('error', (err) => fail(err, file));
      });
      req.setTimeout(60_000, () => {
        req.destroy(new Error('Binary download timed out.'));
      });
      req.on('error', (err) => fail(err));
    });
  }
}
