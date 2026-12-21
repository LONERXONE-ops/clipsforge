import fs from 'node:fs';
import path from 'node:path';
import https from 'node:https';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { BinaryDiagnostic, BinaryStatus } from '../../src/types/cliforge';

const execFileAsync = promisify(execFile);

function fixAsarPath(binPath: string): string {
  return binPath.replace('app.asar', 'app.asar.unpacked');
}

export interface DetectedJsRuntime {
  name: 'deno' | 'node' | 'bun' | null;
  path: string | null;
  version: string | null;
}

interface YtDlpMetaCache {
  path: string;
  size: number;
  mtimeMs: number;
  version: string;
}

export interface DownloadProgressInfo {
  pct: number;
  receivedBytes: number;
  totalBytes: number;
}

export interface YtDlpBinaryActionResult {
  path: string;
  outcome: 'installed' | 'updated' | 'already_latest';
  previousVersion: string | null;
  currentVersion: string | null;
}

export class BinaryManager {
  private binDir: string;
  private metaPath: string;
  private customYtDlpPath: string | null = null;
  private latestYtDlpCache: { version: string; checkedAt: string; ts: number } | null = null;
  private ytDlpDownloadPromise: Promise<YtDlpBinaryActionResult> | null = null;

  constructor(userDataDir: string) {
    this.binDir = path.join(userDataDir, 'bin');
    this.metaPath = path.join(this.binDir, 'yt-dlp.meta.json');
    fs.mkdirSync(this.binDir, { recursive: true });
    this.cleanupStaleDownloads();
  }

  private cleanupStaleDownloads(): void {
    try {
      for (const name of fs.readdirSync(this.binDir)) {
        if (name.endsWith('.download') || name.endsWith('.part')) {
          const full = path.join(this.binDir, name);
          const st = fs.statSync(full);
          if (st.size === 0 || Date.now() - st.mtimeMs > 10 * 60_000) {
            fs.unlinkSync(full);
          }
        }
      }
    } catch {
      /* non-fatal */
    }
  }

  getBinDir(): string {
    return this.binDir;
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

  private readMetaCache(): YtDlpMetaCache | null {
    try {
      if (!fs.existsSync(this.metaPath)) return null;
      const parsed = JSON.parse(fs.readFileSync(this.metaPath, 'utf8'));
      if (parsed && typeof parsed.path === 'string' && typeof parsed.version === 'string') {
        return parsed as YtDlpMetaCache;
      }
    } catch {
      /* ignore corrupt cache */
    }
    return null;
  }

  private writeMetaCache(entry: YtDlpMetaCache): void {
    try {
      fs.writeFileSync(this.metaPath, JSON.stringify(entry, null, 2), 'utf8');
    } catch {
      /* ignore */
    }
  }

  private isValidExecutableFile(filePath: string, minBytes = 512_000): boolean {
    try {
      if (!filePath || !fs.existsSync(filePath)) return false;
      const st = fs.statSync(filePath);
      return st.isFile() && st.size >= minBytes;
    } catch {
      return false;
    }
  }

  async resolveYtDlpWithSource(): Promise<{ path: string | null; source: 'managed' | 'system' | 'missing' }> {
    // 1. Custom located executable if set
    if (this.customYtDlpPath && this.isValidExecutableFile(this.customYtDlpPath, 64_000)) {
      return { path: this.customYtDlpPath, source: 'system' };
    }

    // 2. Cliforge-managed binary inside AppData/cliforge/bin
    const managed = this.getManagedYtDlpPath();
    if (this.isValidExecutableFile(managed, 1_000_000)) {
      return { path: managed, source: 'managed' };
    }

    // 3. System PATH
    try {
      const cmd = process.platform === 'win32' ? 'where' : 'which';
      const { stdout } = await execFileAsync(cmd, ['yt-dlp'], { timeout: 3000, windowsHide: true });
      const first = stdout.trim().split(/\r?\n/)[0]?.trim();
      if (first && fs.existsSync(first)) {
        return { path: first, source: 'system' };
      }
    } catch {
      /* not in PATH */
    }

    // 4. Common Windows package manager locations (WinGet, Scoop, Chocolatey)
    if (process.platform === 'win32') {
      const common = [
        path.join(process.env.LOCALAPPDATA || '', 'Microsoft', 'WinGet', 'Links', 'yt-dlp.exe'),
        path.join(process.env.USERPROFILE || '', 'scoop', 'shims', 'yt-dlp.exe'),
        'C:\\ProgramData\\chocolatey\\bin\\yt-dlp.exe',
      ];
      for (const candidate of common) {
        if (candidate && fs.existsSync(candidate)) {
          return { path: candidate, source: 'system' };
        }
      }
    }

    return { path: null, source: 'missing' };
  }

  async resolveYtDlpPath(): Promise<string | null> {
    const res = await this.resolveYtDlpWithSource();
    return res.path;
  }

  /**
   * Imports a user-selected yt-dlp executable into Cliforge's managed bin directory
   * so offline/firewalled users can supply yt-dlp.exe cleanly.
   */
  async importLocalYtDlp(sourceExePath: string): Promise<string> {
    if (!sourceExePath || !fs.existsSync(sourceExePath)) {
      throw new Error('Selected yt-dlp file does not exist.');
    }
    const stat = fs.statSync(sourceExePath);
    if (!stat.isFile() || stat.size < 100_000) {
      throw new Error('Selected file does not look like a valid yt-dlp binary.');
    }
    const dest = this.getManagedYtDlpPath();
    if (path.resolve(sourceExePath) !== path.resolve(dest)) {
      fs.copyFileSync(sourceExePath, dest);
    }
    if (process.platform !== 'win32') {
      fs.chmodSync(dest, 0o755);
    }
    this.customYtDlpPath = null;
    // Clear old cache so fresh probe runs cleanly
    try {
      if (fs.existsSync(this.metaPath)) fs.unlinkSync(this.metaPath);
    } catch {
      /* ignore */
    }
    return dest;
  }

  /**
   * Probes yt-dlp version with caching (size + mtime) and a generous 30s timeout for Windows
   * PyInstaller cold starts / Defender scans, so installed binaries never falsely show "Action Needed".
   */
  private async probeYtDlpVersion(binPath: string): Promise<{ version: string | null; note: string | null }> {
    let stat: fs.Stats;
    try {
      stat = fs.statSync(binPath);
    } catch {
      return { version: null, note: 'Binary could not be read from disk.' };
    }

    const cached = this.readMetaCache();
    if (cached && cached.path === binPath && cached.size === stat.size && cached.mtimeMs === stat.mtimeMs) {
      return { version: cached.version, note: null };
    }

    try {
      const { stdout } = await execFileAsync(binPath, ['--version'], { timeout: 30_000, windowsHide: true });
      const ver = stdout.trim().split(/\r?\n/)[0]?.trim() || null;
      if (ver) {
        this.writeMetaCache({ path: binPath, size: stat.size, mtimeMs: stat.mtimeMs, version: ver });
        return { version: ver, note: null };
      }
      return { version: 'Installed', note: null };
    } catch (err: any) {
      const msg = String(err?.message || '');
      if (err?.killed || /timed out/i.test(msg)) {
        // Binary exists on disk (>1MB) but Windows Defender / PyInstaller took >30s on cold probe
        return {
          version: 'Installed',
          note: 'yt-dlp is installed on disk, but Windows security scanning slowed its version check.',
        };
      }
      return {
        version: null,
        note: `yt-dlp binary could not execute (${msg.slice(0, 140)}). Try reinstalling yt-dlp.`,
      };
    }
  }

  /**
   * Detects an installed JavaScript runtime (Deno, Node.js, or Bun) for yt-dlp's YouTube EJS solver.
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
        const { stdout } = await execFileAsync(exePath, versionArgs, { timeout: 5000, windowsHide: true });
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
        const { stdout } = await execFileAsync(whichCmd, [item.cmd], { timeout: 3500, windowsHide: true });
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

    // 3. Common Windows installation folders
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

  async installDenoRuntime(onProgress?: (info: DownloadProgressInfo) => void): Promise<string> {
    if (process.platform !== 'win32') {
      throw new Error('Automatic Deno installer currently targets Windows x64. Install Deno or Node.js from PATH.');
    }
    const zipPath = path.join(this.binDir, 'deno-win64.zip');
    const url = 'https://github.com/denoland/deno/releases/latest/download/deno-x86_64-pc-windows-msvc.zip';

    await this.downloadFileWithRetry(url, zipPath, onProgress);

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
        { timeout: 60_000, windowsHide: true },
      );
    } finally {
      try {
        if (fs.existsSync(zipPath)) fs.unlinkSync(zipPath);
      } catch {
        /* ignore */
      }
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
          { timeout: 4000, windowsHide: true },
        );
        const lines = stdout.trim().split(/\r?\n/).map((s) => s.trim());
        const pyExe = lines[0] ?? '';
        const ver = lines[1] ?? null;
        if (!pyExe || pyExe.toLowerCase().includes('windowsapps')) continue;

        let hasClipsAi = false;
        try {
          await execFileAsync(pyExe, ['-c', 'import clipsai'], { timeout: 6000, windowsHide: true });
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
      await execFileAsync('nvidia-smi', ['--query-gpu=name', '--format=csv,noheader'], { timeout: 3000, windowsHide: true });
      return true;
    } catch {
      return false;
    }
  }

  async getStatus(): Promise<BinaryStatus> {
    const ffmpegPath = this.getFfmpegPath();
    const ffprobePath = this.getFfprobePath();
    const resolvedYt = await this.resolveYtDlpWithSource();

    let ytDlpVersion: string | null = null;
    let ytDlpNote: string | null = null;
    let ytDlpInstalled = false;

    if (resolvedYt.path) {
      const probe = await this.probeYtDlpVersion(resolvedYt.path);
      ytDlpVersion = probe.version;
      ytDlpNote = probe.note;
      // Treat as installed if version succeeded OR the managed/system binary is valid on disk & only slowed by AV scan
      ytDlpInstalled = Boolean(probe.version);
    }

    const [jsRt, py, hasNvidiaGpu] = await Promise.all([
      this.detectJsRuntime(),
      this.detectPython(),
      this.detectNvidiaGpu(),
    ]);

    const ffmpegInstalled = fs.existsSync(ffmpegPath);
    const ffprobeInstalled = fs.existsSync(ffprobePath);
    const jsRuntimeInstalled = Boolean(jsRt.name && jsRt.path);

    const issues: BinaryDiagnostic[] = [];
    if (!ytDlpInstalled) {
      issues.push({
        id: 'ytdlp',
        severity: 'error',
        title: resolvedYt.path ? 'yt-dlp binary could not start' : 'yt-dlp is not installed yet',
        detail:
          ytDlpNote ||
          'Cliforge uses yt-dlp to download YouTube & Twitch videos and sync public channel stats. Click Install yt-dlp or locate an existing yt-dlp.exe.',
        fixAction: 'install_ytdlp',
        fixLabel: 'Install yt-dlp',
      });
    } else if (ytDlpNote) {
      issues.push({
        id: 'ytdlp',
        severity: 'warn',
        title: 'yt-dlp startup was slowed by Windows scanning',
        detail: ytDlpNote,
        fixAction: 'rescan',
        fixLabel: 'Re-Verify',
      });
    }

    if (!jsRuntimeInstalled) {
      issues.push({
        id: 'jsruntime',
        severity: 'warn',
        title: 'JavaScript runtime missing for YouTube extraction',
        detail:
          'Modern yt-dlp needs Deno or Node.js to solve YouTube video formats reliably. Click Install Deno Runtime for automatic 1-click setup.',
        fixAction: 'install_deno',
        fixLabel: 'Install Deno',
      });
    }

    if (!ffmpegInstalled) {
      issues.push({
        id: 'ffmpeg',
        severity: 'error',
        title: 'Bundled FFmpeg binary missing',
        detail: 'FFmpeg is required for 9:16 reframing and burned-in captions. Reinstall Cliforge or click Re-Scan.',
        fixAction: 'rescan',
        fixLabel: 'Re-Scan',
      });
    }

    if (!ffprobeInstalled) {
      issues.push({
        id: 'ffprobe',
        severity: 'error',
        title: 'Bundled FFprobe binary missing',
        detail: 'FFprobe reads video duration and streams for local MP4 imports. Reinstall Cliforge or click Re-Scan.',
        fixAction: 'rescan',
        fixLabel: 'Re-Scan',
      });
    }

    const latestVersion = this.latestYtDlpCache?.version ?? null;
    const ytDlpUpdateAvailable = Boolean(
      ytDlpInstalled &&
        latestVersion &&
        ytDlpVersion &&
        /^\d{4}\./.test(ytDlpVersion) &&
        ytDlpVersion !== latestVersion,
    );

    return {
      ytDlpInstalled,
      ytDlpVersion,
      ytDlpLatestVersion: latestVersion,
      ytDlpUpdateAvailable,
      ytDlpCheckedAt: this.latestYtDlpCache?.checkedAt ?? null,
      ytDlpPath: resolvedYt.path ?? this.getManagedYtDlpPath(),
      ytDlpSource: resolvedYt.source,
      ytDlpNote,
      jsRuntimeInstalled,
      jsRuntimeName: jsRt.name,
      jsRuntimeVersion: jsRt.version,
      jsRuntimePath: jsRt.path,
      ffmpegInstalled,
      ffmpegPath,
      ffprobeInstalled,
      ffprobePath,
      pythonInstalled: Boolean(py.path),
      pythonVersion: py.version,
      clipsAiInstalled: py.hasClipsAi,
      hasNvidiaGpu,
      issues,
    };
  }

  /**
   * Lightweight IPv4 HEAD check against GitHub Releases redirect (`.../releases/tag/YYYY.MM.DD`)
   * with zero API rate limits and zero binary download.
   */
  async checkLatestYtDlpVersion(force = false): Promise<{ latestVersion: string | null; checkedAt: string }> {
    const now = Date.now();
    if (!force && this.latestYtDlpCache && now - this.latestYtDlpCache.ts < 30 * 60_000) {
      return { latestVersion: this.latestYtDlpCache.version, checkedAt: this.latestYtDlpCache.checkedAt };
    }

    const fetchTag = (preferIpv4: boolean): Promise<string | null> =>
      new Promise((resolve) => {
        const req = https.request(
          'https://github.com/yt-dlp/yt-dlp/releases/latest',
          {
            method: 'HEAD',
            headers: { 'User-Agent': 'Cliforge/2.7' },
            ...(preferIpv4 ? { family: 4 } : {}),
          },
          (res) => {
            res.resume();
            const loc = String(res.headers.location || '');
            const match = loc.match(/\/tag\/([^/?#]+)/i);
            resolve(match ? decodeURIComponent(match[1]).replace(/^v/i, '').trim() : null);
          },
        );
        req.setTimeout(25_000, () => {
          req.destroy();
          resolve(null);
        });
        req.on('error', () => resolve(null));
        req.end();
      });

    let tag = await fetchTag(true);
    if (!tag) tag = await fetchTag(false);

    const checkedAt = new Date().toISOString();
    if (tag) {
      this.latestYtDlpCache = { version: tag, checkedAt, ts: Date.now() };
    }
    return { latestVersion: tag ?? this.latestYtDlpCache?.version ?? null, checkedAt };
  }

  async checkYtDlpUpdate(): Promise<BinaryStatus> {
    await this.checkLatestYtDlpVersion(true);
    return this.getStatus();
  }

  async installOrUpdateYtDlp(
    onProgress?: (info: DownloadProgressInfo) => void,
    options?: { force?: boolean },
  ): Promise<YtDlpBinaryActionResult> {
    if (this.ytDlpDownloadPromise) {
      return this.ytDlpDownloadPromise;
    }

    const run = async (): Promise<YtDlpBinaryActionResult> => {
      const targetPath = this.getManagedYtDlpPath();
      const existing = await this.resolveYtDlpWithSource();
      let previousVersion: string | null = null;
      if (existing.path) {
        const probed = await this.probeYtDlpVersion(existing.path);
        previousVersion = probed.version;
      }

      // Check GitHub's latest release tag first so we NEVER wastefully re-download 22+ MB when already up to date!
      if (!options?.force && existing.path && previousVersion && /^\d{4}\./.test(previousVersion)) {
        const { latestVersion } = await this.checkLatestYtDlpVersion(true);
        if (latestVersion && previousVersion === latestVersion) {
          return {
            path: existing.path,
            outcome: 'already_latest',
            previousVersion,
            currentVersion: previousVersion,
          };
        }
      }

      const tmpPath = `${targetPath}.download`;
      const url =
        process.platform === 'win32'
          ? 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe'
          : 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp';

      await this.downloadFileWithRetry(url, tmpPath, onProgress);

      if (process.platform !== 'win32') {
        fs.chmodSync(tmpPath, 0o755);
      }

      // Replace existing binary safely on Windows
      try {
        if (fs.existsSync(targetPath)) fs.unlinkSync(targetPath);
        fs.renameSync(tmpPath, targetPath);
      } catch {
        fs.copyFileSync(tmpPath, targetPath);
        try {
          if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
        } catch {
          /* ignore */
        }
      }

      // Clear version cache and immediately probe + write fresh yt-dlp.meta.json
      try {
        if (fs.existsSync(this.metaPath)) fs.unlinkSync(this.metaPath);
      } catch {
        /* ignore */
      }

      const verified = await this.probeYtDlpVersion(targetPath);
      if (verified.version && /^\d{4}\./.test(verified.version)) {
        this.latestYtDlpCache = {
          version: verified.version,
          checkedAt: new Date().toISOString(),
          ts: Date.now(),
        };
      }

      return {
        path: targetPath,
        outcome: previousVersion ? 'updated' : 'installed',
        previousVersion,
        currentVersion: verified.version,
      };
    };

    this.ytDlpDownloadPromise = run().finally(() => {
      this.ytDlpDownloadPromise = null;
    });
    return this.ytDlpDownloadPromise;
  }

  /**
   * Downloads with IPv4 preference (avoiding broken Windows IPv6 timeouts to GitHub CDN)
   * and up to 3 automatic retries with clean backoff.
   */
  private async downloadFileWithRetry(
    url: string,
    dest: string,
    onProgress?: (info: DownloadProgressInfo) => void,
    attempts = 3,
  ): Promise<void> {
    let lastErr: Error | null = null;
    for (let i = 1; i <= attempts; i++) {
      try {
        // Attempt 1 & 2 prefer IPv4 (fixes Windows IPv6 stall); final attempt lets OS auto-select
        const preferIpv4 = i < attempts;
        await this.downloadFile(url, dest, onProgress, 0, preferIpv4);
        return;
      } catch (err: any) {
        lastErr = err instanceof Error ? err : new Error(String(err));
        if (i < attempts) {
          await new Promise((r) => setTimeout(r, 1500 * i));
        }
      }
    }
    throw new Error(
      `Could not download from GitHub after ${attempts} attempts (${lastErr?.message || 'network timeout'}). Check your internet connection or use "Locate yt-dlp.exe" in Settings → System & Binaries.`,
    );
  }

  private downloadFile(
    url: string,
    dest: string,
    onProgress?: (info: DownloadProgressInfo) => void,
    redirects = 0,
    preferIpv4 = true,
  ): Promise<void> {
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

      const reqOpts: https.RequestOptions = {
        headers: { 'User-Agent': 'Cliforge/2.7' },
        ...(preferIpv4 ? { family: 4 } : {}),
      };

      const req = https.get(url, reqOpts, (res) => {
        if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          const nextUrl = new URL(res.headers.location, url).toString();
          settled = true;
          this.downloadFile(nextUrl, dest, onProgress, redirects + 1, preferIpv4)
            .then(resolve)
            .catch(reject);
          return;
        }
        if (res.statusCode !== 200) {
          res.resume();
          fail(new Error(`HTTP ${res.statusCode}`));
          return;
        }

        const total = Number(res.headers['content-length'] ?? 0);
        let received = 0;
        let lastPct = -1;
        let lastEmitMs = 0;
        const file = fs.createWriteStream(dest);

        // Reset inactivity timeout on every received chunk
        const touchTimeout = () => {
          req.setTimeout(30_000, () => {
            req.destroy(new Error('Connection stalled for 30s'));
          });
        };
        touchTimeout();

        res.on('data', (chunk: Buffer) => {
          touchTimeout();
          received += chunk.length;
          if (onProgress) {
            const pct = total > 0 ? Math.min(100, Math.round((received / total) * 100)) : 0;
            const now = Date.now();
            if (pct !== lastPct && (now - lastEmitMs >= 150 || pct === 100)) {
              lastPct = pct;
              lastEmitMs = now;
              onProgress({ pct, receivedBytes: received, totalBytes: total });
            }
          }
        });
        res.on('error', (err) => fail(err, file));
        res.on('aborted', () => fail(new Error('Download interrupted before completion'), file));
        res.pipe(file);

        file.on('finish', () => {
          file.close(() => {
            if (settled) return;
            if (received === 0 || (total > 0 && received < total)) {
              settled = true;
              try {
                if (fs.existsSync(dest)) fs.unlinkSync(dest);
              } catch {
                /* ignore */
              }
              reject(new Error(`Download incomplete (${received}/${total || '?'} bytes)`));
              return;
            }
            settled = true;
            resolve();
          });
        });
        file.on('error', (err) => fail(err, file));
      });

      req.setTimeout(25_000, () => {
        req.destroy(new Error('Connection timed out'));
      });
      req.on('error', (err) => fail(err));
    });
  }
}
